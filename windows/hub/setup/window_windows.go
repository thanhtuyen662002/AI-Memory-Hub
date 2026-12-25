package main

import (
	"runtime"
	"sync"
	"syscall"
	"unsafe"

	"finora.local/hub-windows/win"
)

type windowClass struct {
	style                              uint32
	proc                               uintptr
	clsExtra, winExtra                 int32
	instance, icon, cursor, background uintptr
	menu, name                         *uint16
}
type message struct {
	hwnd           uintptr
	id             uint32
	wParam, lParam uintptr
	time           uint32
	x, y           int32
	private        uint32
}
type rect struct{ left, top, right, bottom int32 }

// A small window with a bar while `work` runs. It closes by itself.
func show(work func(func(string, float64)) error) error {
	runtime.LockOSThread()
	user, gdi := win.DLL("user32"), win.DLL("gdi32")
	win.DLL("comctl32").NewProc("InitCommonControls").Call()
	call := func(name string, a ...uintptr) uintptr { r, _, _ := user.NewProc(name).Call(a...); return r }
	text := func(s string) uintptr { return uintptr(unsafe.Pointer(win.Ptr(s))) }

	var mu sync.Mutex
	var line string
	var share float64
	var failure error
	finished := false
	var label, bar uintptr
	go func() {
		err := work(func(t string, s float64) {
			mu.Lock()
			defer mu.Unlock()
			if t != "" {
				line = t
			}
			share = s
		})
		mu.Lock()
		failure, finished = err, true
		mu.Unlock()
	}()
	shown := ""
	proc := syscall.NewCallback(func(hwnd, id, w, l uintptr) uintptr {
		switch id {
		case 0x113: // WM_TIMER
			mu.Lock()
			now, part, over := line, share, finished
			mu.Unlock()
			if over {
				call("DestroyWindow", hwnd)
				return 0
			}
			if now != shown {
				shown = now
				call("SendMessageW", label, 12, 0, text(now))
			}
			call("SendMessageW", bar, 0x402, uintptr(part*1000), 0)
			return 0
		case 0x10: // WM_CLOSE: half a Hub helps nobody, and it takes seconds
			return 0
		case 0x138: // WM_CTLCOLORSTATIC
			white, _, _ := gdi.NewProc("GetStockObject").Call(0)
			return white
		case 2:
			call("PostQuitMessage", 0)
			return 0
		}
		return call("DefWindowProcW", hwnd, id, w, l)
	})
	instance, _, _ := win.DLL("kernel32").NewProc("GetModuleHandleW").Call(0)
	wc := windowClass{proc: proc, name: win.Ptr("HubWindowsSetup"), instance: instance,
		icon: call("LoadIconW", instance, 1), cursor: call("LoadCursorW", 0, 32512), background: 6}
	if call("RegisterClassW", uintptr(unsafe.Pointer(&wc))) == 0 {
		return work(func(string, float64) {})
	}
	dpi := call("GetDpiForSystem")
	if dpi == 0 {
		dpi = 96
	}
	px := func(n uintptr) uintptr { return n * dpi / 96 }
	const style = 0x00c80000 // caption and system menu
	r := rect{0, 0, int32(px(420)), int32(px(132))}
	call("AdjustWindowRect", uintptr(unsafe.Pointer(&r)), style, 0)
	width, height := uintptr(r.right-r.left), uintptr(r.bottom-r.top)
	hwnd := call("CreateWindowExW", 0, uintptr(unsafe.Pointer(wc.name)), text("Cài "+win.Title), style,
		(call("GetSystemMetrics", 0)-width)/2, (call("GetSystemMetrics", 1)-height)/2, width, height, 0, 0, instance, 0)
	child := func(kind, s string, x, y, w, h, size, weight uintptr) uintptr {
		el := call("CreateWindowExW", 0, text(kind), text(s), 0x50000000, px(x), px(y), px(w), px(h), hwnd, 0, instance, 0)
		font, _, _ := gdi.NewProc("CreateFontW").Call(0-px(size), 0, 0, 0, weight, 0, 0, 0, 1, 0, 0, 5, 0, text("Segoe UI"))
		call("SendMessageW", el, 0x30, font, 1)
		return el
	}
	child("STATIC", "Đang cài Hub Windows", 24, 20, 372, 30, 20, 600)
	label = child("STATIC", "", 24, 54, 372, 24, 14, 400)
	bar = child("msctls_progress32", "", 24, 92, 372, 12, 14, 400)
	call("SendMessageW", bar, 0x406, 0, 1000)
	call("SetTimer", hwnd, 1, 80, 0)
	call("ShowWindow", hwnd, 1)
	call("UpdateWindow", hwnd)
	var msg message
	for int32(call("GetMessageW", uintptr(unsafe.Pointer(&msg)), 0, 0, 0)) > 0 {
		call("TranslateMessage", uintptr(unsafe.Pointer(&msg)))
		call("DispatchMessageW", uintptr(unsafe.Pointer(&msg)))
	}
	mu.Lock()
	defer mu.Unlock()
	return failure
}

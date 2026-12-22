package main

import (
	"context"
	"fmt"
	"net"
	"runtime"
	"syscall"
	"unsafe"
)

func ptr(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }
func systemDLL(name string) *syscall.LazyDLL {
	var buf [261]uint16
	n, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("GetSystemDirectoryW").Call(uintptr(unsafe.Pointer(&buf[0])), 261)
	if n == 0 || n >= 261 {
		panic("System directory unavailable")
	}
	return syscall.NewLazyDLL(syscall.UTF16ToString(buf[:n]) + "\\" + name + ".dll")
}

var user = systemDLL("user32")
var gdi = systemDLL("gdi32")
var create = user.NewProc("CreateWindowExW")
var send = user.NewProc("SendMessageW")
var def = user.NewProc("DefWindowProcW")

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

const title = "Finora · Kết nối Codex"

func main() {
	runtime.LockOSThread()
	// Winsock SO_EXCLUSIVEADDRUSE prevents a second bind using SO_REUSEADDR.
	cfg := net.ListenConfig{Control: func(network, addr string, c syscall.RawConn) error {
		var failure error
		if err := c.Control(func(fd uintptr) {
			failure = syscall.SetsockoptInt(syscall.Handle(fd), syscall.SOL_SOCKET, ^syscall.SO_REUSEADDR, 1)
		}); err != nil {
			return err
		}
		return failure
	}}
	l, err := cfg.Listen(context.Background(), "tcp4", address)
	if err != nil {
		user.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(ptr("Không mở được cổng 1455. Hãy kiểm tra cửa sổ Finora hoặc Codex đang mở và hoàn tất lượt trước."))), uintptr(unsafe.Pointer(ptr(title))), 0x30)
		return
	}
	defer l.Close()
	b := newBridge()
	completed := make(chan struct{})
	go func() { serve(l, b); close(completed) }()
	show(b, completed)
}

func show(b *bridge, completed <-chan struct{}) {
	var label, body, count uintptr
	var last string
	update := func() {
		match, seconds := b.status()
		text := "Sẵn sàng kết nối"
		detail := "Quay lại thẻ memory.finora.io.vn và bấm Bắt đầu đăng nhập. Giữ cửa sổ này mở, tiện ích sẽ tự đóng."
		if match != "" {
			text = "Mã đối chiếu   " + match
			detail = "Kiểm tra mã trên Memory Hub. Chỉ đăng nhập với OpenAI khi hai mã giống nhau. Không chia sẻ liên kết."
		}
		if last != text {
			send.Call(label, 12, 0, uintptr(unsafe.Pointer(ptr(text))))
			send.Call(body, 12, 0, uintptr(unsafe.Pointer(ptr(detail))))
			last = text
		}
		if seconds > 0 {
			msg := fmt.Sprintf("Tự đóng sau %d phút %02d giây", seconds/60, seconds%60)
			send.Call(count, 12, 0, uintptr(unsafe.Pointer(ptr(msg))))
		}
	}
	proc := syscall.NewCallback(func(hwnd, id, w, l uintptr) uintptr {
		switch id {
		case 0x113: // WM_TIMER
			select {
			case <-completed:
				user.NewProc("DestroyWindow").Call(hwnd)
			default:
				update()
			}
			return 0
		case 0x111: // WM_COMMAND
			if w&0xffff == 2 {
				user.NewProc("DestroyWindow").Call(hwnd)
				return 0
			}
		case 2:
			user.NewProc("PostQuitMessage").Call(0)
			return 0
		}
		v, _, _ := def.Call(hwnd, id, w, l)
		return v
	})
	instance, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("GetModuleHandleW").Call(0)
	cursor, _, _ := user.NewProc("LoadCursorW").Call(0, 32512)
	wc := windowClass{proc: proc, name: ptr("FinoraCodexLogin"), instance: instance, cursor: cursor, background: 16}
	if id, _, _ := user.NewProc("RegisterClassW").Call(uintptr(unsafe.Pointer(&wc))); id == 0 {
		return
	}
	metrics := user.NewProc("GetSystemMetrics")
	width, _, _ := metrics.Call(0)
	height, _, _ := metrics.Call(1)
	hwnd, _, _ := create.Call(0, uintptr(unsafe.Pointer(wc.name)), uintptr(unsafe.Pointer(ptr(title))),
		0x00ca0000, (width-460)/2, (height-245)/2, 460, 245, 0, 0, instance, 0)
	if hwnd == 0 {
		return
	}
	child := func(kind, text string, x, y, w, h, size, weight, id uintptr) uintptr {
		el, _, _ := create.Call(0, uintptr(unsafe.Pointer(ptr(kind))), uintptr(unsafe.Pointer(ptr(text))),
			0x50000000, x, y, w, h, hwnd, id, instance, 0)
		font, _, _ := gdi.NewProc("CreateFontW").Call(0-size, 0, 0, 0, weight, 0, 0, 0, 1, 0, 0, 5, 0, uintptr(unsafe.Pointer(ptr("Segoe UI"))))
		send.Call(el, 0x30, font, 1)
		return el
	}
	label = child("STATIC", "", 24, 19, 398, 36, 23, 600, 0)
	body = child("STATIC", "", 24, 64, 398, 75, 16, 400, 0)
	count = child("STATIC", "", 24, 158, 280, 30, 14, 400, 0)
	child("BUTTON", "Hủy", 326, 148, 94, 36, 16, 400, 2)
	update()
	user.NewProc("SetTimer").Call(hwnd, 1, 250, 0)
	user.NewProc("ShowWindow").Call(hwnd, 1)
	user.NewProc("UpdateWindow").Call(hwnd)
	var msg message
	for {
		result, _, _ := user.NewProc("GetMessageW").Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(result) <= 0 {
			return
		}
		user.NewProc("TranslateMessage").Call(uintptr(unsafe.Pointer(&msg)))
		user.NewProc("DispatchMessageW").Call(uintptr(unsafe.Pointer(&msg)))
	}
}

// One file that puts the Hub on a Windows account: the program, its own Node.js
// and the icons. No administrator, no questions, nothing from the network.
package main

import (
	_ "embed"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"syscall"
	"unsafe"

	"finora.local/hub-windows/win"
)

// ops/Build-Setup.ps1 lays these three beside this file.
//
//go:embed parts/hub.zip
var hub []byte

//go:embed parts/node.zip
var node []byte

//go:embed parts/open.exe
var open []byte

func main() {
	quiet := slices.Contains(os.Args[1:], "--quiet")
	// A second click while the first one still works.
	kernel := win.DLL("kernel32")
	_, _, err := kernel.NewProc("CreateMutexW").Call(0, 0, uintptr(unsafe.Pointer(win.Ptr("Local\\HubWindowsSetup"))))
	if err == syscall.ERROR_ALREADY_EXISTS && !quiet {
		return
	}
	if quiet {
		err = work(func(string, float64) {})
	} else {
		err = show(work)
	}
	if err != nil {
		if !quiet {
			win.Say(err.Error(), win.Bad)
		} else {
			os.Stderr.WriteString(err.Error())
		}
		os.Exit(1)
	}
}

// Where the owner moved the Hub to, or its first place. See agent/place.mjs.
func place(base string) string {
	var p struct{ Program string }
	data, err := os.ReadFile(filepath.Join(base, "AI-Memory-Hub", "finora", "place.json"))
	if err == nil && json.Unmarshal(data, &p) == nil && filepath.IsAbs(p.Program) {
		if _, err := os.Stat(filepath.Dir(p.Program)); err == nil {
			return p.Program
		}
	}
	return filepath.Join(base, "Programs", win.Title)
}

func work(tell func(text string, share float64)) error {
	base := os.Getenv("LOCALAPPDATA")
	if !filepath.IsAbs(base) {
		return errors.New("Không xác định được thư mục của tài khoản Windows này.")
	}
	dir := place(base)
	tell("Đang chép chương trình…", 0)
	if err := install(dir, hub, node, open, func(s float64) { tell("", s) }); err != nil {
		if errors.Is(err, syscall.Errno(112)) {
			return errors.New("Ổ đĩa không còn đủ chỗ. Hub Windows cần khoảng 200 MB.")
		}
		return errors.New("Chưa chép được Hub Windows vào máy. Đóng Hub nếu đang mở, tạm dừng phần mềm diệt virus nếu nó chặn, rồi mở lại tệp này.\n\n" + err.Error())
	}
	tell("Đang tạo biểu tượng…", 0.96)
	// Without icons the Hub still works, and its next start tries again.
	_ = win.Node(dir, filepath.Join("agent", "install.mjs"), "in")
	tell("Đang mở Hub Windows…", 0.98)
	return win.Node(dir, filepath.Join("agent", "finora-open.mjs"))
}

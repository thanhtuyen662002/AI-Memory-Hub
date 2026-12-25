// What both programs need of Windows. No console window ever opens.
package win

import (
	"bytes"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

const Title = "Hub Windows"

// The program an installed Hub is opened with. agent/keep.mjs names it too.
const Program = "Hub Windows.exe"

func Ptr(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }

// From the system folder only, never from the folder this file was saved to.
func DLL(name string) *syscall.LazyDLL {
	var buf [261]uint16
	n, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("GetSystemDirectoryW").Call(uintptr(unsafe.Pointer(&buf[0])), 261)
	if n == 0 || n >= 261 {
		panic("System directory unavailable")
	}
	return syscall.NewLazyDLL(syscall.UTF16ToString(buf[:n]) + "\\" + name + ".dll")
}

const (
	Bad  = 0x10
	Ask  = 0x24
	Good = 0x40
)

// Reports whether the answer was yes.
func Say(text string, kind uintptr) bool {
	r, _, _ := DLL("user32").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(Ptr(text))), uintptr(unsafe.Pointer(Ptr(Title))), kind|0x10000)
	return r == 6
}

func Hidden(dir, name string, args ...string) *exec.Cmd {
	c := exec.Command(name, args...)
	c.Dir = dir
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	return c
}

// Runs a script of the Hub in this folder with the Node.js beside it. The error
// holds what the script said, and Code its exit code.
type Failed struct {
	Code int
	Text string
}

func (f Failed) Error() string { return f.Text }

func Node(dir string, args ...string) error {
	exe := filepath.Join(dir, "node", "node.exe")
	if _, err := os.Stat(exe); err != nil {
		return Failed{-1, "Hub Windows thiếu tệp. Tải lại bộ cài từ trang web rồi mở nó."}
	}
	c := Hidden(dir, exe, args...)
	var said bytes.Buffer
	c.Stderr = &said
	err := c.Run()
	if err == nil {
		return nil
	}
	code := -1
	var exit *exec.ExitError
	if errors.As(err, &exit) {
		code = exit.ExitCode()
	}
	text := strings.TrimSpace(said.String())
	// The Hub speaks Vietnamese. What Node.js itself says helps nobody here.
	if text == "" || strings.Contains(text, "node:internal") {
		text = "Chưa mở được Hub Windows. Tải lại bộ cài từ trang web rồi mở nó."
	}
	return Failed{code, text}
}

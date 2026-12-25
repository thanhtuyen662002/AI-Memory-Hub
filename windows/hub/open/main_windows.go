// The icon of an installed Hub: opens it, and takes it off this machine.
package main

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
	"time"

	"finora.local/hub-windows/win"
)

func main() {
	args := os.Args[1:]
	quiet := slices.Contains(args, "--quiet")
	exe, err := os.Executable()
	if err == nil {
		switch {
		case len(args) == 3 && args[0] == "--remove":
			err = remove(args[1])
		case slices.Contains(args, "--uninstall"):
			err = uninstall(exe, quiet)
		default:
			err = win.Node(filepath.Dir(exe), filepath.Join("agent", "finora-open.mjs"))
		}
	}
	if err != nil {
		if !quiet {
			win.Say(err.Error(), win.Bad)
		}
		var f win.Failed
		if errors.As(err, &f) && f.Code > 0 {
			os.Exit(f.Code)
		}
		os.Exit(1)
	}
}

func uninstall(exe string, quiet bool) error {
	dir := filepath.Dir(exe)
	if !quiet && !win.Say("Gỡ Hub Windows khỏi máy này?\n\nThư mục dự án, cuộc trò chuyện và đăng nhập vẫn được giữ trên máy. Cài lại là dùng tiếp được.", win.Ask) {
		return nil
	}
	if err := win.Node(dir, filepath.Join("agent", "install.mjs"), "out"); err != nil {
		return err
	}
	// A running program cannot delete itself, so a copy does the rest.
	temp, err := os.MkdirTemp("", "hub-windows-")
	if err != nil {
		return err
	}
	data, err := os.ReadFile(exe)
	if err != nil {
		return err
	}
	copied := filepath.Join(temp, "remove.exe")
	if err := os.WriteFile(copied, data, 0o700); err != nil {
		return err
	}
	how := "loud"
	if quiet {
		how = "--quiet"
	}
	return win.Hidden(temp, copied, "--remove", dir, how).Start()
}

// The scripts are gone already. Left are Node.js, this program and the folder,
// which stays when somebody put files of their own into it.
func remove(dir string) error {
	exe := filepath.Join(dir, win.Program)
	if _, err := os.Stat(filepath.Join(dir, "agent")); err == nil {
		return win.Failed{Code: 1, Text: "Chưa gỡ hết Hub Windows. Hãy gỡ lại lần nữa."}
	}
	for i := 0; i < 60; i++ {
		for _, f := range append(win.Aside(dir), filepath.Join(dir, "node"), exe) {
			os.RemoveAll(f)
		}
		if _, err := os.Stat(exe); os.IsNotExist(err) {
			if _, err := os.Stat(filepath.Join(dir, "node")); os.IsNotExist(err) {
				break
			}
		}
		time.Sleep(250 * time.Millisecond)
	}
	os.Remove(dir)
	if !slices.Contains(os.Args, "--quiet") {
		win.Say("Đã gỡ Hub Windows. Dự án và cuộc trò chuyện vẫn còn trên máy này.", win.Good)
	}
	own, err := os.Executable()
	if err != nil {
		return nil
	}
	// Its last own trace, a moment after it has ended.
	temp := filepath.Dir(own)
	system := filepath.Join(os.Getenv("SystemRoot"), "System32")
	c := win.Hidden(system, filepath.Join(system, "cmd.exe"))
	c.SysProcAttr.CmdLine = `cmd.exe /d /c ping -n 3 127.0.0.1 >nul & rd /s /q "` + temp + `"`
	_ = c.Start()
	return nil
}

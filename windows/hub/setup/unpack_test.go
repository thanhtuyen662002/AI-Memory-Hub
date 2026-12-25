package main

import (
	"archive/zip"
	"bytes"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"finora.local/hub-windows/win"
)

func pack(t *testing.T, files ...string) []byte {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for i := 0; i < len(files); i += 2 {
		w, err := z.Create(files[i])
		if err != nil {
			t.Fatal(err)
		}
		w.Write([]byte(files[i+1]))
	}
	z.Close()
	return b.Bytes()
}
func release(t *testing.T, at int, text string) []byte {
	return pack(t, card, fmt.Sprintf(`{"at":%d}`, at), "agent/finora.mjs", text)
}

func TestInstall(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "Hub của tôi")
	node := pack(t, "node.exe", "node 1", "node_modules/npm/package.json", "{}")
	var last float64
	put := func(hub, node []byte) {
		t.Helper()
		last = 0
		if err := install(dir, hub, node, []byte("open"), func(s float64) {
			if s < last || s > 1 {
				t.Fatal("progress", last, s)
			}
			last = s
		}); err != nil {
			t.Fatal(err)
		}
	}
	want := func(file, text string) {
		t.Helper()
		b, err := os.ReadFile(filepath.Join(dir, file))
		if err != nil || string(b) != text {
			t.Fatal(file, string(b), err)
		}
	}
	put(release(t, 5, "five"), node)
	want("agent/finora.mjs", "five")
	want("node/node.exe", "node 1")
	want(win.Program, "open")
	// An older installer opened again must not undo an update.
	put(release(t, 4, "four"), node)
	want("agent/finora.mjs", "five")
	// The same one repairs, a newer one updates.
	os.WriteFile(filepath.Join(dir, "agent/finora.mjs"), []byte("broken"), 0o644)
	put(release(t, 5, "five"), node)
	want("agent/finora.mjs", "five")
	put(release(t, 6, "six"), pack(t, "node.exe", "node 2"))
	want("agent/finora.mjs", "six")
	want("node/node.exe", "node 2")
	// A lost Node.js comes back, even from an older installer.
	os.Remove(filepath.Join(dir, "node/node.exe"))
	put(release(t, 4, "four"), node)
	want("node/node.exe", "node 1")
	want("agent/finora.mjs", "six")
	if err := unpack(pack(t, "../evil.txt", "x"), dir, "", func(int64, int64) {}); err == nil {
		t.Fatal("left its folder")
	}
}

// Node.js runs while the Hub is installed over it.
func TestPlaceOverRunning(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "running.exe")
	from, _ := os.ReadFile(filepath.Join(os.Getenv("SystemRoot"), "System32", "PING.EXE"))
	if err := os.WriteFile(file, from, 0o700); err != nil {
		t.Fatal(err)
	}
	c := exec.Command(file, "-n", "30", "127.0.0.1")
	if err := c.Start(); err != nil {
		t.Skip(err)
	}
	if err := win.Place(file, []byte("new")); err != nil {
		t.Fatal(err)
	}
	b, _ := os.ReadFile(file)
	if string(b) != "new" || len(win.Aside(dir)) != 1 {
		t.Fatal(string(b), win.Aside(dir))
	}
	c.Process.Kill()
	c.Wait()
}

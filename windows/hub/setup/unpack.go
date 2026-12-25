package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"

	"finora.local/hub-windows/win"
)

const card = "agent/release.json"

// When a package was made. An installed Hub may be newer than this installer,
// because it keeps itself up to date.
func at(data []byte) int64 {
	var c struct{ At int64 }
	if json.Unmarshal(data, &c) != nil {
		return 0
	}
	return c.At
}

func read(f *zip.File) ([]byte, error) {
	r, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer r.Close()
	return io.ReadAll(r)
}

// Writes the files of a ZIP below a folder. `last` comes at the end: it tells
// that all the others are there.
func unpack(data []byte, dir, last string, step func(done, all int64)) error {
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return err
	}
	var end *zip.File
	var done, all int64
	for _, f := range z.File {
		all += int64(f.UncompressedSize64)
	}
	put := func(f *zip.File) error {
		if !filepath.IsLocal(filepath.FromSlash(f.Name)) {
			return errors.New("unexpected path in the package")
		}
		if f.FileInfo().IsDir() {
			return nil
		}
		b, err := read(f)
		if err != nil {
			return err
		}
		done += int64(len(b))
		step(done, all)
		return win.Place(filepath.Join(dir, filepath.FromSlash(f.Name)), b)
	}
	for _, f := range z.File {
		if f.Name == last {
			end = f
			continue
		}
		if err := put(f); err != nil {
			return err
		}
	}
	if end != nil {
		return put(end)
	}
	return nil
}

func packed(data []byte) int64 {
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return 0
	}
	for _, f := range z.File {
		if f.Name == card {
			b, _ := read(f)
			return at(b)
		}
	}
	return 0
}

// The whole Hub in its folder. What is there already and not older stays.
func install(dir string, hub, node, open []byte, step func(share float64)) error {
	for _, d := range []string{dir, filepath.Join(dir, "node")} {
		for _, f := range win.Aside(d) {
			os.Remove(f)
		}
	}
	mark := filepath.Join(dir, "node", "hub-node.txt")
	sum := sha256.Sum256(node)
	id := hex.EncodeToString(sum[:])
	had, _ := os.ReadFile(mark)
	_, err := os.Stat(filepath.Join(dir, "node", "node.exe"))
	if err != nil || string(had) != id {
		os.Remove(mark)
		if err := unpack(node, filepath.Join(dir, "node"), "node.exe", func(done, all int64) { step(0.85 * float64(done) / float64(all)) }); err != nil {
			return err
		}
		if err := win.Place(mark, []byte(id)); err != nil {
			return err
		}
	}
	mine, _ := os.ReadFile(filepath.Join(dir, filepath.FromSlash(card)))
	if at(mine) <= packed(hub) {
		if err := unpack(hub, dir, card, func(done, all int64) { step(0.85 + 0.1*float64(done)/float64(all)) }); err != nil {
			return err
		}
	}
	return win.Place(filepath.Join(dir, win.Program), open)
}

package win

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const aside = ".hub-old-"

// Puts a file in its place at once, or not at all. A program that runs cannot
// be written over, but it can be moved aside, and it goes on from there.
func Place(file string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return err
	}
	fresh := file + ".hub-new"
	if err := os.WriteFile(fresh, data, 0o644); err != nil {
		return err
	}
	var err error
	for i := range 8 {
		if err = os.Rename(fresh, file); err == nil {
			return nil
		}
		old := file + aside + strconv.FormatInt(time.Now().UnixNano(), 36)
		if os.Rename(file, old) == nil {
			if err = os.Rename(fresh, file); err == nil {
				os.Remove(old)
				return nil
			}
			os.Rename(old, file)
		}
		// A virus scanner may hold a file for a moment.
		time.Sleep(time.Duration(i+1) * 100 * time.Millisecond)
	}
	os.Remove(fresh)
	return err
}

// What was moved aside in this folder, to be deleted once nothing runs from it.
func Aside(dir string) (found []string) {
	list, _ := os.ReadDir(dir)
	for _, e := range list {
		if strings.Contains(e.Name(), aside) {
			found = append(found, filepath.Join(dir, e.Name()))
		}
	}
	return
}

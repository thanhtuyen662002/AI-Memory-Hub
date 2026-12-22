package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func post(b *bridge, path, body string) int {
	r := httptest.NewRequest("POST", "/"+path, strings.NewReader(body))
	r.RemoteAddr = "127.0.0.1:1001"
	r.Host = address
	r.Header.Set("Origin", origin)
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("X-Finora", "1")
	w := httptest.NewRecorder()
	b.ServeHTTP(w, r)
	return w.Code
}

func TestDeadlines(t *testing.T) {
	b := newBridge()
	if remaining := time.Until(b.until); remaining > 5*time.Minute || remaining < 299*time.Second {
		t.Fatal("wrong idle period")
	}
	s := strings.Repeat("s", 43)
	h := sha256.Sum256([]byte(s))
	channel := strings.Repeat("abcdef01", 8)
	body := fmt.Sprintf(`{"channel":"%s","expected":"%s"}`, channel, hex.EncodeToString(h[:]))
	if post(b, "bind", body) != 200 {
		t.Fatal("bind")
	}
	tag, left := b.status()
	if tag != "ABCDEF" || left != 180 {
		t.Fatal(tag, left)
	}
	b.callback(httptest.NewRecorder(), "state="+s+"&code=sample-code")
	b.until = time.Now().Add(-time.Second)
	if post(b, "read", body) != 403 {
		t.Fatal("leak after expiry")
	}
	b.status()
	if !b.done || b.result != nil || b.channel != "" || b.expected != "" {
		t.Fatal("expired data retained")
	}
}

func TestParallelReads(t *testing.T) {
	b := newBridge()
	b.channel = strings.Repeat("f", 64)
	b.result = map[string]bool{"denied": true}
	payload := fmt.Sprintf(`{"channel":"%s"}`, b.channel)
	status := make(chan int, 20)
	for i := 0; i < 20; i++ {
		go func() { status <- post(b, "read", payload) }()
	}
	ok := 0
	for i := 0; i < 20; i++ {
		if <-status == 200 {
			ok++
		}
	}
	if ok != 1 {
		t.Fatal(ok)
	}
}

func TestNoCrossChannelOrMalformed(t *testing.T) {
	b := newBridge()
	b.channel = strings.Repeat("b", 64)
	if post(b, "close", `{"channel":"`+strings.Repeat("c", 64)+`"}`) != 403 || b.done {
		t.Fatal("wrong channel")
	}
	if post(b, "check", "{}{}") != 400 {
		t.Fatal("trailing data")
	}
	if post(b, "bind", `{"extra":"bad"}`) != 400 {
		t.Fatal("unexpected field")
	}
	for _, q := range []string{"code=a12345678&error=bad", "code=q12345678&code=q12345678", "code=abc%0A123456", "code=%ZZ", "code=short"} {
		state := strings.Repeat("s", 43)
		sum := sha256.Sum256([]byte(state))
		b.expected = hex.EncodeToString(sum[:])
		w := httptest.NewRecorder()
		b.callback(w, "state="+state+"&"+q)
		if w.Code != 400 || b.result != nil {
			t.Fatal("invalid callback", q)
		}
	}
}

// The page after the sign-in: its words, both themes, and nothing of the address.
func TestPage(t *testing.T) {
	b := newBridge()
	s := strings.Repeat("s", 43)
	h := sha256.Sum256([]byte(s))
	b.expected, b.channel = hex.EncodeToString(h[:]), strings.Repeat("f", 64)
	for _, want := range []struct {
		query, words string
		code         int
	}{
		{"state=" + s + "&code=sample-code", "Đã nhận phản hồi của OpenAI.", 200},
		{"state=" + s + "&code=sample-code", "Liên kết đã hết hạn hoặc không thuộc lượt này.", 400},
	} {
		w := httptest.NewRecorder()
		b.callback(w, want.query)
		page := w.Body.String()
		if w.Code != want.code || !strings.Contains(page, "<h1>"+want.words+"</h1>") {
			t.Fatal(w.Code, page)
		}
		if !strings.Contains(page, "prefers-color-scheme:dark") || strings.Contains(page, "%!") || strings.Contains(page, "sample-code") || strings.Contains(page, s) {
			t.Fatal(page)
		}
	}
}

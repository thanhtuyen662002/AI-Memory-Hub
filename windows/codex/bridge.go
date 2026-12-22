// One local callback per process. No external connections or persistence.
package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const origin = "https://memory.finora.io.vn"
const address = "127.0.0.1:1455"

type bridge struct {
	mu                sync.Mutex
	channel, expected string
	result            any
	until             time.Time
	done              bool
	stop              chan struct{}
}

func newBridge() *bridge {
	return &bridge{until: time.Now().Add(5 * time.Minute), stop: make(chan struct{})}
}

func (b *bridge) status() (string, int) {
	b.mu.Lock()
	defer b.mu.Unlock()
	left := time.Until(b.until)
	if left <= 0 && !b.done {
		b.finish()
	}
	if b.done {
		return "", 0
	}
	seconds := int((left + time.Second - 1) / time.Second)
	if b.channel == "" {
		return "", seconds
	}
	return strings.ToUpper(b.channel[:6]), seconds
}

func (b *bridge) finish() {
	b.done = true
	b.channel, b.expected, b.result = "", "", nil
	close(b.stop)
}

func validHex(s string) bool {
	if len(s) != 64 {
		return false
	}
	_, err := hex.DecodeString(s)
	return err == nil && strings.ToLower(s) == s
}
func equal(a, b string) bool { return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1 }

func (b *bridge) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("Connection", "close")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
	h.Set("Content-Type", "application/json")
	reject := func(status int) { w.WriteHeader(status); io.WriteString(w, "{}") }
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil || host != "127.0.0.1" || r.Host != address || r.URL.IsAbs() || len(r.RequestURI) > 6500 {
		reject(403)
		return
	}
	if r.Method == "GET" && strings.HasPrefix(r.RequestURI, "/auth/callback?") {
		b.callback(w, r.URL.RawQuery)
		return
	}
	one := func(key, value string) bool { v := r.Header.Values(key); return len(v) == 1 && v[0] == value }
	switch r.RequestURI {
	case "/check", "/bind", "/read", "/close":
	default:
		reject(403)
		return
	}
	if !one("Origin", origin) {
		reject(403)
		return
	}
	h.Set("Access-Control-Allow-Origin", origin)
	h.Set("Vary", "Origin")
	if r.Method == "OPTIONS" && one("Access-Control-Request-Method", "POST") {
		h.Set("Access-Control-Allow-Methods", "POST")
		h.Set("Access-Control-Allow-Headers", "Content-Type, X-Finora")
		h.Set("Access-Control-Allow-Private-Network", "true")
		w.WriteHeader(204)
		return
	}
	if r.Method != "POST" || !one("X-Finora", "1") || !one("Content-Type", "application/json") || len(r.Header.Values("Cookie")) > 0 {
		reject(403)
		return
	}
	if r.ContentLength < 0 || r.ContentLength > 500 {
		reject(413)
		return
	}
	var data struct{ Channel, Expected string }
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 500))
	dec.DisallowUnknownFields()
	if dec.Decode(&data) != nil || dec.Decode(new(any)) != io.EOF {
		reject(400)
		return
	}

	b.mu.Lock()
	defer b.mu.Unlock()
	if b.done || !time.Now().Before(b.until) {
		reject(403)
		return
	}
	if r.RequestURI == "/check" {
		if b.channel != "" {
			reject(409)
			return
		}
		io.WriteString(w, `{"finora":1,"version":2}`)
		return
	}
	if !validHex(data.Channel) {
		reject(403)
		return
	}
	if r.RequestURI == "/bind" {
		if b.channel != "" || !validHex(data.Expected) {
			reject(409)
			return
		}
		b.channel, b.expected = data.Channel, data.Expected
		b.until = time.Now().Add(3 * time.Minute)
		io.WriteString(w, `{"ok":true}`)
		return
	}
	if !equal(data.Channel, b.channel) {
		reject(403)
		return
	}
	if r.RequestURI == "/read" {
		if b.result == nil {
			io.WriteString(w, `{"pending":true}`)
			return
		}
		json.NewEncoder(w).Encode(b.result)
	} else {
		io.WriteString(w, `{"ok":true}`)
	}
	b.finish()
}

func (b *bridge) callback(w http.ResponseWriter, raw string) {
	q, err := url.ParseQuery(raw)
	state, code := q.Get("state"), q.Get("code")
	digest := sha256.Sum256([]byte(state))
	denied := len(q["error"]) == 1 && q.Get("error") != "" && !q.Has("code")
	validCode := !q.Has("error") && len(q["code"]) == 1 && len(code) >= 8 && len(code) <= 4096 &&
		strings.Trim(code, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.~") == ""
	b.mu.Lock()
	valid := !b.done && time.Now().Before(b.until) && b.result == nil && b.expected != "" &&
		err == nil && len(q["state"]) == 1 && len(state) == 43 && equal(hex.EncodeToString(digest[:]), b.expected) && (validCode || denied)
	msg := "Liên kết đã hết hạn hoặc không thuộc lượt này."
	if valid {
		if denied {
			b.result = map[string]bool{"denied": true}
			msg = "Bạn chưa cấp quyền cho Codex."
		} else {
			b.result = map[string]string{"code": code, "state": state}
			msg = "Đã nhận phản hồi của OpenAI."
		}
	}
	b.mu.Unlock()
	var random [16]byte
	rand.Read(random[:])
	nonce := hex.EncodeToString(random[:])
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'")
	if !valid {
		w.WriteHeader(400)
	}
	fmt.Fprintf(w, `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Memory Hub</title><script nonce="%s">history.replaceState(null,"","/")</script>
 <style nonce="%s">
 :root{color-scheme:light dark;--bg:#f5f5f8;--card:#ffffff;--line:#e3e3ea;--text:#1a1a23;--muted:#565668}
 @media(prefers-color-scheme:dark){:root{--bg:#101014;--card:#17171c;--line:#2b2b35;--text:#ececf1;--muted:#b0b0bf}}
 body{display:grid;place-items:center;box-sizing:border-box;min-height:100vh;margin:0;padding:24px 16px;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,"Segoe UI",sans-serif}
 main{box-sizing:border-box;width:min(404px,100%%);padding:26px 28px 28px;border:1px solid var(--line);border-radius:18px;background:var(--card)}
 b{font-size:15px;font-weight:600}h1{margin:16px 0 8px;font-size:21px;line-height:1.3}p{margin:0;color:var(--muted)}
 </style>
 <main><b>Memory Hub</b><h1>%s</h1><p>Quay lại thẻ Memory Hub để xem kết quả. Bạn có thể đóng thẻ này.</p></main></html>`, nonce, nonce, msg)
}

func serve(l net.Listener, b *bridge) {
	server := http.Server{Handler: b, ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second,
		WriteTimeout: 5 * time.Second, MaxHeaderBytes: 8192, ErrorLog: log.New(io.Discard, "", 0)}
	server.SetKeepAlivesEnabled(false)
	go func() {
		if err := server.Serve(l); err != http.ErrServerClosed {
			b.mu.Lock()
			if !b.done {
				b.finish()
			}
			b.mu.Unlock()
		}
	}()
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			b.status()
		case <-b.stop:
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			server.Shutdown(ctx)
			return
		}
	}
}

package httpapi

import (
	"testing"
	"time"

	"github.com/jessy/deskpilot/backend/internal/pairing"
	"github.com/jessy/deskpilot/backend/internal/store"
)

func shortWaits(t *testing.T) {
	CodeWait = 50 * time.Millisecond
	t.Cleanup(func() { CodeWait = 25 * time.Second })
}

func msg(room, text string) map[string]any {
	return map[string]any{"room": room, "msg": map[string]string{"t": text}}
}

func TestPairingCodeRelay(t *testing.T) {
	shortWaits(t)
	srv := newServer(t)
	jess := signUp(t, srv, "jess@example.com")
	other := signUp(t, srv, "other@example.com")
	claim, dev := "claim-tok", "device-tok"
	body := map[string]any{"token_hash": store.HashToken(claim), "device_token_hash": store.HashToken(dev), "name": "Mac", "os": "darwin"}

	if _, out := call(t, srv, "POST", "/api/pairing/offer", "", body); out["code_room"] != nil {
		t.Fatalf("an agent that doesn't ask gets no code: %v", out)
	}
	body["code"] = true
	code, out := call(t, srv, "POST", "/api/pairing/offer", "", body)
	room, _ := out["code_room"].(string)
	if code != 200 || len(room) != 3 {
		t.Fatalf("offer: %d %v", code, out)
	}
	offer := out["offer_id"].(string)
	inbox := "/api/pairing/offer/" + offer + "/code"

	if code, _ := call(t, srv, "POST", "/api/pairing/codes", "", msg(room, "hi")); code != 401 {
		t.Fatalf("typing a code needs a sign-in, got %d", code)
	}
	if code, _ := call(t, srv, "POST", "/api/pairing/codes", jess, msg("nope", "hi")); code != 404 {
		t.Fatalf("unknown room: %d", code)
	}
	code, out = call(t, srv, "POST", "/api/pairing/codes", jess, msg(room, "start"))
	if code != 200 {
		t.Fatalf("start: %d %v", code, out)
	}
	conv := out["id"].(string)

	if code, _ := call(t, srv, "GET", inbox, "wrong", nil); code != 404 {
		t.Fatalf("only the computer reads its inbox, got %d", code)
	}
	_, out = call(t, srv, "GET", inbox, dev, nil)
	first := out["msgs"].([]any)[0].(map[string]any)
	if first["conv"] != conv || first["account"] != "jess@example.com" || first["msg"].(map[string]any)["t"] != "start" {
		t.Fatalf("inbox: %v", out)
	}
	if code, _ := call(t, srv, "POST", inbox+"/"+conv, "wrong", msg("", "x")); code != 404 {
		t.Fatalf("only the computer replies, got %d", code)
	}
	if code, _ := call(t, srv, "POST", inbox+"/"+conv, dev, msg("", "answer")); code != 200 {
		t.Fatalf("reply: %d", code)
	}
	if code, _ := call(t, srv, "GET", "/api/pairing/codes/"+conv, other, nil); code != 404 {
		t.Fatalf("another user must not read the reply, got %d", code)
	}
	if code, _ := call(t, srv, "POST", "/api/pairing/codes/"+conv, other, msg("", "x")); code != 404 {
		t.Fatalf("another user must not speak for it, got %d", code)
	}
	_, out = call(t, srv, "GET", "/api/pairing/codes/"+conv, jess, nil)
	if out["msgs"].([]any)[0].(map[string]any)["t"] != "answer" {
		t.Fatalf("reply not delivered: %v", out)
	}
	if code, out := call(t, srv, "GET", "/api/pairing/codes/"+conv+"?after=1", jess, nil); code != 200 || len(out["msgs"].([]any)) != 0 {
		t.Fatalf("nothing more yet: %d %v", code, out)
	}
	if code, _ := call(t, srv, "POST", "/api/pairing/codes/"+conv, jess, msg("", "confirm")); code != 200 {
		t.Fatalf("confirm: %d", code)
	}
	if code, _ := call(t, srv, "POST", "/api/pairing/codes/"+conv, jess, msg("", "more")); code != 400 {
		t.Fatalf("a third message must be refused, got %d", code)
	}

	// claimed: the code is gone
	phone := map[string]string{"pub": "cGhvbmUta2V5", "name": "Chrome", "mac": "bWFj"}
	if code, out := call(t, srv, "POST", "/api/pairing/claim", jess, map[string]any{"offer_id": offer, "token": claim, "phone": phone}); code != 200 {
		t.Fatalf("claim: %d %v", code, out)
	}
	if code, _ := call(t, srv, "POST", "/api/pairing/codes", jess, msg(room, "again")); code != 404 {
		t.Fatalf("a used code must be gone, got %d", code)
	}
}

func TestPairingCodeLimits(t *testing.T) {
	shortWaits(t)
	srv := newServer(t)
	jess := signUp(t, srv, "jess@example.com")
	other := signUp(t, srv, "other@example.com")
	dev := addComputer(t, srv, jess, "MacBook")
	_, out := call(t, srv, "POST", "/api/pairing/offer", dev, map[string]any{"token_hash": store.HashToken("c"), "code": true})
	room := out["code_room"].(string)

	if code, _ := call(t, srv, "POST", "/api/pairing/codes", other, msg(room, "hi")); code != 403 {
		t.Fatalf("a computer on another account can't be tried, got %d", code)
	}
	for i := range pairing.MaxStartsPerCode {
		if code, out := call(t, srv, "POST", "/api/pairing/codes", jess, msg(room, "guess")); code != 200 {
			t.Fatalf("try %d: %d %v", i, code, out)
		}
	}
	if code, _ := call(t, srv, "POST", "/api/pairing/codes", jess, msg(room, "guess")); code != 410 {
		t.Fatalf("a code tried too often must stop working, got %d", code)
	}
	last := 0
	for range 20 {
		last, _ = call(t, srv, "POST", "/api/pairing/codes", jess, msg(room, "guess"))
	}
	if last != 429 {
		t.Fatalf("guessing must be slowed down, got %d", last)
	}
}

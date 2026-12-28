package pairing

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"
)

func TestCodeRoomsAreUniqueAndExpire(t *testing.T) {
	cs := NewCodes()
	now := time.Now()
	cs.now = func() time.Time { return now }
	seen := map[string]bool{}
	for i := range roomCount {
		n := cs.Open(string(rune(i+1000)), "", now.Add(time.Minute))
		if n == "" || seen[n] {
			t.Fatalf("room %q handed out twice or missing", n)
		}
		seen[n] = true
	}
	if n := cs.Open("extra", "", now.Add(time.Minute)); n != "" {
		t.Fatalf("no room is free, got %q", n)
	}
	id, err := cs.Start("007", "u", "u@example.com", json.RawMessage(`{}`))
	if err != nil {
		t.Fatal(err)
	}
	now = now.Add(2 * time.Minute)
	if _, err := cs.Replies(context.Background(), id, "u", 0, time.Second); !errors.Is(err, ErrNoCode) {
		t.Fatalf("expired conversation: %v", err)
	}
	if len(cs.byConv)+len(cs.byOffer)+len(cs.rooms) != 0 {
		t.Fatal("expired rooms must leave nothing behind")
	}
	if n := cs.Open("extra", "", now.Add(time.Minute)); n == "" {
		t.Fatal("rooms are free again")
	}
}

func TestAReplyWakesTheWaitingBrowser(t *testing.T) {
	cs := NewCodes()
	n := cs.Open("offer", "", time.Now().Add(time.Minute))
	id, _ := cs.Start(n, "u", "", json.RawMessage(`{}`))
	go func() {
		time.Sleep(20 * time.Millisecond)
		_ = cs.Reply("offer", id, json.RawMessage(`{"t":"answer"}`))
	}()
	got, err := cs.Replies(context.Background(), id, "u", 0, 5*time.Second)
	if err != nil || len(got) != 1 {
		t.Fatalf("%v %v", got, err)
	}
	if err := cs.Reply("offer", id, make([]byte, MaxCodeMsgBytes+1)); !errors.Is(err, ErrCodeMsg) {
		t.Fatalf("too big: %v", err)
	}
}

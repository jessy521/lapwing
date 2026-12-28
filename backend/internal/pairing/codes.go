package pairing

// Codes let a browser find a computer's pairing offer by a short code typed by hand (docs/SECURITY.md,
// "Pairing by code").
//
// A code is a room number, given out here, followed by digits only the computer and the person see. The
// signed-in browser starts a conversation in the room and the two run a password-authenticated key exchange
// (CPace) over the secret digits, through this relay. Then the computer sends its usual pairing link,
// encrypted with the resulting key, and the browser claims the offer as if it had opened that link.
//
// The backend sees the room number and opaque messages. It never sees the secret digits, and each exchange
// gives anyone in the middle, itself included, a single guess at them. The computer enforces its own limit
// on guesses; the one here only stops strangers early.

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"sync"
	"time"
)

const (
	roomCount        = 1000 // three digits
	MaxStartsPerCode = 5
	maxBrowserMsgs   = 2 // start, confirm
	maxComputerMsgs  = 3 // answer, link or refusal
	MaxCodeMsgBytes  = 4096
)

var (
	ErrNoCode    = errors.New("That code isn't right, or it has expired. Check it on the computer.")
	ErrCodeSpent = errors.New("That code was tried too many times. Make a new one on the computer.")
	ErrCodeMsg   = errors.New("bad message")
)

// CodeMsg is one message from a browser to the computer, with who sent it.
type CodeMsg struct {
	Conv    string          `json:"conv"`
	Account string          `json:"account"` // the email the browser is signed in with
	Msg     json.RawMessage `json:"msg"`
}

type conv struct {
	userID, account string
	sent            int
	replies         []json.RawMessage
}

type room struct {
	number  string
	offerID string
	owner   string // the computer's account, if it already has one: nobody else may try the code
	expires time.Time
	inbox   []CodeMsg
	convs   map[string]*conv
	wake    chan struct{} // closed (and replaced) on every message
}

// Codes holds the open rooms in memory: a restart only means making a new code.
type Codes struct {
	mu      sync.Mutex
	rooms   map[string]*room // by number
	byOffer map[string]*room
	byConv  map[string]*room
	now     func() time.Time
}

func NewCodes() *Codes {
	return &Codes{rooms: map[string]*room{}, byOffer: map[string]*room{}, byConv: map[string]*room{}, now: time.Now}
}

func (cs *Codes) drop(r *room) {
	delete(cs.rooms, r.number)
	delete(cs.byOffer, r.offerID)
	for id := range r.convs {
		delete(cs.byConv, id)
	}
	close(r.wake) // anyone waiting returns and sees it gone
}

func (cs *Codes) sweep() {
	now := cs.now()
	for _, r := range cs.rooms {
		if !now.Before(r.expires) {
			cs.drop(r)
		}
	}
}

func (r *room) notify() {
	close(r.wake)
	r.wake = make(chan struct{})
}

// Open gives an offer a room number, or "" when none is free (the link and QR code still work).
func (cs *Codes) Open(offerID, owner string, expires time.Time) string {
	cs.mu.Lock()
	defer cs.mu.Unlock()
	cs.sweep()
	start, err := rand.Int(rand.Reader, big.NewInt(roomCount))
	if err != nil {
		return ""
	}
	for i := range roomCount {
		n := fmt.Sprintf("%03d", (int(start.Int64())+i)%roomCount)
		if cs.rooms[n] == nil {
			r := &room{number: n, offerID: offerID, owner: owner, expires: expires, convs: map[string]*conv{},
				wake: make(chan struct{})}
			cs.rooms[n], cs.byOffer[offerID] = r, r
			return n
		}
	}
	return ""
}

// Close ends an offer's room (it was claimed).
func (cs *Codes) Close(offerID string) {
	cs.mu.Lock()
	defer cs.mu.Unlock()
	if r := cs.byOffer[offerID]; r != nil {
		cs.drop(r)
	}
}

func validMsg(m json.RawMessage) bool { return len(m) > 0 && len(m) <= MaxCodeMsgBytes }

// Start begins a conversation between a signed-in browser and the computer showing this room's code.
func (cs *Codes) Start(number, userID, account string, msg json.RawMessage) (string, error) {
	if !validMsg(msg) {
		return "", ErrCodeMsg
	}
	b := make([]byte, 18)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	id := base64.RawURLEncoding.EncodeToString(b)
	cs.mu.Lock()
	defer cs.mu.Unlock()
	cs.sweep()
	r := cs.rooms[number]
	switch {
	case r == nil:
		return "", ErrNoCode
	case r.owner != "" && r.owner != userID:
		return "", ErrNotOwner
	case len(r.convs) >= MaxStartsPerCode:
		return "", ErrCodeSpent
	}
	r.convs[id] = &conv{userID: userID, account: account, sent: 1}
	cs.byConv[id] = r
	r.inbox = append(r.inbox, CodeMsg{Conv: id, Account: account, Msg: msg})
	r.notify()
	return id, nil
}

// Say adds the browser's next message.
func (cs *Codes) Say(id, userID string, msg json.RawMessage) error {
	if !validMsg(msg) {
		return ErrCodeMsg
	}
	cs.mu.Lock()
	defer cs.mu.Unlock()
	cs.sweep()
	r := cs.byConv[id]
	if r == nil || r.convs[id].userID != userID {
		return ErrNoCode
	}
	c := r.convs[id]
	if c.sent >= maxBrowserMsgs {
		return ErrCodeMsg
	}
	c.sent++
	r.inbox = append(r.inbox, CodeMsg{Conv: id, Account: c.account, Msg: msg})
	r.notify()
	return nil
}

// Reply is the computer's message to one browser. The caller has checked that the computer owns the offer.
func (cs *Codes) Reply(offerID, id string, msg json.RawMessage) error {
	if !validMsg(msg) {
		return ErrCodeMsg
	}
	cs.mu.Lock()
	defer cs.mu.Unlock()
	cs.sweep()
	r := cs.byOffer[offerID]
	if r == nil || r.convs[id] == nil {
		return ErrNoCode
	}
	c := r.convs[id]
	if len(c.replies) >= maxComputerMsgs {
		return ErrCodeMsg
	}
	c.replies = append(c.replies, msg)
	r.notify()
	return nil
}

// Inbox waits for the browsers' messages after the first `after`.
func (cs *Codes) Inbox(ctx context.Context, offerID string, after int, wait time.Duration) ([]CodeMsg, error) {
	return waitFor(ctx, cs, after, wait, func() (*room, []CodeMsg) {
		if r := cs.byOffer[offerID]; r != nil {
			return r, r.inbox
		}
		return nil, nil
	})
}

// Replies waits for the computer's messages to this browser after the first `after`.
func (cs *Codes) Replies(ctx context.Context, id, userID string, after int, wait time.Duration) (
	[]json.RawMessage, error) {
	return waitFor(ctx, cs, after, wait, func() (*room, []json.RawMessage) {
		if r := cs.byConv[id]; r != nil && r.convs[id].userID == userID {
			return r, r.convs[id].replies
		}
		return nil, nil
	})
}

// waitFor returns what `find` has beyond `after`, waiting up to `wait`; ErrNoCode once the room is gone.
func waitFor[T any](ctx context.Context, cs *Codes, after int, wait time.Duration, find func() (*room, []T)) (
	[]T, error) {
	after = max(after, 0)
	deadline := time.NewTimer(wait)
	defer deadline.Stop()
	for {
		cs.mu.Lock()
		cs.sweep()
		r, all := find()
		if r == nil {
			cs.mu.Unlock()
			return nil, ErrNoCode
		}
		if after < len(all) {
			out := append([]T(nil), all[after:]...)
			cs.mu.Unlock()
			return out, nil
		}
		wake := r.wake
		cs.mu.Unlock()
		select {
		case <-wake:
		case <-deadline.C:
			return []T{}, nil
		case <-ctx.Done():
			return []T{}, ctx.Err()
		}
	}
}

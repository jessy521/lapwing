package httpapi

// Pairing by a short code typed in the browser: the relay between the two (see pairing/codes.go).

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jessy/deskpilot/backend/internal/auth"
	"github.com/jessy/deskpilot/backend/internal/pairing"
)

// CodeWait is how long either side's poll waits for a message.
var CodeWait = 25 * time.Second

func writeCodeErr(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, pairing.ErrNoCode):
		writeErr(w, http.StatusNotFound, err.Error())
	case errors.Is(err, pairing.ErrCodeSpent):
		writeErr(w, http.StatusGone, err.Error())
	case errors.Is(err, pairing.ErrNotOwner):
		writeErr(w, http.StatusForbidden, "That computer is on another account. Sign in with that account to pair it.")
	default:
		writeErr(w, http.StatusBadRequest, err.Error())
	}
}

type codeBody struct {
	Room string          `json:"room"`
	Msg  json.RawMessage `json:"msg"`
}

// POST /api/pairing/codes (signed-in browser): start talking to the computer showing this code.
func (api *API) startCode(w http.ResponseWriter, r *http.Request) {
	uid, _ := auth.UserID(r.Context())
	// every start is a possible guess, so all of them count, not just the ones for a room that isn't there
	if api.codeTries.Blocked("user:"+uid) || api.codeTries.Blocked("ip:"+clientIP(r)) {
		writeErr(w, http.StatusTooManyRequests, "Too many tries. Wait a few minutes, or use the pairing link instead.")
		return
	}
	api.codeTries.Fail("user:" + uid)
	api.codeTries.Fail("ip:" + clientIP(r))
	var req codeBody
	if !decode(w, r, &req) {
		return
	}
	u, err := api.store.UserByID(r.Context(), uid)
	if err != nil {
		writeErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	id, err := api.codes.Start(req.Room, uid, u.Email, req.Msg)
	if err != nil {
		writeCodeErr(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"id": id})
}

// POST /api/pairing/codes/{conv} (the same browser): its next message.
func (api *API) sayCode(w http.ResponseWriter, r *http.Request) {
	uid, _ := auth.UserID(r.Context())
	var req codeBody
	if !decode(w, r, &req) {
		return
	}
	if err := api.codes.Say(r.PathValue("conv"), uid, req.Msg); err != nil {
		writeCodeErr(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// GET /api/pairing/codes/{conv}?after=n (the same browser): the computer's messages after the first n.
func (api *API) waitCode(w http.ResponseWriter, r *http.Request) {
	uid, _ := auth.UserID(r.Context())
	after, _ := strconv.Atoi(r.URL.Query().Get("after"))
	msgs, err := api.codes.Replies(r.Context(), r.PathValue("conv"), uid, after, CodeWait)
	if err != nil {
		writeCodeErr(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"msgs": msgs})
}

// ownOffer checks that the computer calling is the one that made this offer.
func (api *API) ownOffer(w http.ResponseWriter, r *http.Request) bool {
	if !api.pairing.Owns(r.Context(), r.PathValue("id"), auth.BearerToken(r)) {
		writeErr(w, http.StatusNotFound, pairing.ErrInvalid.Error())
		return false
	}
	return true
}

// GET /api/pairing/offer/{id}/code?after=n (the computer): the browsers' messages after the first n.
func (api *API) codeInbox(w http.ResponseWriter, r *http.Request) {
	if !api.ownOffer(w, r) {
		return
	}
	after, _ := strconv.Atoi(r.URL.Query().Get("after"))
	msgs, err := api.codes.Inbox(r.Context(), r.PathValue("id"), after, CodeWait)
	if err != nil {
		writeCodeErr(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"msgs": msgs})
}

// POST /api/pairing/offer/{id}/code/{conv} (the computer): a message to one browser.
func (api *API) replyCode(w http.ResponseWriter, r *http.Request) {
	if !api.ownOffer(w, r) {
		return
	}
	var req codeBody
	if !decode(w, r, &req) {
		return
	}
	if err := api.codes.Reply(r.PathValue("id"), r.PathValue("conv"), req.Msg); err != nil {
		writeCodeErr(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

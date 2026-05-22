package transfer

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
)

// Event is sent over SSE to clients tracking a transfer.
type Event struct {
	ID      string `json:"id"`
	Percent int    `json:"percent"`
	Kind    string `json:"kind"`             // upload | download
	Status  string `json:"status,omitempty"` // done | error
	Error   string `json:"error,omitempty"`
}

// Hub broadcasts transfer progress to SSE subscribers.
type Hub struct {
	mu   sync.RWMutex
	subs map[string]map[chan Event]struct{}
}

func NewHub() *Hub {
	return &Hub{subs: make(map[string]map[chan Event]struct{})}
}

func (h *Hub) Subscribe(transferID string) (<-chan Event, func()) {
	ch := make(chan Event, 32)
	h.mu.Lock()
	if h.subs[transferID] == nil {
		h.subs[transferID] = make(map[chan Event]struct{})
	}
	h.subs[transferID][ch] = struct{}{}
	h.mu.Unlock()
	unsub := func() {
		h.mu.Lock()
		delete(h.subs[transferID], ch)
		if len(h.subs[transferID]) == 0 {
			delete(h.subs, transferID)
		}
		h.mu.Unlock()
		close(ch)
	}
	return ch, unsub
}

func (h *Hub) Publish(transferID string, ev Event) {
	ev.ID = transferID
	h.mu.RLock()
	defer h.mu.RUnlock()
	for ch := range h.subs[transferID] {
		select {
		case ch <- ev:
		default:
		}
	}
}

// Tracker emits upload/download progress for one transfer id.
type Tracker struct {
	Hub  *Hub
	ID   string
	Kind string

	mu          sync.Mutex
	lastPercent int
}

func (t *Tracker) Emit(percent int) {
	if percent < 0 {
		percent = 0
	}
	if percent > 100 {
		percent = 100
	}
	t.mu.Lock()
	if percent == t.lastPercent && percent != 0 && percent != 100 {
		t.mu.Unlock()
		return
	}
	t.lastPercent = percent
	t.mu.Unlock()

	t.Hub.Publish(t.ID, Event{
		ID:      t.ID,
		Percent: percent,
		Kind:    t.Kind,
	})
}

func (t *Tracker) Done() {
	t.Hub.Publish(t.ID, Event{
		ID:      t.ID,
		Percent: 100,
		Kind:    t.Kind,
		Status:  "done",
	})
}

func (t *Tracker) Fail(err error) {
	msg := "transfer failed"
	if err != nil {
		msg = err.Error()
	}
	t.Hub.Publish(t.ID, Event{
		ID:     t.ID,
		Kind:   t.Kind,
		Status: "error",
		Error:  msg,
	})
}

// ServeSSE streams progress events for ?transfer_id=.
func (h *Hub) ServeSSE(w http.ResponseWriter, r *http.Request) {
	transferID := r.URL.Query().Get("transfer_id")
	if transferID == "" {
		http.Error(w, "transfer_id required", http.StatusBadRequest)
		return
	}

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	ch, unsub := h.Subscribe(transferID)
	defer unsub()

	_, _ = fmt.Fprintf(w, "event: ready\ndata: {}\n\n")
	flusher.Flush()

	heartbeat := time.NewTicker(15 * time.Second)
	defer heartbeat.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case <-heartbeat.C:
			_, _ = fmt.Fprintf(w, ": heartbeat\n\n")
			flusher.Flush()
		case ev, ok := <-ch:
			if !ok {
				return
			}
			data, _ := json.Marshal(ev)
			_, _ = fmt.Fprintf(w, "event: progress\ndata: %s\n\n", data)
			flusher.Flush()
			if ev.Status == "done" || ev.Status == "error" {
				return
			}
		}
	}
}

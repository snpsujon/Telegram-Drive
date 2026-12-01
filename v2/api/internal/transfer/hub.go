package transfer

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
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
	rdb  *redis.Client
}

func NewHub() *Hub {
	return &Hub{subs: make(map[string]map[chan Event]struct{})}
}

// NewHubWithRedis attaches Redis pub/sub relay when redisURL is set (multi-instance SSE).
func NewHubWithRedis(redisURL string) *Hub {
	h := NewHub()
	if redisURL == "" {
		return h
	}
	opt, err := redis.ParseURL(redisURL)
	if err != nil {
		log.Printf("transfer: redis parse: %v", err)
		return h
	}
	rdb := redis.NewClient(opt)
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := rdb.Ping(ctx).Err(); err != nil {
		log.Printf("transfer: redis unavailable (%v) — using in-memory SSE only (start Redis or unset REDIS_URL)", err)
		_ = rdb.Close()
		return h
	}
	h.rdb = rdb
	go h.redisSubscribeLoop()
	log.Println("transfer: redis relay enabled")
	return h
}

func (h *Hub) redisSubscribeLoop() {
	ctx := context.Background()
	sub := h.rdb.PSubscribe(ctx, "td:transfer:*")
	for msg := range sub.Channel() {
		var ev Event
		if json.Unmarshal([]byte(msg.Payload), &ev) == nil && ev.ID != "" {
			h.publishLocal(ev.ID, ev)
		}
	}
}

func (h *Hub) publishLocal(transferID string, ev Event) {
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
	h.publishLocal(transferID, ev)
	if h.rdb != nil {
		b, _ := json.Marshal(ev)
		_ = h.rdb.Publish(context.Background(), "td:transfer:"+transferID, b).Err()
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

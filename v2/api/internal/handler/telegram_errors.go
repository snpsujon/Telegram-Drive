package handler

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"telegram-drive/v2/api/internal/telegram"
)

// writeTelegramError maps Telegram RPC errors to HTTP responses.
// FLOOD_WAIT returns 429 with FLOOD_WAIT_<seconds> and Retry-After header.
func writeTelegramError(w http.ResponseWriter, err error) {
	if err == nil {
		return
	}
	if sec, ok := telegram.FloodWaitSeconds(err); ok {
		w.Header().Set("Retry-After", strconv.Itoa(sec))
		writeError(w, http.StatusTooManyRequests, fmt.Sprintf("FLOOD_WAIT_%d", sec))
		return
	}
	msg := err.Error()
	lower := strings.ToLower(msg)
	if strings.Contains(lower, "flood") || strings.Contains(lower, "rate limit") {
		writeError(w, http.StatusTooManyRequests, msg)
		return
	}
	writeError(w, http.StatusBadGateway, msg)
}

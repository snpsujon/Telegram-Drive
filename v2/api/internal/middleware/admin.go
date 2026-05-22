package middleware

import (
	"net/http"
	"os"
	"strings"
)

// RequireAdminKey protects /admin routes with X-Admin-Key (set ADMIN_API_KEY in v2/.env).
func RequireAdminKey(next http.Handler) http.Handler {
	key := strings.TrimSpace(os.Getenv("ADMIN_API_KEY"))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if key == "" {
			w.Header().Set("Content-Type", "application/json")
			http.Error(w, `{"error":"admin API disabled (set ADMIN_API_KEY)"}`, http.StatusForbidden)
			return
		}
		if strings.TrimSpace(r.Header.Get("X-Admin-Key")) != key {
			w.Header().Set("Content-Type", "application/json")
			http.Error(w, `{"error":"invalid admin key"}`, http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}

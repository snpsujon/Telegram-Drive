package middleware

import (
	"context"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/store"

	"github.com/google/uuid"
)

type contextKey string

const UserIDKey contextKey = "userID"
const UserEmailKey contextKey = "userEmail"
const impersonationKey contextKey = "impersonation"

type UserChecker interface {
	GetByID(ctx context.Context, id uuid.UUID) (*store.User, error)
}

// RequireAuthWithUser checks JWT and rejects suspended users (not impersonation sessions).
func RequireAuthWithUser(tokens *auth.TokenService, users UserChecker) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := r.Header.Get("Authorization")
			if header == "" || !strings.HasPrefix(header, "Bearer ") {
				http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
				return
			}
			tokenStr := strings.TrimSpace(strings.TrimPrefix(header, "Bearer "))
			claims, err := tokens.ParseAccess(tokenStr)
			if err != nil {
				w.Header().Set("Content-Type", "application/json")
				http.Error(w, `{"error":"invalid or expired token"}`, http.StatusUnauthorized)
				return
			}
			if !claims.Impersonation && users != nil {
				user, err := users.GetByID(r.Context(), claims.UserID)
				if err == nil && user.SuspendedAt != nil {
					w.Header().Set("Content-Type", "application/json")
					http.Error(w, `{"error":"account suspended"}`, http.StatusForbidden)
					return
				}
			}
			ctx := context.WithValue(r.Context(), UserIDKey, claims.UserID)
			ctx = context.WithValue(ctx, UserEmailKey, claims.Email)
			ctx = context.WithValue(ctx, impersonationKey, claims.Impersonation)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func IsImpersonation(ctx context.Context) bool {
	v, _ := ctx.Value(impersonationKey).(bool)
	return v
}

func RequireAuth(tokens *auth.TokenService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := r.Header.Get("Authorization")
			if header == "" || !strings.HasPrefix(header, "Bearer ") {
				http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
				return
			}
			tokenStr := strings.TrimSpace(strings.TrimPrefix(header, "Bearer "))
			claims, err := tokens.ParseAccess(tokenStr)
			if err != nil {
				w.Header().Set("Content-Type", "application/json")
				http.Error(w, `{"error":"invalid or expired token"}`, http.StatusUnauthorized)
				return
			}
			ctx := context.WithValue(r.Context(), UserIDKey, claims.UserID)
			ctx = context.WithValue(ctx, impersonationKey, claims.Impersonation)
			ctx = context.WithValue(ctx, UserEmailKey, claims.Email)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func UserIDFromContext(ctx context.Context) (uuid.UUID, bool) {
	id, ok := ctx.Value(UserIDKey).(uuid.UUID)
	return id, ok
}

func UserEmailFromContext(ctx context.Context) (string, bool) {
	email, ok := ctx.Value(UserEmailKey).(string)
	return email, ok
}

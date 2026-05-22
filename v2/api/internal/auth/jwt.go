package auth

import (
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

var ErrInvalidToken = errors.New("invalid token")

type TokenService struct {
	secret []byte
}

type AccessClaims struct {
	UserID        uuid.UUID `json:"uid"`
	Email         string    `json:"email"`
	Impersonation bool      `json:"imp,omitempty"`
	jwt.RegisteredClaims
}

func NewTokenService(secret string) *TokenService {
	return &TokenService{secret: []byte(secret)}
}

func (t *TokenService) IssueAccess(userID uuid.UUID, email string, ttl time.Duration) (string, time.Time, error) {
	return t.issueAccess(userID, email, ttl, false)
}

func (t *TokenService) IssueImpersonationAccess(userID uuid.UUID, email string, ttl time.Duration) (string, time.Time, error) {
	return t.issueAccess(userID, email, ttl, true)
}

func (t *TokenService) issueAccess(userID uuid.UUID, email string, ttl time.Duration, impersonation bool) (string, time.Time, error) {
	exp := time.Now().Add(ttl)
	claims := AccessClaims{
		UserID:        userID,
		Email:         email,
		Impersonation: impersonation,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(exp),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Subject:   userID.String(),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(t.secret)
	if err != nil {
		return "", time.Time{}, err
	}
	return signed, exp, nil
}

func (t *TokenService) ParseAccess(tokenStr string) (*AccessClaims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &AccessClaims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, ErrInvalidToken
		}
		return t.secret, nil
	})
	if err != nil {
		return nil, ErrInvalidToken
	}
	claims, ok := token.Claims.(*AccessClaims)
	if !ok || !token.Valid {
		return nil, ErrInvalidToken
	}
	return claims, nil
}

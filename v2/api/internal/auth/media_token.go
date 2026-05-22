package auth

import (
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// MediaTokenClaims authorizes stream/thumbnail/preview URLs without repeating Bearer in <video src>.
type MediaTokenClaims struct {
	UserID    string `json:"uid"`
	AccountID string `json:"aid"`
	MessageID int64  `json:"mid"`
	FolderID  string `json:"fid"` // empty = Saved Messages
	jwt.RegisteredClaims
}

func (t *TokenService) IssueMediaToken(
	userID, accountID uuid.UUID,
	messageID int64,
	folderID *int64,
	ttl time.Duration,
) (string, time.Time, error) {
	exp := time.Now().Add(ttl)
	fid := ""
	if folderID != nil {
		fid = strconv.FormatInt(*folderID, 10)
	}
	claims := MediaTokenClaims{
		UserID:    userID.String(),
		AccountID: accountID.String(),
		MessageID: messageID,
		FolderID:  fid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(exp),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(t.secret)
	if err != nil {
		return "", time.Time{}, err
	}
	return signed, exp, nil
}

func (t *TokenService) ParseMediaToken(tokenStr string) (*MediaTokenClaims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &MediaTokenClaims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, ErrInvalidToken
		}
		return t.secret, nil
	})
	if err != nil {
		return nil, ErrInvalidToken
	}
	claims, ok := token.Claims.(*MediaTokenClaims)
	if !ok || !token.Valid {
		return nil, ErrInvalidToken
	}
	return claims, nil
}

// FolderIDFromClaims parses folder id from media token (empty => Saved Messages).
func FolderIDFromClaims(fid string) (*int64, error) {
	fid = strings.TrimSpace(fid)
	if fid == "" {
		return nil, nil
	}
	id, err := strconv.ParseInt(fid, 10, 64)
	if err != nil {
		return nil, errors.New("invalid folder_id in token")
	}
	return &id, nil
}

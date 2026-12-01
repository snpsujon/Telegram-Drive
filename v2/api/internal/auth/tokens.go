package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
)

func NewRefreshToken() (plain string, hash string, err error) {
	b := make([]byte, 32)
	if _, err = rand.Read(b); err != nil {
		return "", "", err
	}
	plain = hex.EncodeToString(b)
	hash = HashRefreshToken(plain)
	return plain, hash, nil
}

func HashRefreshToken(plain string) string {
	sum := sha256.Sum256([]byte(plain))
	return hex.EncodeToString(sum[:])
}

func NewOpaqueToken() (plain string, hash string, err error) {
	return NewRefreshToken()
}

func HashOpaqueToken(plain string) string {
	return HashRefreshToken(plain)
}

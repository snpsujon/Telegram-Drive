package handler

import "telegram-drive/v2/api/internal/crypto"

func encryptBytes(key, plain []byte) ([]byte, error) {
	return crypto.Encrypt(key, plain)
}

func decryptBytes(key, blob []byte) ([]byte, error) {
	return crypto.Decrypt(key, blob)
}

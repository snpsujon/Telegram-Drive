package telegram

import (
	"bytes"
	"context"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime"
	"path/filepath"
	"strings"

	"github.com/gotd/td/telegram/message"
	"github.com/gotd/td/telegram/message/styling"
	"github.com/gotd/td/telegram/uploader"
	"github.com/gotd/td/tg"
)

const maxBufferedUpload = 20 << 20 // buffer small/medium files for image metadata

type uploadPayload struct {
	input    tg.InputFileClass
	filename string
	mimeType string
	buf      []byte
}

func prepareUploadPayload(
	ctx context.Context,
	ul *uploader.Uploader,
	filename string,
	size int64,
	body io.Reader,
) (uploadPayload, error) {
	mimeType := mime.TypeByExtension(filepath.Ext(filename))
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}

	if size > 0 && size <= maxBufferedUpload {
		buf := make([]byte, size)
		if _, err := io.ReadFull(body, buf); err != nil {
			return uploadPayload{}, err
		}
		input, err := ul.FromBytes(ctx, filename, buf)
		if err != nil {
			return uploadPayload{}, err
		}
		return uploadPayload{input: input, filename: filename, mimeType: mimeType, buf: buf}, nil
	}

	var input tg.InputFileClass
	var err error
	if size > 0 {
		input, err = ul.Upload(ctx, uploader.NewUpload(filename, body, size))
	} else {
		input, err = ul.FromReader(ctx, filename, body)
	}
	if err != nil {
		return uploadPayload{}, err
	}
	return uploadPayload{input: input, filename: filename, mimeType: mimeType}, nil
}

func buildUploadMedia(p uploadPayload) message.MediaOption {
	// Caption becomes message text — used as display name when Telegram omits filename attrs.
	caption := styling.Plain(p.filename)

	doc := message.File(p.input, caption).
		Filename(p.filename).
		MIME(p.mimeType)

	if p.buf != nil {
		if w, h, ok := decodeImageSize(p.buf); ok {
			doc = doc.Attributes(&tg.DocumentAttributeImageSize{W: w, H: h})
		}
	}

	ext := strings.ToLower(filepath.Ext(p.filename))
	switch ext {
	case ".gif":
		// GIFs need animated flag so Telegram treats them correctly.
		doc = doc.Attributes(&tg.DocumentAttributeAnimated{})
	case ".mp4", ".webm", ".mov", ".mkv", ".avi":
		doc = doc.Attributes(&tg.DocumentAttributeVideo{
			W: 0, H: 0, Duration: 0,
		})
	case ".mp3", ".wav", ".ogg", ".flac", ".m4a":
		doc = doc.Attributes(&tg.DocumentAttributeAudio{
			Duration: 0, Title: p.filename,
		})
	}

	return doc
}

func decodeImageSize(buf []byte) (w, h int, ok bool) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(buf))
	if err != nil {
		return 0, 0, false
	}
	return cfg.Width, cfg.Height, true
}

func isImageExtension(ext string) bool {
	switch strings.ToLower(ext) {
	case ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".heic":
		return true
	default:
		return false
	}
}

func displayNameFromMessage(msg string, fallback string) string {
	msg = strings.TrimSpace(msg)
	if msg == "" {
		return fallback
	}
	// Ignore multi-line captions; use first line as filename hint.
	if i := strings.IndexByte(msg, '\n'); i >= 0 {
		msg = strings.TrimSpace(msg[:i])
	}
	if msg == "" || msg == "file" {
		return fallback
	}
	return msg
}

func iconTypeForName(name string) string {
	ext := strings.ToLower(filepath.Ext(name))
	if isImageExtension(ext) {
		return "image"
	}
	switch ext {
	case ".mp4", ".webm", ".mov", ".mkv", ".avi":
		return "video"
	case ".mp3", ".wav", ".ogg", ".flac", ".m4a":
		return "audio"
	case ".pdf":
		return "pdf"
	default:
		return "file"
	}
}

func isGenericDocumentName(name string) bool {
	if name == "" || name == "file" {
		return true
	}
	if strings.HasPrefix(name, "doc") && strings.Contains(name, "_") {
		return true
	}
	if strings.HasPrefix(name, "file_") {
		return true
	}
	return false
}

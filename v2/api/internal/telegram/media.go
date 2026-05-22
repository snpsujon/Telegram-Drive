package telegram

import (
	"context"
	"fmt"
	"io"
	"strings"

	"github.com/google/uuid"
	"github.com/gotd/td/telegram/downloader"
	"github.com/gotd/td/telegram/query/messages"
	"github.com/gotd/td/tg"
)

const (
	maxThumbnailBytes = 256 << 10 // 256 KiB
	maxPreviewBytes   = 5 << 20   // 5 MiB
)

// MediaMeta describes a downloadable attachment.
type MediaMeta struct {
	Filename    string
	ContentType string
	Size        int64
}

type byteLimitWriter struct {
	w     io.Writer
	limit int64
	n     int64
}

func (b *byteLimitWriter) Write(p []byte) (int, error) {
	if b.n >= b.limit {
		return 0, io.EOF
	}
	room := b.limit - b.n
	if int64(len(p)) > room {
		p = p[:room]
	}
	n, err := b.w.Write(p)
	b.n += int64(n)
	if b.n >= b.limit {
		return n, io.EOF
	}
	return n, err
}

type skipLimitWriter struct {
	w       io.Writer
	skip    int64
	remain  int64
	skipped int64
}

func (s *skipLimitWriter) Write(p []byte) (int, error) {
	if s.skipped < s.skip {
		n := int64(len(p))
		if n > s.skip-s.skipped {
			n = s.skip - s.skipped
		}
		s.skipped += n
		p = p[n:]
	}
	if len(p) == 0 {
		return 0, nil
	}
	if s.remain <= 0 {
		return 0, io.EOF
	}
	if int64(len(p)) > s.remain {
		p = p[:s.remain]
	}
	n, err := s.w.Write(p)
	s.remain -= int64(n)
	return n, err
}

func resolveMediaOnAPI(
	ctx context.Context,
	api *tg.Client,
	folderID *int64,
	messageID int64,
) (MediaMeta, tg.InputFileLocationClass, error) {
	var meta MediaMeta
	var loc tg.InputFileLocationClass

	peer, err := resolveInputPeer(ctx, api, folderID)
	if err != nil {
		return meta, loc, err
	}
	msg, err := fetchMessageByID(ctx, api, peer, folderID, int(messageID))
	if err != nil {
		return meta, loc, err
	}
	elem := messages.Elem{Msg: msg, Peer: peer}
	file, ok := elem.File()
	if !ok {
		return meta, loc, fmt.Errorf("message has no media")
	}
	meta = MediaMeta{
		Filename:    file.Name,
		ContentType: file.MIMEType,
		Size:        0,
	}
	if meta.ContentType == "" {
		meta.ContentType = "application/octet-stream"
	}
	loc = file.Location
	if doc, ok := msg.Media.(*tg.MessageMediaDocument); ok {
		if d, ok := doc.Document.(*tg.Document); ok {
			meta.Size = d.Size
			meta.ContentType = d.MimeType
			if meta.ContentType == "" {
				meta.ContentType = mimeFromName(file.Name)
			}
		}
	}
	return meta, loc, nil
}

func (s *DriveService) resolveMedia(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	messageID int64,
) (MediaMeta, tg.InputFileLocationClass, error) {
	var meta MediaMeta
	var loc tg.InputFileLocationClass

	err := RunLinkedLong(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		var err error
		meta, loc, err = resolveMediaOnAPI(ctx, api, folderID, messageID)
		return err
	})
	return meta, loc, err
}

func mimeFromName(name string) string {
	ext := strings.ToLower(name)
	switch {
	case strings.HasSuffix(ext, ".mp4"):
		return "video/mp4"
	case strings.HasSuffix(ext, ".webm"):
		return "video/webm"
	case strings.HasSuffix(ext, ".mp3"):
		return "audio/mpeg"
	case strings.HasSuffix(ext, ".pdf"):
		return "application/pdf"
	case strings.HasSuffix(ext, ".jpg"), strings.HasSuffix(ext, ".jpeg"):
		return "image/jpeg"
	case strings.HasSuffix(ext, ".png"):
		return "image/png"
	default:
		return "application/octet-stream"
	}
}

// GetMediaMeta resolves attachment metadata without downloading.
func (s *DriveService) GetMediaMeta(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	messageID int64,
) (MediaMeta, error) {
	meta, _, err := s.resolveMedia(ctx, userID, accountID, folderID, messageID)
	return meta, err
}

// StreamMedia writes attachment bytes to w. end is inclusive; use end < 0 for rest of file.
func (s *DriveService) StreamMedia(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	messageID int64,
	start, end int64,
	w io.Writer,
) error {
	_, loc, err := s.resolveMedia(ctx, userID, accountID, folderID, messageID)
	if err != nil {
		return err
	}

	var writer io.Writer = w
	if start > 0 || end >= 0 {
		length := int64(1 << 62)
		if end >= 0 {
			length = end - start + 1
		}
		writer = &skipLimitWriter{w: w, skip: start, remain: length}
	}

	return RunLinkedLong(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		dl := downloader.NewDownloader()
		_, err := dl.Download(api, loc).Stream(ctx, writer)
		return err
	})
}

// FetchThumbnailBytes downloads a small image preview (images only).
func (s *DriveService) FetchThumbnailBytes(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	messageID int64,
) ([]byte, string, error) {
	var out []byte
	var contentType string

	err := RunLinkedLong(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		meta, loc, err := resolveMediaOnAPI(ctx, api, folderID, messageID)
		if err != nil {
			return err
		}
		if !strings.HasPrefix(meta.ContentType, "image/") && !isImageName(meta.Filename) {
			return fmt.Errorf("not an image")
		}

		buf := &limitedBuffer{limit: maxThumbnailBytes}
		dl := downloader.NewDownloader()
		if _, err := dl.Download(api, loc).Stream(ctx, buf); err != nil && err != io.EOF {
			return err
		}
		out = buf.Bytes()
		contentType = meta.ContentType
		if contentType == "" {
			contentType = "image/jpeg"
		}
		return nil
	})
	if err != nil {
		return nil, "", err
	}
	if len(out) == 0 {
		return nil, "", fmt.Errorf("empty thumbnail")
	}
	return out, contentType, nil
}

func isImageName(name string) bool {
	n := strings.ToLower(name)
	for _, ext := range []string{".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"} {
		if strings.HasSuffix(n, ext) {
			return true
		}
	}
	return false
}

func fetchLimited(
	ctx context.Context,
	s *DriveService,
	accountID, userID uuid.UUID,
	loc tg.InputFileLocationClass,
	contentType string,
	limit int64,
) ([]byte, string, error) {
	var out []byte
	err := RunLinkedLong(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		buf := &limitedBuffer{limit: limit}
		dl := downloader.NewDownloader()
		_, err := dl.Download(api, loc).Stream(ctx, buf)
		if err != nil && err != io.EOF {
			return err
		}
		out = buf.Bytes()
		return nil
	})
	if err != nil {
		return nil, "", err
	}
	if len(out) == 0 {
		return nil, "", fmt.Errorf("empty thumbnail")
	}
	if contentType == "" {
		contentType = "image/jpeg"
	}
	return out, contentType, nil
}

type limitedBuffer struct {
	limit int64
	b     []byte
}

func (l *limitedBuffer) Write(p []byte) (int, error) {
	room := l.limit - int64(len(l.b))
	if room <= 0 {
		return 0, io.EOF
	}
	if int64(len(p)) > room {
		p = p[:room]
	}
	l.b = append(l.b, p...)
	if int64(len(l.b)) >= l.limit {
		return len(p), io.EOF
	}
	return len(p), nil
}

func (l *limitedBuffer) Bytes() []byte { return l.b }

// FetchPreviewBytes downloads up to maxPreviewBytes for image preview modal.
func (s *DriveService) FetchPreviewBytes(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	messageID int64,
) ([]byte, string, error) {
	meta, loc, err := s.resolveMedia(ctx, userID, accountID, folderID, messageID)
	if err != nil {
		return nil, "", err
	}
	return fetchLimited(ctx, s, accountID, userID, loc, meta.ContentType, maxPreviewBytes)
}

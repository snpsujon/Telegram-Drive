package telegram

import (
	"context"
	"fmt"
	"io"
	"telegram-drive/v2/api/internal/transfer"

	"github.com/google/uuid"
	"github.com/gotd/td/telegram/downloader"
	"github.com/gotd/td/telegram/message"
	"github.com/gotd/td/telegram/query/messages"
	"github.com/gotd/td/telegram/uploader"
	"github.com/gotd/td/tg"
)

type progressCallback struct {
	tracker *transfer.Tracker
}

func (p progressCallback) Chunk(ctx context.Context, state uploader.ProgressState) error {
	if state.Total > 0 {
		pct := int(state.Uploaded * 100 / state.Total)
		p.tracker.Emit(pct)
	}
	return nil
}

type countingWriter struct {
	w       io.Writer
	total   int64
	written int64
	tracker *transfer.Tracker
	lastPct int
}

func (cw *countingWriter) Write(p []byte) (int, error) {
	n, err := cw.w.Write(p)
	cw.written += int64(n)
	if cw.total > 0 {
		pct := int(cw.written * 100 / cw.total)
		if pct != cw.lastPct {
			cw.lastPct = pct
			cw.tracker.Emit(pct)
		}
	}
	return n, err
}

// UploadFile uploads a file to the given folder and reports progress via hub.
func (s *DriveService) UploadFile(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	transferID, filename string,
	size int64,
	body io.Reader,
) error {
	tracker := &transfer.Tracker{Hub: s.transfers, ID: transferID, Kind: "upload"}
	tracker.Emit(0)

	err := RunLinkedLong(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		peer, err := resolveInputPeer(ctx, api, folderID)
		if err != nil {
			return err
		}

		ul := uploader.NewUploader(api).WithProgress(progressCallback{tracker: tracker})
		sender := message.NewSender(api).WithUploader(ul)

		payload, err := prepareUploadPayload(ctx, ul, filename, size, body)
		if err != nil {
			return err
		}

		_, err = sender.To(peer).Media(ctx, buildUploadMedia(payload))
		return err
	})

	if err != nil {
		tracker.Fail(err)
		return err
	}
	tracker.Done()
	return nil
}

// DownloadMeta describes a file before streaming.
type DownloadMeta struct {
	Filename    string
	ContentType string
	Size        int64
}

// DownloadFile streams a Telegram file attachment to w. onReady is called before bytes are written.
func (s *DriveService) DownloadFile(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	messageID int64,
	transferID string,
	onReady func(DownloadMeta),
	w io.Writer,
) error {
	tracker := &transfer.Tracker{Hub: s.transfers, ID: transferID, Kind: "download"}
	tracker.Emit(0)

	err := RunLinkedLong(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		peer, err := resolveInputPeer(ctx, api, folderID)
		if err != nil {
			return err
		}

		msg, err := fetchMessageByID(ctx, api, peer, folderID, int(messageID))
		if err != nil {
			return err
		}

		elem := messages.Elem{Msg: msg, Peer: peer}
		file, ok := elem.File()
		if !ok {
			return fmt.Errorf("message has no downloadable file")
		}

		var total int64
		if doc, ok := msg.Media.(*tg.MessageMediaDocument); ok {
			if d, ok := doc.Document.(*tg.Document); ok {
				total = d.Size
			}
		}
		dlMeta := DownloadMeta{
			Filename:    file.Name,
			ContentType: file.MIMEType,
			Size:        total,
		}
		if dlMeta.ContentType == "" {
			dlMeta.ContentType = "application/octet-stream"
		}
		if onReady != nil {
			onReady(dlMeta)
		}

		cw := &countingWriter{w: w, total: total, tracker: tracker}
		dl := downloader.NewDownloader()
		_, err = dl.Download(api, file.Location).Stream(ctx, cw)
		return err
	})

	if err != nil {
		tracker.Fail(err)
		return err
	}
	tracker.Done()
	return nil
}

// DeleteFile removes a message from Saved Messages or a [TD] channel folder.
func (s *DriveService) DeleteFile(
	ctx context.Context,
	userID, accountID uuid.UUID,
	folderID *int64,
	messageID int64,
) error {
	return RunLinkedLong(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		msgID := int(messageID)
		if folderID == nil {
			return Invoke(ctx, func() error {
				_, err := api.MessagesDeleteMessages(ctx, &tg.MessagesDeleteMessagesRequest{
					ID: []int{msgID},
				})
				return err
			})
		}

		peer, err := resolveInputPeer(ctx, api, folderID)
		if err != nil {
			return err
		}
		ch, ok := peer.(*tg.InputPeerChannel)
		if !ok {
			return fmt.Errorf("invalid folder peer")
		}

		return Invoke(ctx, func() error {
			_, err := api.ChannelsDeleteMessages(ctx, &tg.ChannelsDeleteMessagesRequest{
				Channel: &tg.InputChannel{ChannelID: ch.ChannelID, AccessHash: ch.AccessHash},
				ID:      []int{msgID},
			})
			return err
		})
	})
}

func fetchMessageByID(
	ctx context.Context,
	api *tg.Client,
	peer tg.InputPeerClass,
	folderID *int64,
	messageID int,
) (*tg.Message, error) {
	input := []tg.InputMessageClass{&tg.InputMessageID{ID: messageID}}

	if folderID != nil {
		ch, ok := peer.(*tg.InputPeerChannel)
		if !ok {
			return nil, fmt.Errorf("invalid channel peer")
		}
		res, err := InvokeResult(ctx, func() (tg.MessagesMessagesClass, error) {
			return api.ChannelsGetMessages(ctx, &tg.ChannelsGetMessagesRequest{
				Channel: &tg.InputChannel{ChannelID: ch.ChannelID, AccessHash: ch.AccessHash},
				ID:      input,
			})
		})
		if err != nil {
			return nil, err
		}
		return firstMessageFromBatch(res)
	}

	res, err := InvokeResult(ctx, func() (tg.MessagesMessagesClass, error) {
		return api.MessagesGetMessages(ctx, input)
	})
	if err != nil {
		return nil, err
	}
	return firstMessageFromBatch(res)
}

func firstMessageFromBatch(res tg.MessagesMessagesClass) (*tg.Message, error) {
	var list []tg.MessageClass
	switch r := res.(type) {
	case *tg.MessagesMessages:
		list = r.Messages
	case *tg.MessagesChannelMessages:
		list = r.Messages
	case *tg.MessagesMessagesSlice:
		list = r.Messages
	default:
		return nil, fmt.Errorf("unexpected messages response")
	}
	for _, m := range list {
		if msg, ok := m.(*tg.Message); ok && msg != nil {
			return msg, nil
		}
	}
	return nil, fmt.Errorf("message not found")
}

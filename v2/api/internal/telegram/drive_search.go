package telegram

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/gotd/td/tg"
)

// SearchFiles runs Telegram global document search (v1 parity).
func (s *DriveService) SearchFiles(ctx context.Context, userID, accountID uuid.UUID, query string, limit int) ([]File, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, nil
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	var files []File
	err := RunLinked(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		res, err := InvokeResult(ctx, func() (tg.MessagesMessagesClass, error) {
			return api.MessagesSearchGlobal(ctx, &tg.MessagesSearchGlobalRequest{
				Q:          query,
				Filter:     &tg.InputMessagesFilterDocument{},
				MinDate:    0,
				MaxDate:    0,
				OffsetRate: 0,
				OffsetPeer: &tg.InputPeerEmpty{},
				OffsetID:   0,
				Limit:      limit,
			})
		})
		if err != nil {
			return err
		}

		var messages []tg.MessageClass
		switch m := res.(type) {
		case *tg.MessagesMessages:
			messages = m.Messages
		case *tg.MessagesChannelMessages:
			messages = m.Messages
		case *tg.MessagesMessagesSlice:
			messages = m.Messages
		default:
			return nil
		}

		for _, mc := range messages {
			msg, ok := mc.(*tg.Message)
			if !ok || msg.Media == nil {
				continue
			}
			var folderID *int64
			switch p := msg.PeerID.(type) {
			case *tg.PeerChannel:
				id := p.ChannelID
				folderID = &id
			case *tg.PeerUser:
				if p.UserID == 0 {
					folderID = nil
				}
			}
			f, ok := messageToFile(msg, folderID)
			if ok {
				files = append(files, f)
			}
		}
		return nil
	})
	return files, err
}

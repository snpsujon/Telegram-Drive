package telegram

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/gotd/td/tg"
)

const folderAboutMarker = "[telegram-drive-folder]"

// CreateFolder creates a Telegram broadcast channel used as a drive folder.
func (s *DriveService) CreateFolder(ctx context.Context, userID, accountID uuid.UUID, name string) (Folder, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return Folder{}, fmt.Errorf("folder name required")
	}

	var out Folder
	err := RunLinked(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		title := fmt.Sprintf("%s [TD]", name)
		about := "Telegram Drive Storage Folder\n" + folderAboutMarker

		updates, err := api.ChannelsCreateChannel(ctx, &tg.ChannelsCreateChannelRequest{
			Broadcast:  true,
			Megagroup:  false,
			Title:      title,
			About:      about,
			ForImport:  false,
			Forum:      false,
		})
		if err != nil {
			return err
		}

		ch, err := channelFromUpdates(updates)
		if err != nil {
			return err
		}

		_, err = api.MessagesSetHistoryTTL(ctx, &tg.MessagesSetHistoryTTLRequest{
			Peer: &tg.InputPeerChannel{
				ChannelID:  ch.ID,
				AccessHash: ch.AccessHash,
			},
			Period: 0,
		})
		if err != nil {
			return fmt.Errorf("set history ttl: %w", err)
		}

		id := ch.ID
		out = Folder{ID: &id, Name: name, ParentID: nil}
		return nil
	})
	return out, err
}

func channelFromUpdates(updates tg.UpdatesClass) (*tg.Channel, error) {
	switch u := updates.(type) {
	case *tg.Updates:
		for _, c := range u.Chats {
			if ch, ok := c.(*tg.Channel); ok {
				return ch, nil
			}
		}
	case *tg.UpdatesCombined:
		for _, c := range u.Chats {
			if ch, ok := c.(*tg.Channel); ok {
				return ch, nil
			}
		}
	}
	return nil, fmt.Errorf("no channel in create response")
}

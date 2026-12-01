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

		updates, err := InvokeResult(ctx, func() (tg.UpdatesClass, error) {
			return api.ChannelsCreateChannel(ctx, &tg.ChannelsCreateChannelRequest{
				Broadcast: true,
				Megagroup: false,
				Title:     title,
				About:     about,
				ForImport: false,
				Forum:     false,
			})
		})
		if err != nil {
			return err
		}

		ch, err := channelFromUpdates(updates)
		if err != nil {
			return err
		}

		// Disable auto-delete (period 0). CHAT_NOT_MODIFIED means TTL is already set — folder exists.
		err = Invoke(ctx, func() error {
			_, err := api.MessagesSetHistoryTTL(ctx, &tg.MessagesSetHistoryTTLRequest{
				Peer: &tg.InputPeerChannel{
					ChannelID:  ch.ID,
					AccessHash: ch.AccessHash,
				},
				Period: 0,
			})
			if err != nil && !isBenignRPC(err, "CHAT_NOT_MODIFIED") {
				return fmt.Errorf("set history ttl: %w", err)
			}
			return nil
		})
		if err != nil {
			return err
		}

		id := ch.ID
		out = Folder{ID: &id, Name: name, ParentID: nil}
		return nil
	})
	return out, err
}

// DeleteFolder removes a Telegram Drive channel folder (not Saved Messages).
func (s *DriveService) DeleteFolder(ctx context.Context, userID, accountID uuid.UUID, folderID int64) error {
	return RunLinked(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		peers, err := loadChannelPeers(ctx, api)
		if err != nil {
			return err
		}
		var match *channelPeer
		for i := range peers {
			if peers[i].channelID == folderID {
				match = &peers[i]
				break
			}
		}
		if match == nil {
			return fmt.Errorf("folder %d not found", folderID)
		}
		about, err := channelAbout(ctx, api, match.channelID, match.accessHash)
		if err != nil {
			return err
		}
		titleLower := strings.ToLower(match.title)
		if !strings.Contains(titleLower, "[td]") && !strings.Contains(about, folderAboutMarker) {
			return fmt.Errorf("not a Telegram Drive folder")
		}
		return Invoke(ctx, func() error {
			_, err := api.ChannelsDeleteChannel(ctx, &tg.InputChannel{
				ChannelID:  match.channelID,
				AccessHash: match.accessHash,
			})
			return err
		})
	})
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

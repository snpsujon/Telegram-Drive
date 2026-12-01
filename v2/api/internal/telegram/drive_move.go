package telegram

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/gotd/td/tg"
)

// MoveFiles forwards messages to target folder then deletes from source (v1 parity).
func (s *DriveService) MoveFiles(
	ctx context.Context,
	userID, accountID uuid.UUID,
	messageIDs []int,
	sourceFolderID, targetFolderID *int64,
) error {
	if len(messageIDs) == 0 {
		return nil
	}
	if ptrEqual(sourceFolderID, targetFolderID) {
		return nil
	}

	return RunLinked(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		var peers []channelPeer
		if sourceFolderID != nil || targetFolderID != nil {
			var err error
			peers, err = loadChannelPeers(ctx, api)
			if err != nil {
				return err
			}
		}
		sourcePeer, err := resolveInputPeerWithPeers(sourceFolderID, peers)
		if err != nil {
			return err
		}
		targetPeer, err := resolveInputPeerWithPeers(targetFolderID, peers)
		if err != nil {
			return err
		}

		randomIDs := make([]int64, len(messageIDs))
		for i := range messageIDs {
			randomIDs[i] = int64(i + 1)
		}

		err = Invoke(ctx, func() error {
			_, err := api.MessagesForwardMessages(ctx, &tg.MessagesForwardMessagesRequest{
				FromPeer:   sourcePeer,
				ID:         messageIDs,
				RandomID:   randomIDs,
				ToPeer:     targetPeer,
				DropAuthor: false,
			})
			return err
		})
		if err != nil {
			return fmt.Errorf("forward: %w", err)
		}

		if sourceFolderID == nil {
			err = Invoke(ctx, func() error {
				_, err := api.MessagesDeleteMessages(ctx, &tg.MessagesDeleteMessagesRequest{ID: messageIDs})
				return err
			})
		} else {
			ch, ok := sourcePeer.(*tg.InputPeerChannel)
			if !ok {
				return fmt.Errorf("invalid source folder")
			}
			err = Invoke(ctx, func() error {
				_, err := api.ChannelsDeleteMessages(ctx, &tg.ChannelsDeleteMessagesRequest{
					Channel: &tg.InputChannel{ChannelID: ch.ChannelID, AccessHash: ch.AccessHash},
					ID:      messageIDs,
				})
				return err
			})
		}
		if err != nil {
			return fmt.Errorf("delete source: %w", err)
		}
		return nil
	})
}

func ptrEqual(a, b *int64) bool {
	if a == nil && b == nil {
		return true
	}
	if a == nil || b == nil {
		return false
	}
	return *a == *b
}

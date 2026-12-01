package telegram

import (
	"context"
	"fmt"
	"mime"
	"path"
	"strconv"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/store"
	"telegram-drive/v2/api/internal/transfer"

	"github.com/google/uuid"
	"github.com/gotd/td/tg"
)

const maxFilesPerFolder = 300

// Folder matches v1 FolderMetadata (null id = Saved Messages).
type Folder struct {
	ID       *int64 `json:"id"`
	Name     string `json:"name"`
	ParentID *int64 `json:"parent_id,omitempty"`
}

// File matches v1 FileMetadata.
type File struct {
	ID         int64   `json:"id"`
	FolderID   *int64  `json:"folder_id,omitempty"`
	Name       string  `json:"name"`
	Size       uint64  `json:"size"`
	MimeType   *string `json:"mime_type,omitempty"`
	FileExt    *string `json:"file_ext,omitempty"`
	CreatedAt  string  `json:"created_at"`
	IconType   string  `json:"icon_type"`
}

type DriveService struct {
	accounts  *store.TelegramAccountRepository
	key       []byte
	transfers *transfer.Hub
}

func NewDriveService(accounts *store.TelegramAccountRepository, key []byte, transfers *transfer.Hub) *DriveService {
	return &DriveService{accounts: accounts, key: key, transfers: transfers}
}

type channelPeer struct {
	channelID  int64
	accessHash int64
	title      string
}

func (s *DriveService) ScanFolders(ctx context.Context, userID, accountID uuid.UUID) ([]Folder, error) {
	var folders []Folder
	err := RunLinked(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		peers, err := loadChannelPeers(ctx, api)
		if err != nil {
			return err
		}

		folders = []Folder{{ID: nil, Name: "Saved Messages", ParentID: nil}}

		for _, ch := range peers {
			title := ch.title
			if strings.Contains(strings.ToLower(title), "[td]") {
				display := cleanTDTitle(title)
				id := ch.channelID
				folders = append(folders, Folder{ID: &id, Name: display, ParentID: nil})
				continue
			}

			if err := ThrottleRPC(ctx); err != nil {
				return err
			}
			about, err := channelAbout(ctx, api, ch.channelID, ch.accessHash)
			if err != nil {
				if IsFloodWait(err) {
					return err
				}
				continue
			}
			if strings.Contains(about, folderAboutMarker) {
				id := ch.channelID
				folders = append(folders, Folder{ID: &id, Name: title, ParentID: nil})
			}
		}
		return nil
	})
	return folders, err
}

func (s *DriveService) ListFiles(ctx context.Context, userID, accountID uuid.UUID, folderID *int64) ([]File, error) {
	var files []File
	err := RunLinked(ctx, s.accounts, s.key, accountID, userID, func(ctx context.Context, api *tg.Client) error {
		inputPeer, err := resolveInputPeer(ctx, api, folderID)
		if err != nil {
			return err
		}

		offsetID := 0
		for len(files) < maxFilesPerFolder {
			batch, err := fetchMessageBatch(ctx, api, inputPeer, offsetID)
			if err != nil {
				return err
			}
			if len(batch.messages) == 0 {
				break
			}
			for _, msg := range batch.messages {
				if f, ok := messageToFile(msg, folderID); ok {
					files = append(files, f)
					if len(files) >= maxFilesPerFolder {
						break
					}
				}
			}
			if !batch.hasMore {
				break
			}
			offsetID = batch.nextOffsetID
		}
		return nil
	})
	return files, err
}

func loadChannelPeers(ctx context.Context, api *tg.Client) ([]channelPeer, error) {
	var peers []channelPeer
	offsetDate := 0
	offsetID := 0
	var offsetPeer tg.InputPeerClass = &tg.InputPeerEmpty{}

	for {
		res, err := InvokeResult(ctx, func() (tg.MessagesDialogsClass, error) {
			return api.MessagesGetDialogs(ctx, &tg.MessagesGetDialogsRequest{
				OffsetDate: offsetDate,
				OffsetID:   offsetID,
				OffsetPeer: offsetPeer,
				Limit:      100,
				Hash:       0,
			})
		})
		if err != nil {
			return nil, err
		}

		dialogs, ok := res.(*tg.MessagesDialogs)
		if !ok {
			if slice, ok := res.(*tg.MessagesDialogsSlice); ok {
				if len(slice.Dialogs) == 0 {
					break
				}
				chatMap := indexChats(slice.Chats)
				for _, d := range slice.Dialogs {
					if dlg, ok := d.(*tg.Dialog); ok {
						if chID, ok := peerChannelID(dlg.Peer); ok {
							if ch, ok := chatMap[chID]; ok {
								peers = append(peers, channelPeer{
									channelID:  ch.ID,
									accessHash: ch.AccessHash,
									title:      ch.Title,
								})
							}
						}
					}
				}
				last := slice.Dialogs[len(slice.Dialogs)-1]
				if dlg, ok := last.(*tg.Dialog); ok {
					offsetID = dlg.TopMessage
					offsetDate = dlg.TopMessage
					offsetPeer = dialogOffsetPeer(dlg.Peer, chatMap)
				}
				if len(slice.Dialogs) < 100 {
					break
				}
				continue
			}
			break
		}

		chatMap := indexChats(dialogs.Chats)
		for _, d := range dialogs.Dialogs {
			if dlg, ok := d.(*tg.Dialog); ok {
				if chID, ok := peerChannelID(dlg.Peer); ok {
					if ch, ok := chatMap[chID]; ok {
						peers = append(peers, channelPeer{
							channelID:  ch.ID,
							accessHash: ch.AccessHash,
							title:      ch.Title,
						})
					}
				}
			}
		}
		break
	}

	return peers, nil
}

func peerChannelID(peer tg.PeerClass) (int64, bool) {
	if p, ok := peer.(*tg.PeerChannel); ok {
		return p.ChannelID, true
	}
	return 0, false
}

func indexChats(chats []tg.ChatClass) map[int64]*tg.Channel {
	m := make(map[int64]*tg.Channel)
	for _, c := range chats {
		if ch, ok := c.(*tg.Channel); ok {
			m[ch.ID] = ch
		}
	}
	return m
}

func dialogOffsetPeer(peer tg.PeerClass, chats map[int64]*tg.Channel) tg.InputPeerClass {
	switch p := peer.(type) {
	case *tg.PeerChannel:
		if ch, ok := chats[p.ChannelID]; ok {
			return &tg.InputPeerChannel{ChannelID: ch.ID, AccessHash: ch.AccessHash}
		}
	case *tg.PeerUser:
		return &tg.InputPeerUser{UserID: p.UserID, AccessHash: 0}
	}
	return &tg.InputPeerEmpty{}
}

func channelAbout(ctx context.Context, api *tg.Client, channelID, accessHash int64) (string, error) {
	full, err := InvokeResult(ctx, func() (*tg.MessagesChatFull, error) {
		return api.ChannelsGetFullChannel(ctx, &tg.InputChannel{
			ChannelID:  channelID,
			AccessHash: accessHash,
		})
	})
	if err != nil {
		return "", err
	}
	chatFull, ok := full.FullChat.(*tg.ChannelFull)
	if !ok {
		return "", nil
	}
	return chatFull.About, nil
}

func cleanTDTitle(title string) string {
	s := title
	for _, rep := range []string{" [TD]", " [td]", "[TD]", "[td]"} {
		s = strings.ReplaceAll(s, rep, "")
	}
	return strings.TrimSpace(s)
}

func resolveInputPeerWithPeers(folderID *int64, peers []channelPeer) (tg.InputPeerClass, error) {
	if folderID == nil {
		return &tg.InputPeerSelf{}, nil
	}
	for _, ch := range peers {
		if ch.channelID == *folderID {
			return &tg.InputPeerChannel{
				ChannelID:  ch.channelID,
				AccessHash: ch.accessHash,
			}, nil
		}
	}
	return nil, fmt.Errorf("folder %d not found", *folderID)
}

func resolveInputPeer(ctx context.Context, api *tg.Client, folderID *int64) (tg.InputPeerClass, error) {
	if folderID == nil {
		return &tg.InputPeerSelf{}, nil
	}
	peers, err := loadChannelPeers(ctx, api)
	if err != nil {
		return nil, err
	}
	return resolveInputPeerWithPeers(folderID, peers)
}

type historyBatch struct {
	messages      []*tg.Message
	hasMore       bool
	nextOffsetID  int
}

func fetchMessageBatch(ctx context.Context, api *tg.Client, peer tg.InputPeerClass, offsetID int) (historyBatch, error) {
	res, err := InvokeResult(ctx, func() (tg.MessagesMessagesClass, error) {
		return api.MessagesGetHistory(ctx, &tg.MessagesGetHistoryRequest{
			Peer:       peer,
			OffsetID:   offsetID,
			OffsetDate: 0,
			AddOffset:  0,
			Limit:      100,
			MaxID:      0,
			MinID:      0,
			Hash:       0,
		})
	})
	if err != nil {
		return historyBatch{}, err
	}

	var messages []*tg.Message
	switch h := res.(type) {
	case *tg.MessagesMessages:
		for _, m := range h.Messages {
			if msg, ok := m.(*tg.Message); ok {
				messages = append(messages, msg)
			}
		}
	case *tg.MessagesChannelMessages:
		for _, m := range h.Messages {
			if msg, ok := m.(*tg.Message); ok {
				messages = append(messages, msg)
			}
		}
	case *tg.MessagesMessagesSlice:
		for _, m := range h.Messages {
			if msg, ok := m.(*tg.Message); ok {
				messages = append(messages, msg)
			}
		}
	default:
		return historyBatch{}, nil
	}

	if len(messages) == 0 {
		return historyBatch{}, nil
	}

	last := messages[len(messages)-1]
	return historyBatch{
		messages:     messages,
		hasMore:      len(messages) >= 100,
		nextOffsetID: last.ID,
	}, nil
}

func messageToFile(m *tg.Message, folderID *int64) (File, bool) {
	if m == nil || m.Media == nil {
		return File{}, false
	}

	var name string
	var size uint64
	var mime *string
	var ext *string

	switch media := m.Media.(type) {
	case *tg.MessageMediaDocument:
		doc, ok := media.Document.(*tg.Document)
		if !ok || doc == nil {
			return File{}, false
		}
		name = documentFileName(doc, int64(m.ID))
		if isGenericDocumentName(name) {
			name = displayNameFromMessage(m.Message, name)
		}
		size = uint64(doc.Size)
		mime = &doc.MimeType
		e := fileExtension(name)
		ext = &e
	case *tg.MessageMediaPhoto:
		name = displayNameFromMessage(m.Message, "Photo.jpg")
		m := "image/jpeg"
		mime = &m
		e := fileExtension(name)
		if e == "" {
			e = "jpg"
		}
		ext = &e
	default:
		return File{}, false
	}

	created := time.Unix(int64(m.Date), 0).UTC().Format(time.RFC3339)
	return File{
		ID:        int64(m.ID),
		FolderID:  folderID,
		Name:      name,
		Size:      size,
		MimeType:  mime,
		FileExt:   ext,
		CreatedAt: created,
		IconType:  iconTypeForName(name),
	}, true
}

const docDateLayout = "2006-01-02_15-04-05"

func documentFileName(doc *tg.Document, messageID int64) string {
	var filename, ext string
	for _, attr := range doc.Attributes {
		switch v := attr.(type) {
		case *tg.DocumentAttributeFilename:
			if v.FileName != "" && v.FileName != "file" {
				return v.FileName
			}
		case *tg.DocumentAttributeImageSize:
			switch doc.MimeType {
			case "image/png":
				ext = ".png"
			case "image/webp":
				ext = ".webp"
			case "image/gif":
				ext = ".gif"
			default:
				ext = ".jpg"
			}
		case *tg.DocumentAttributeAnimated:
			ext = ".gif"
		case *tg.DocumentAttributeVideo:
			switch doc.MimeType {
			case "video/webm":
				ext = ".webm"
			default:
				ext = ".mp4"
			}
		case *tg.DocumentAttributeAudio:
			switch doc.MimeType {
			case "audio/ogg":
				ext = ".ogg"
			default:
				ext = ".mp3"
			}
		}
	}

	if ext == "" {
		if exts, _ := mime.ExtensionsByType(doc.MimeType); len(exts) > 0 {
			ext = exts[0]
		}
	}
	if ext != "" && !strings.HasPrefix(ext, ".") {
		ext = "." + ext
	}

	if filename == "" {
		filename = fmt.Sprintf("doc%d_%s%s", doc.ID, time.Unix(int64(doc.Date), 0).UTC().Format(docDateLayout), ext)
	}
	if filename == "" || filename == "file" {
		filename = fmt.Sprintf("file_%d%s", messageID, ext)
	}
	return filename
}

func fileExtension(name string) string {
	return strings.TrimPrefix(path.Ext(name), ".")
}

// ParseFolderIDQuery parses ?folder_id= (saved) or numeric channel id.
func ParseFolderIDQuery(raw string) (*int64, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "saved" || raw == "null" {
		return nil, nil
	}
	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return nil, fmt.Errorf("invalid folder_id")
	}
	return &id, nil
}

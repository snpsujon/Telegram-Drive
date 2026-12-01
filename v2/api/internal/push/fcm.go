package push

import (
	"context"
	"fmt"
	"log"
	"strings"

	firebase "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/messaging"
	"github.com/google/uuid"

	"telegram-drive/v2/api/internal/store"
)

const transferChannelID = "transfers"

type Service struct {
	devices *store.PushDeviceRepository
	client  *messaging.Client
}

func NewService(ctx context.Context, devices *store.PushDeviceRepository, projectID string) *Service {
	service := &Service{devices: devices}
	if strings.TrimSpace(projectID) == "" {
		log.Println("push: disabled (FIREBASE_PROJECT_ID not configured)")
		return service
	}

	app, err := firebase.NewApp(ctx, &firebase.Config{ProjectID: strings.TrimSpace(projectID)})
	if err != nil {
		log.Printf("push: Firebase initialization failed: %v", err)
		return service
	}
	client, err := app.Messaging(ctx)
	if err != nil {
		log.Printf("push: Firebase messaging initialization failed: %v", err)
		return service
	}
	service.client = client
	log.Println("push: Firebase Cloud Messaging enabled")
	return service
}

func (s *Service) Configured() bool {
	return s != nil && s.client != nil
}

func (s *Service) NotifyTransferCompleted(ctx context.Context, userID uuid.UUID, kind, fileName string) {
	if !s.Configured() || s.devices == nil {
		return
	}
	tokens, err := s.devices.EnabledTokens(ctx, userID)
	if err != nil {
		log.Printf("push: list devices: %v", err)
		return
	}
	if len(tokens) == 0 {
		return
	}

	label := strings.TrimSpace(fileName)
	if label == "" {
		label = "File"
	}
	action := "downloaded"
	if kind == "upload" {
		action = "uploaded"
	}
	body := fmt.Sprintf("%s %s successfully.", label, action)
	for _, token := range tokens {
		_, err := s.client.Send(ctx, &messaging.Message{
			Token: token,
			Notification: &messaging.Notification{
				Title: "Transfer complete",
				Body:  body,
			},
			Data: map[string]string{
				"type": "transfer.completed",
				"kind": kind,
			},
			Android: &messaging.AndroidConfig{
				Priority: "high",
				Notification: &messaging.AndroidNotification{
					ChannelID: transferChannelID,
				},
			},
		})
		if err != nil {
			log.Printf("push: send transfer completion: %v", err)
		}
	}
}

package mail

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"net/smtp"
	"strconv"
	"strings"

	"telegram-drive/v2/api/internal/crypto"
	"telegram-drive/v2/api/internal/store"
)

const SettingsKeySMTP = "smtp"

type SMTPConfig struct {
	Host      string `json:"host"`
	Port      int    `json:"port"`
	Username  string `json:"username"`
	Password  string `json:"password"`
	FromEmail string `json:"from_email"`
	FromName  string `json:"from_name"`
	UseTLS    bool   `json:"use_tls"`
}

var SMTPFieldSchema = []FieldDef{
	{Key: "host", Label: "SMTP host", Secret: false},
	{Key: "port", Label: "Port", Secret: false},
	{Key: "username", Label: "Username", Secret: false},
	{Key: "password", Label: "Password", Secret: true},
	{Key: "from_email", Label: "From email", Secret: false},
	{Key: "from_name", Label: "From name", Secret: false},
}

type FieldDef struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Secret bool   `json:"secret"`
}

type ConfigField struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Secret bool   `json:"secret"`
	Set    bool   `json:"set"`
	Masked string `json:"masked,omitempty"`
}

type AdminConfigView struct {
	Key        string        `json:"key"`
	Configured bool          `json:"configured"`
	Enabled    bool          `json:"enabled"`
	Fields     []ConfigField `json:"fields"`
	Settings   SMTPConfig    `json:"settings,omitempty"`
}

type Service struct {
	settings *store.SystemSettingsRepository
	encKey   []byte
}

func NewService(settings *store.SystemSettingsRepository, encKey []byte) *Service {
	return &Service{settings: settings, encKey: encKey}
}

func (s *Service) LoadConfig(ctx context.Context) (*SMTPConfig, error) {
	blob, ok, err := s.settings.GetEncrypted(ctx, SettingsKeySMTP)
	if err != nil || !ok || len(blob) == 0 {
		return nil, err
	}
	plain, err := crypto.Decrypt(s.encKey, blob)
	if err != nil {
		return nil, err
	}
	var cfg SMTPConfig
	if err := json.Unmarshal(plain, &cfg); err != nil {
		return nil, err
	}
	return &cfg, nil
}

func (s *Service) SaveConfig(ctx context.Context, cfg SMTPConfig) error {
	plain, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	blob, err := crypto.Encrypt(s.encKey, plain)
	if err != nil {
		return err
	}
	return s.settings.SaveEncrypted(ctx, SettingsKeySMTP, blob)
}

func (s *Service) ClearConfig(ctx context.Context) error {
	return s.settings.ClearEncrypted(ctx, SettingsKeySMTP)
}

func (s *Service) Configured(ctx context.Context) bool {
	cfg, err := s.LoadConfig(ctx)
	return err == nil && cfg != nil && cfg.Host != "" && cfg.FromEmail != ""
}

func (s *Service) IsEnabled(ctx context.Context) (bool, error) {
	return s.settings.IsEnabled(ctx, SettingsKeySMTP)
}

func (s *Service) SetEnabled(ctx context.Context, enabled bool) error {
	return s.settings.SetEnabled(ctx, SettingsKeySMTP, enabled)
}

func (s *Service) Active(ctx context.Context) bool {
	enabled, err := s.IsEnabled(ctx)
	return err == nil && enabled && s.Configured(ctx)
}

func BuildAdminView(cfg *SMTPConfig, enabled bool) AdminConfigView {
	view := AdminConfigView{Key: SettingsKeySMTP, Enabled: enabled, Fields: make([]ConfigField, 0, len(SMTPFieldSchema))}
	if cfg == nil {
		cfg = &SMTPConfig{Port: 587, UseTLS: true}
	}
	view.Configured = cfg.Host != "" && cfg.FromEmail != ""
	fieldMap := map[string]string{
		"host": cfg.Host, "port": strconv.Itoa(cfg.Port), "username": cfg.Username,
		"password": cfg.Password, "from_email": cfg.FromEmail, "from_name": cfg.FromName,
	}
	for _, def := range SMTPFieldSchema {
		v := fieldMap[def.Key]
		cf := ConfigField{Key: def.Key, Label: def.Label, Secret: def.Secret, Set: v != ""}
		if def.Secret && v != "" {
			if len(v) > 4 {
				cf.Masked = strings.Repeat("*", len(v)-4) + v[len(v)-4:]
			} else {
				cf.Masked = "****"
			}
		} else if !def.Secret {
			cf.Masked = v
		}
		view.Fields = append(view.Fields, cf)
	}
	if cfg.Port == 0 {
		cfg.Port = 587
	}
	view.Settings = *cfg
	return view
}

func MergeAdminPut(existing *SMTPConfig, fields map[string]string) SMTPConfig {
	cfg := SMTPConfig{Port: 587, UseTLS: true}
	if existing != nil {
		cfg = *existing
	}
	if v := fields["host"]; v != "" {
		cfg.Host = v
	}
	if v := fields["port"]; v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			cfg.Port = n
		}
	}
	if v := fields["username"]; v != "" {
		cfg.Username = v
	}
	if v := fields["password"]; v != "" {
		cfg.Password = v
	}
	if v := fields["from_email"]; v != "" {
		cfg.FromEmail = strings.TrimSpace(strings.ToLower(v))
	}
	if v := fields["from_name"]; v != "" {
		cfg.FromName = v
	}
	if cfg.Port == 0 {
		cfg.Port = 587
	}
	cfg.UseTLS = cfg.Port == 465 || cfg.Port == 587
	return cfg
}

func (s *Service) Send(ctx context.Context, to, subject, bodyHTML string) error {
	return s.send(ctx, to, subject, bodyHTML, true)
}

func (s *Service) SendTest(ctx context.Context, to, subject, bodyHTML string) error {
	return s.send(ctx, to, subject, bodyHTML, false)
}

func (s *Service) send(ctx context.Context, to, subject, bodyHTML string, requireEnabled bool) error {
	if requireEnabled && !s.Active(ctx) {
		return fmt.Errorf("smtp not enabled")
	}
	cfg, err := s.LoadConfig(ctx)
	if err != nil || cfg == nil || cfg.Host == "" {
		return fmt.Errorf("smtp not configured")
	}
	if cfg.Port == 0 {
		cfg.Port = 587
	}
	from := cfg.FromEmail
	if cfg.FromName != "" {
		from = fmt.Sprintf("%s <%s>", cfg.FromName, cfg.FromEmail)
	}
	headers := []string{
		"From: " + from,
		"To: " + to,
		"Subject: " + subject,
		"MIME-Version: 1.0",
		"Content-Type: text/html; charset=UTF-8",
	}
	msg := strings.Join(headers, "\r\n") + "\r\n\r\n" + bodyHTML
	addr := fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)
	auth := smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)
	if cfg.Port == 465 {
		return sendTLS(addr, cfg, to, []byte(msg))
	}
	return smtp.SendMail(addr, auth, cfg.FromEmail, []string{to}, []byte(msg))
}

func sendTLS(addr string, cfg *SMTPConfig, to string, msg []byte) error {
	tlsCfg := &tls.Config{ServerName: cfg.Host}
	conn, err := tls.Dial("tcp", addr, tlsCfg)
	if err != nil {
		return err
	}
	defer conn.Close()
	client, err := smtp.NewClient(conn, cfg.Host)
	if err != nil {
		return err
	}
	defer client.Close()
	if cfg.Username != "" {
		if err := client.Auth(smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)); err != nil {
			return err
		}
	}
	if err := client.Mail(cfg.FromEmail); err != nil {
		return err
	}
	if err := client.Rcpt(to); err != nil {
		return err
	}
	w, err := client.Data()
	if err != nil {
		return err
	}
	if _, err := w.Write(msg); err != nil {
		return err
	}
	return w.Close()
}

func VerificationEmail(appURL, token string) (subject, html string) {
	link := strings.TrimRight(appURL, "/") + "/verify-email?token=" + token
	subject = "Verify your Telegram Drive account"
	html = fmt.Sprintf(`<p>Thanks for signing up. <a href="%s">Verify your email</a> to start using your account.</p><p>Or paste this link: %s</p><p>This link expires in 24 hours.</p>`, link, link)
	return subject, html
}

func PasswordResetEmail(appURL, token string) (subject, html string) {
	link := strings.TrimRight(appURL, "/") + "/reset-password?token=" + token
	subject = "Reset your Telegram Drive password"
	html = fmt.Sprintf(`<p><a href="%s">Reset your password</a></p><p>Or paste: %s</p><p>Expires in 1 hour. Ignore if you did not request this.</p>`, link, link)
	return subject, html
}

func TeamInviteEmail(appURL, teamName, inviterEmail string) (subject, html string) {
	link := strings.TrimRight(appURL, "/") + "/login"
	subject = fmt.Sprintf("Invitation to join %s on Telegram Drive", teamName)
	html = fmt.Sprintf(`<p>%s invited you to team <strong>%s</strong>.</p><p><a href="%s">Sign in or register</a> with this email to accept.</p>`, inviterEmail, teamName, link)
	return subject, html
}

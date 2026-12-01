package oauth

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"

	"telegram-drive/v2/api/internal/crypto"
	"telegram-drive/v2/api/internal/store"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"
)

const SettingsKeyGoogleOAuth = "google_oauth"

type GoogleConfig struct {
	ClientID     string `json:"client_id"`
	ClientSecret string `json:"client_secret"`
}

var googleFieldSchema = []FieldDef{
	{Key: "client_id", Label: "Client ID", Secret: false},
	{Key: "client_secret", Label: "Client secret", Secret: true},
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
	Key         string        `json:"key"`
	Configured  bool          `json:"configured"`
	Enabled     bool          `json:"enabled"`
	Fields      []ConfigField `json:"fields"`
	RedirectURI string        `json:"redirect_uri,omitempty"`
}

// RedirectURL is the OAuth callback URL Google must allow (API_PUBLIC_URL or NEXT_PUBLIC_API_URL + path).
func RedirectURL(apiPublicURL string) string {
	base := strings.TrimRight(strings.TrimSpace(apiPublicURL), "/")
	if base == "" {
		base = "http://127.0.0.1:8080"
	}
	return base + "/auth/google/callback"
}

type GoogleUser struct {
	ID    string
	Email string
	Name  string
}

type Google struct {
	settings *store.SystemSettingsRepository
	encKey   []byte
}

func NewGoogle(settings *store.SystemSettingsRepository, encKey []byte) *Google {
	return &Google{settings: settings, encKey: encKey}
}

func (g *Google) LoadConfig(ctx context.Context) GoogleConfig {
	cfg := GoogleConfig{
		ClientID:     os.Getenv("GOOGLE_CLIENT_ID"),
		ClientSecret: os.Getenv("GOOGLE_CLIENT_SECRET"),
	}
	blob, ok, err := g.settings.GetEncrypted(ctx, SettingsKeyGoogleOAuth)
	if err != nil || !ok || len(blob) == 0 {
		return cfg
	}
	plain, err := crypto.Decrypt(g.encKey, blob)
	if err != nil {
		return cfg
	}
	var db GoogleConfig
	if json.Unmarshal(plain, &db) == nil {
		if db.ClientID != "" {
			cfg.ClientID = db.ClientID
		}
		if db.ClientSecret != "" {
			cfg.ClientSecret = db.ClientSecret
		}
	}
	return cfg
}

func (g *Google) Configured(ctx context.Context) bool {
	c := g.LoadConfig(ctx)
	return c.ClientID != "" && c.ClientSecret != ""
}

func (g *Google) IsEnabled(ctx context.Context) (bool, error) {
	return g.settings.IsEnabled(ctx, SettingsKeyGoogleOAuth)
}

func (g *Google) SetEnabled(ctx context.Context, enabled bool) error {
	return g.settings.SetEnabled(ctx, SettingsKeyGoogleOAuth, enabled)
}

func (g *Google) Active(ctx context.Context) bool {
	enabled, err := g.IsEnabled(ctx)
	return err == nil && enabled && g.Configured(ctx)
}

func (g *Google) SaveConfig(ctx context.Context, cfg GoogleConfig) error {
	plain, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	blob, err := crypto.Encrypt(g.encKey, plain)
	if err != nil {
		return err
	}
	return g.settings.SaveEncrypted(ctx, SettingsKeyGoogleOAuth, blob)
}

func (g *Google) ClearConfig(ctx context.Context) error {
	return g.settings.ClearEncrypted(ctx, SettingsKeyGoogleOAuth)
}

func BuildAdminView(cfg GoogleConfig, enabled bool) AdminConfigView {
	view := AdminConfigView{Key: SettingsKeyGoogleOAuth, Enabled: enabled, Configured: cfg.ClientID != "" && cfg.ClientSecret != ""}
	m := map[string]string{"client_id": cfg.ClientID, "client_secret": cfg.ClientSecret}
	for _, def := range googleFieldSchema {
		v := m[def.Key]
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
	return view
}

func MergeAdminPut(existing GoogleConfig, fields map[string]string) GoogleConfig {
	cfg := existing
	if v := fields["client_id"]; v != "" {
		cfg.ClientID = v
	}
	if v := fields["client_secret"]; v != "" {
		cfg.ClientSecret = v
	}
	return cfg
}

func (g *Google) oauth2Config(redirectURL string) *oauth2.Config {
	c := g.LoadConfig(context.Background())
	return &oauth2.Config{
		ClientID:     c.ClientID,
		ClientSecret: c.ClientSecret,
		RedirectURL:  redirectURL,
		Endpoint:     google.Endpoint,
		Scopes:       []string{"openid", "email", "profile"},
	}
}

func (g *Google) AuthCodeURL(redirectURL, state string) (string, error) {
	if !g.Active(context.Background()) {
		return "", fmt.Errorf("google oauth not enabled")
	}
	return g.oauth2Config(redirectURL).AuthCodeURL(state, oauth2.AccessTypeOnline), nil
}

func (g *Google) ExchangeUser(ctx context.Context, redirectURL, code string) (*GoogleUser, error) {
	if !g.Active(ctx) {
		return nil, fmt.Errorf("google oauth not enabled")
	}
	tok, err := g.oauth2Config(redirectURL).Exchange(ctx, code)
	if err != nil {
		return nil, fmt.Errorf("token exchange: %w", err)
	}
	client := g.oauth2Config(redirectURL).Client(ctx, tok)
	res, err := client.Get("https://www.googleapis.com/oauth2/v2/userinfo")
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode >= 400 {
		return nil, fmt.Errorf("userinfo: %s", string(body))
	}
	var info struct {
		ID    string `json:"id"`
		Email string `json:"email"`
		Name  string `json:"name"`
	}
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, err
	}
	if info.ID == "" || info.Email == "" {
		return nil, fmt.Errorf("google account missing id or email")
	}
	return &GoogleUser{
		ID:    info.ID,
		Email: strings.ToLower(strings.TrimSpace(info.Email)),
		Name:  info.Name,
	}, nil
}

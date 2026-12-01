package siteconfig

import (
	"context"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/crypto"
	"telegram-drive/v2/api/internal/store"
)

// SettingsKeySite matches store.SettingsKeySite.
const SettingsKeySite = store.SettingsKeySite

const maxAssetBytes = 1 << 20   // 1 MiB
const maxDownloadBytes = 200 << 20 // 200 MiB per app installer

var allowedAssetMIME = map[string]bool{
	"image/png":                true,
	"image/jpeg":               true,
	"image/webp":               true,
	"image/svg+xml":            true,
	"image/x-icon":             true,
	"image/vnd.microsoft.icon": true,
}

var allowedDownloadMIME = map[string]bool{
	"application/vnd.android.package-archive": true,
	"application/x-msdownload":                  true,
	"application/octet-stream":                  true,
	"application/x-msi":                       true,
	"application/zip":                           true,
	"application/x-apple-diskimage":             true,
	"application/x-debian-package":              true,
	"application/vnd.microsoft.portable-executable": true,
}

// PlatformDownload is one app store / installer entry (windows, mac, android, ios).
type PlatformDownload struct {
	Enabled bool   `json:"enabled"`
	URL     string `json:"url"`
	Label   string `json:"label,omitempty"`
}

type Settings struct {
	SiteName           string `json:"site_name"`
	Tagline            string `json:"tagline"`
	LogoURL            string `json:"logo_url"`
	FaviconURL         string `json:"favicon_url"`
	ThemeColor         string `json:"theme_color"`
	SEOTitle           string `json:"seo_title"`
	SEODescription     string `json:"seo_description"`
	SEOKeywords        string `json:"seo_keywords"`
	OGImageURL         string `json:"og_image_url"`
	GAMeasurementID    string `json:"ga_measurement_id"`
	GAEnabled          bool   `json:"ga_enabled"`
	RecaptchaSiteKey   string `json:"recaptcha_site_key"`
	RecaptchaSecretKey string `json:"recaptcha_secret_key"`
	RecaptchaEnabled        bool                          `json:"recaptcha_enabled"`
	DownloadsSectionEnabled bool                          `json:"downloads_section_enabled"`
	Downloads               map[string]PlatformDownload   `json:"downloads,omitempty"`
}

type ConfigField struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Secret bool   `json:"secret"`
	Set    bool   `json:"set"`
	Masked string `json:"masked,omitempty"`
}

type AdminView struct {
	Key                     string                        `json:"key"`
	Configured              bool                          `json:"configured"`
	Fields                  []ConfigField                 `json:"fields"`
	GAEnabled               bool                          `json:"ga_enabled"`
	RecaptchaEnabled        bool                          `json:"recaptcha_enabled"`
	DownloadsSectionEnabled bool                          `json:"downloads_section_enabled"`
	Downloads               map[string]PlatformDownload   `json:"downloads,omitempty"`
}

type PublicDownload struct {
	Platform string `json:"platform"`
	Label    string `json:"label"`
	URL      string `json:"url"`
}

type PublicConfig struct {
	SiteName                string           `json:"site_name"`
	Tagline                 string           `json:"tagline"`
	LogoURL                 string           `json:"logo_url,omitempty"`
	FaviconURL              string           `json:"favicon_url,omitempty"`
	ThemeColor              string           `json:"theme_color,omitempty"`
	SEOTitle                string           `json:"seo_title,omitempty"`
	SEODescription          string           `json:"seo_description,omitempty"`
	SEOKeywords             string           `json:"seo_keywords,omitempty"`
	OGImageURL              string           `json:"og_image_url,omitempty"`
	GAEnabled               bool             `json:"ga_enabled"`
	GAMeasurementID         string           `json:"ga_measurement_id,omitempty"`
	RecaptchaEnabled        bool             `json:"recaptcha_enabled"`
	RecaptchaSiteKey        string           `json:"recaptcha_site_key,omitempty"`
	DownloadsSectionEnabled bool             `json:"downloads_section_enabled"`
	Downloads               []PublicDownload `json:"downloads,omitempty"`
}

var fieldSchema = []struct {
	Key    string
	Label  string
	Secret bool
}{
	{Key: "site_name", Label: "Site name"},
	{Key: "tagline", Label: "Tagline"},
	{Key: "logo_url", Label: "Logo URL"},
	{Key: "favicon_url", Label: "Favicon URL"},
	{Key: "theme_color", Label: "Theme color (hex)"},
	{Key: "seo_title", Label: "SEO title"},
	{Key: "seo_description", Label: "SEO description"},
	{Key: "seo_keywords", Label: "SEO keywords"},
	{Key: "og_image_url", Label: "Open Graph image URL"},
	{Key: "ga_measurement_id", Label: "Google Analytics measurement ID (G-XXXX)"},
	{Key: "recaptcha_site_key", Label: "reCAPTCHA site key"},
	{Key: "recaptcha_secret_key", Label: "reCAPTCHA secret key", Secret: true},
}

type Service struct {
	settings    *store.SystemSettingsRepository
	encKey      []byte
	assetDir    string
	downloadDir string
	apiBase     string
}

func NewService(settings *store.SystemSettingsRepository, encKey []byte, apiPublicURL string) *Service {
	base := strings.TrimRight(strings.TrimSpace(apiPublicURL), "/")
	if base == "" {
		base = "http://127.0.0.1:8080"
	}
	dir := os.Getenv("SITE_ASSETS_DIR")
	if dir == "" {
		dir = "data/site-assets"
	}
	dlDir := os.Getenv("APP_DOWNLOADS_DIR")
	if dlDir == "" {
		dlDir = "data/app-downloads"
	}
	return &Service{settings: settings, encKey: encKey, assetDir: dir, downloadDir: dlDir, apiBase: base}
}

func (s *Service) AssetDir() string    { return s.assetDir }
func (s *Service) DownloadDir() string { return s.downloadDir }

func (s *Service) Load(ctx context.Context) Settings {
	cfg := Settings{}
	blob, ok, err := s.settings.GetEncrypted(ctx, SettingsKeySite)
	if err != nil || !ok || len(blob) == 0 {
		return cfg
	}
	plain, err := crypto.Decrypt(s.encKey, blob)
	if err != nil {
		return cfg
	}
	_ = json.Unmarshal(plain, &cfg)
	return cfg
}

func (s *Service) Save(ctx context.Context, cfg Settings) error {
	plain, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	blob, err := crypto.Encrypt(s.encKey, plain)
	if err != nil {
		return err
	}
	return s.settings.SaveEncrypted(ctx, SettingsKeySite, blob)
}

func (s *Service) Public(ctx context.Context) PublicConfig {
	c := s.Load(ctx)
	pub := PublicConfig{
		SiteName:         firstNonEmpty(c.SiteName, "VaultGram"),
		Tagline:          c.Tagline,
		LogoURL:          c.LogoURL,
		FaviconURL:       c.FaviconURL,
		ThemeColor:       c.ThemeColor,
		SEOTitle:         c.SEOTitle,
		SEODescription:   c.SEODescription,
		SEOKeywords:      c.SEOKeywords,
		OGImageURL:       c.OGImageURL,
		GAEnabled:        c.GAEnabled && c.GAMeasurementID != "",
		GAMeasurementID:  c.GAMeasurementID,
		RecaptchaEnabled: c.RecaptchaEnabled && c.RecaptchaSiteKey != "" && c.RecaptchaSecretKey != "",
		RecaptchaSiteKey: c.RecaptchaSiteKey,
	}
	if c.DownloadsSectionEnabled {
		pub.DownloadsSectionEnabled = true
		for _, platform := range downloadPlatformOrder {
			d, ok := c.Downloads[platform]
			if !ok || !d.Enabled || strings.TrimSpace(d.URL) == "" {
				continue
			}
			pub.Downloads = append(pub.Downloads, PublicDownload{
				Platform: platform,
				Label:    downloadLabel(platform, d.Label),
				URL:      strings.TrimSpace(d.URL),
			})
		}
	}
	return pub
}

func (s *Service) RecaptchaActive(ctx context.Context) bool {
	c := s.Load(ctx)
	return c.RecaptchaEnabled && c.RecaptchaSiteKey != "" && c.RecaptchaSecretKey != ""
}

func BuildAdminView(cfg Settings) AdminView {
	view := AdminView{
		Key:                     SettingsKeySite,
		Configured:              cfg.SiteName != "" || cfg.SEOTitle != "",
		GAEnabled:               cfg.GAEnabled,
		RecaptchaEnabled:        cfg.RecaptchaEnabled,
		DownloadsSectionEnabled: cfg.DownloadsSectionEnabled,
		Downloads:               normalizeDownloadsMap(cfg.Downloads),
	}
	m := settingsToMap(cfg)
	for _, def := range fieldSchema {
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

func MergeFields(existing Settings, fields map[string]string) Settings {
	cfg := existing
	if v := strings.TrimSpace(fields["site_name"]); v != "" {
		cfg.SiteName = v
	}
	if v, ok := fields["tagline"]; ok {
		cfg.Tagline = strings.TrimSpace(v)
	}
	if v, ok := fields["logo_url"]; ok {
		cfg.LogoURL = strings.TrimSpace(v)
	}
	if v, ok := fields["favicon_url"]; ok {
		cfg.FaviconURL = strings.TrimSpace(v)
	}
	if v, ok := fields["theme_color"]; ok {
		cfg.ThemeColor = strings.TrimSpace(v)
	}
	if v, ok := fields["seo_title"]; ok {
		cfg.SEOTitle = strings.TrimSpace(v)
	}
	if v, ok := fields["seo_description"]; ok {
		cfg.SEODescription = strings.TrimSpace(v)
	}
	if v, ok := fields["seo_keywords"]; ok {
		cfg.SEOKeywords = strings.TrimSpace(v)
	}
	if v, ok := fields["og_image_url"]; ok {
		cfg.OGImageURL = strings.TrimSpace(v)
	}
	if v, ok := fields["ga_measurement_id"]; ok {
		cfg.GAMeasurementID = strings.TrimSpace(v)
	}
	if v, ok := fields["recaptcha_site_key"]; ok {
		cfg.RecaptchaSiteKey = strings.TrimSpace(v)
	}
	if v := strings.TrimSpace(fields["recaptcha_secret_key"]); v != "" {
		cfg.RecaptchaSecretKey = v
	}
	return cfg
}

func MergeDownloads(existing Settings, sectionEnabled *bool, downloads map[string]PlatformDownload) Settings {
	cfg := existing
	if sectionEnabled != nil {
		cfg.DownloadsSectionEnabled = *sectionEnabled
	}
	if downloads == nil {
		return cfg
	}
	if cfg.Downloads == nil {
		cfg.Downloads = make(map[string]PlatformDownload)
	}
	for k, v := range downloads {
		platform := SanitizeDownloadPlatform(k)
		if platform == "" {
			continue
		}
		cur := cfg.Downloads[platform]
		cur.Enabled = v.Enabled
		cur.URL = strings.TrimSpace(v.URL)
		cur.Label = strings.TrimSpace(v.Label)
		cfg.Downloads[platform] = cur
	}
	return cfg
}

func (s *Service) SaveAsset(kind string, r io.Reader, contentType string, size int64) (string, error) {
	if size <= 0 || size > maxAssetBytes {
		return "", ErrInvalidAsset
	}
	ct := strings.ToLower(strings.TrimSpace(contentType))
	if ct == "" {
		ct = "application/octet-stream"
	}
	if !allowedAssetMIME[ct] {
		return "", ErrInvalidAsset
	}
	ext := extForMIME(ct)
	kind = sanitizeKind(kind)
	if err := os.MkdirAll(s.assetDir, 0o755); err != nil {
		return "", err
	}
	name := kind + ext
	path := filepath.Join(s.assetDir, name)
	f, err := os.Create(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	n, err := io.Copy(f, io.LimitReader(r, maxAssetBytes+1))
	if err != nil {
		return "", err
	}
	if n > maxAssetBytes {
		_ = os.Remove(path)
		return "", ErrInvalidAsset
	}
	return s.apiBase + "/site/assets/" + name, nil
}

func (s *Service) SaveDownload(platform string, r io.Reader, contentType string, size int64, originalFilename, previousStorageName string) (string, error) {
	platform = SanitizeDownloadPlatform(platform)
	if platform == "" {
		return "", ErrInvalidDownload
	}
	if platform == "ios" {
		return "", ErrInvalidDownload
	}
	if size > maxDownloadBytes {
		return "", ErrInvalidDownload
	}
	ct := strings.ToLower(strings.TrimSpace(contentType))
	if ct == "" {
		ct = "application/octet-stream"
	}
	if !allowedDownloadMIME[ct] {
		return "", ErrInvalidDownload
	}
	ext := extFromOriginalFilename(originalFilename)
	if ext == "" {
		ext = extForDownloadMIME(ct, platform)
	}
	name := sanitizeDownloadFilename(originalFilename, platform, ext)
	if err := os.MkdirAll(s.downloadDir, 0o755); err != nil {
		return "", err
	}
	removeStoredDownload(s.downloadDir, previousStorageName, platform)
	path := filepath.Join(s.downloadDir, name)
	f, err := os.Create(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	n, err := io.Copy(f, io.LimitReader(r, maxDownloadBytes+1))
	if err != nil {
		return "", err
	}
	if n > maxDownloadBytes {
		_ = os.Remove(path)
		return "", ErrInvalidDownload
	}
	return s.apiBase + "/site/downloads/" + url.PathEscape(name), nil
}

func VerifyRecaptcha(ctx context.Context, secret, token string) (bool, error) {
	token = strings.TrimSpace(token)
	secret = strings.TrimSpace(secret)
	if secret == "" || token == "" {
		return false, nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost,
		"https://www.google.com/recaptcha/api/siteverify",
		strings.NewReader("secret="+secret+"&response="+token))
	if err != nil {
		return false, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	client := &http.Client{Timeout: 10 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		return false, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<16))
	var out struct {
		Success bool `json:"success"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return false, err
	}
	return out.Success, nil
}

var ErrInvalidAsset = &assetError{"invalid image file (PNG, JPG, WebP, SVG, ICO; max 1 MiB)"}

var ErrInvalidDownload = &assetError{"invalid app file (use APK, EXE, MSI, DMG, or ZIP; max 200 MiB; iOS uses URL only)"}

type assetError struct{ msg string }

func (e *assetError) Error() string { return e.msg }

var downloadPlatformOrder = []string{"windows", "mac", "android", "ios"}

func normalizeDownloadsMap(m map[string]PlatformDownload) map[string]PlatformDownload {
	out := make(map[string]PlatformDownload, len(downloadPlatformOrder))
	for _, p := range downloadPlatformOrder {
		if m != nil {
			if d, ok := m[p]; ok {
				out[p] = d
				continue
			}
		}
		out[p] = PlatformDownload{}
	}
	return out
}

func SanitizeDownloadPlatform(platform string) string {
	switch strings.ToLower(strings.TrimSpace(platform)) {
	case "windows", "win", "desktop":
		return "windows"
	case "mac", "macos", "darwin":
		return "mac"
	case "android", "apk":
		return "android"
	case "ios", "iphone", "ipad":
		return "ios"
	default:
		return ""
	}
}

func downloadLabel(platform, custom string) string {
	if strings.TrimSpace(custom) != "" {
		return strings.TrimSpace(custom)
	}
	switch platform {
	case "windows":
		return "Windows"
	case "mac":
		return "macOS"
	case "android":
		return "Android"
	case "ios":
		return "iOS"
	default:
		return platform
	}
}

var allowedDownloadExt = map[string]bool{
	".exe": true, ".msi": true, ".msix": true,
	".apk": true, ".dmg": true, ".pkg": true, ".zip": true,
	".deb": true, ".appimage": true,
}

func extFromOriginalFilename(name string) string {
	ext := strings.ToLower(filepath.Ext(filepath.Base(name)))
	if allowedDownloadExt[ext] {
		return ext
	}
	return ""
}

// StorageNameFromDownloadURL returns the on-disk basename from a public download URL.
func StorageNameFromDownloadURL(downloadURL string) string {
	downloadURL = strings.TrimSpace(downloadURL)
	if downloadURL == "" {
		return ""
	}
	i := strings.LastIndex(downloadURL, "/")
	if i < 0 {
		return ""
	}
	seg := downloadURL[i+1:]
	if unescaped, err := url.PathUnescape(seg); err == nil {
		seg = unescaped
	}
	return filepath.Base(seg)
}

func sanitizeDownloadFilename(original, platform, ext string) string {
	base := filepath.Base(strings.TrimSpace(original))
	if base == "" || base == "." {
		return platform + ext
	}
	var b strings.Builder
	for _, r := range base {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '.', r == '-', r == '_':
			b.WriteRune(r)
		case r == ' ':
			b.WriteRune('-')
		}
	}
	name := b.String()
	if name == "" {
		return platform + ext
	}
	if !strings.HasSuffix(strings.ToLower(name), strings.ToLower(ext)) {
		name = strings.TrimSuffix(name, filepath.Ext(name)) + ext
	}
	if len(name) > 120 {
		name = name[:120]
	}
	if !allowedDownloadExt[strings.ToLower(filepath.Ext(name))] {
		return platform + ext
	}
	return name
}

func removeStoredDownload(dir, previousName, platform string) {
	if previousName != "" && previousName != "." && !strings.Contains(previousName, "..") {
		_ = os.Remove(filepath.Join(dir, previousName))
	}
	// Legacy uploads used platform+ext only (e.g. windows.exe).
	for _, e := range []string{".exe", ".msi", ".msix", ".apk", ".dmg", ".pkg", ".zip", ".dll", ".bin"} {
		_ = os.Remove(filepath.Join(dir, platform+e))
	}
}

func extForDownloadMIME(ct, platform string) string {
	switch ct {
	case "application/x-msdownload", "application/vnd.microsoft.portable-executable":
		if platform == "windows" {
			return ".exe"
		}
		return ".exe"
	case "application/vnd.android.package-archive":
		return ".apk"
	case "application/x-msi":
		return ".msi"
	case "application/x-apple-diskimage":
		return ".dmg"
	case "application/zip":
		return ".zip"
	case "application/octet-stream":
		if platform == "windows" {
			return ".exe"
		}
		if platform == "android" {
			return ".apk"
		}
		if platform == "mac" {
			return ".dmg"
		}
		return ".bin"
	}
	exts, _ := mime.ExtensionsByType(ct)
	for _, e := range exts {
		if allowedDownloadExt[strings.ToLower(e)] {
			return strings.ToLower(e)
		}
	}
	if len(exts) > 0 {
		return exts[0]
	}
	return ".bin"
}

func settingsToMap(c Settings) map[string]string {
	return map[string]string{
		"site_name":            c.SiteName,
		"tagline":              c.Tagline,
		"logo_url":             c.LogoURL,
		"favicon_url":          c.FaviconURL,
		"theme_color":          c.ThemeColor,
		"seo_title":            c.SEOTitle,
		"seo_description":      c.SEODescription,
		"seo_keywords":         c.SEOKeywords,
		"og_image_url":         c.OGImageURL,
		"ga_measurement_id":    c.GAMeasurementID,
		"recaptcha_site_key":   c.RecaptchaSiteKey,
		"recaptcha_secret_key": c.RecaptchaSecretKey,
	}
}

func sanitizeKind(kind string) string {
	kind = strings.ToLower(strings.TrimSpace(kind))
	switch kind {
	case "logo", "favicon", "og":
		return kind
	default:
		return "asset"
	}
}

func extForMIME(ct string) string {
	exts, _ := mime.ExtensionsByType(ct)
	if len(exts) > 0 {
		return exts[0]
	}
	switch ct {
	case "image/svg+xml":
		return ".svg"
	case "image/x-icon", "image/vnd.microsoft.icon":
		return ".ico"
	default:
		return ".png"
	}
}

func firstNonEmpty(a, b string) string {
	if strings.TrimSpace(a) != "" {
		return strings.TrimSpace(a)
	}
	return b
}

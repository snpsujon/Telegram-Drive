package handler

import (
	"encoding/json"
	"net/http"

	"telegram-drive/v2/api/internal/siteconfig"
)

const maxSiteDownloadBytes = 200 << 20 // 200 MiB

func (h *AdminHandler) GetSiteConfig(w http.ResponseWriter, r *http.Request) {
	cfg := h.site.Load(r.Context())
	writeJSON(w, http.StatusOK, siteconfig.BuildAdminView(cfg))
}

func (h *AdminHandler) PutSiteConfig(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Fields                  map[string]string                    `json:"fields"`
		GAEnabled               *bool                                `json:"ga_enabled"`
		RecaptchaEnabled        *bool                                `json:"recaptcha_enabled"`
		DownloadsSectionEnabled *bool                                `json:"downloads_section_enabled"`
		Downloads               map[string]siteconfig.PlatformDownload `json:"downloads"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	existing := h.site.Load(r.Context())
	cfg := siteconfig.MergeFields(existing, body.Fields)
	if body.GAEnabled != nil {
		cfg.GAEnabled = *body.GAEnabled
	}
	if body.RecaptchaEnabled != nil {
		cfg.RecaptchaEnabled = *body.RecaptchaEnabled
	}
	cfg = siteconfig.MergeDownloads(cfg, body.DownloadsSectionEnabled, body.Downloads)
	if err := h.site.Save(r.Context(), cfg); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "site_settings.update", nil, "api_key", nil)
	writeJSON(w, http.StatusOK, siteconfig.BuildAdminView(cfg))
}

func (h *AdminHandler) UploadSiteAsset(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(maxSiteAssetForm); err != nil {
		writeError(w, http.StatusBadRequest, "invalid multipart form")
		return
	}
	kind := r.FormValue("kind")
	if kind == "" {
		kind = "asset"
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "file required")
		return
	}
	defer file.Close()

	ct := header.Header.Get("Content-Type")
	url, err := h.site.SaveAsset(kind, file, ct, header.Size)
	if err != nil {
		if err == siteconfig.ErrInvalidAsset {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "site_settings.asset_upload", nil, "api_key", map[string]any{"kind": kind})
	writeJSON(w, http.StatusOK, map[string]string{"url": url})
}

func (h *AdminHandler) UploadSiteDownload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxSiteDownloadBytes+4096)
	// Spill large files to disk; do not buffer the whole upload in memory.
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "invalid multipart form (max 200 MiB)")
		return
	}
	platform := r.FormValue("platform")
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "file required")
		return
	}
	defer file.Close()

	ct := header.Header.Get("Content-Type")
	platform = siteconfig.SanitizeDownloadPlatform(platform)
	prev := ""
	if d, ok := h.site.Load(r.Context()).Downloads[platform]; ok {
		prev = siteconfig.StorageNameFromDownloadURL(d.URL)
	}
	url, err := h.site.SaveDownload(platform, file, ct, header.Size, header.Filename, prev)
	if err != nil {
		if err == siteconfig.ErrInvalidDownload {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "site_settings.download_upload", nil, "api_key", map[string]any{"platform": platform})
	writeJSON(w, http.StatusOK, map[string]string{"url": url})
}

const maxSiteAssetForm = 1 << 20 + 4096

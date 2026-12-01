package handler

import (
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"telegram-drive/v2/api/internal/siteconfig"

	"github.com/go-chi/chi/v5"
)

type SiteHandler struct {
	site *siteconfig.Service
}

func NewSiteHandler(site *siteconfig.Service) *SiteHandler {
	return &SiteHandler{site: site}
}

func (h *SiteHandler) PublicConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, h.site.Public(r.Context()))
}

func (h *SiteHandler) ServeAsset(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(chi.URLParam(r, "file"))
	if name == "" || name == "." || strings.Contains(name, "..") {
		http.NotFound(w, r)
		return
	}
	path := filepath.Join(h.site.AssetDir(), name)
	if _, err := os.Stat(path); err != nil {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, path)
}

func (h *SiteHandler) ServeDownload(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(chi.URLParam(r, "file"))
	if unescaped, err := url.PathUnescape(name); err == nil {
		name = filepath.Base(unescaped)
	}
	if name == "" || name == "." || strings.Contains(name, "..") {
		http.NotFound(w, r)
		return
	}
	path := filepath.Join(h.site.DownloadDir(), name)
	if _, err := os.Stat(path); err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Disposition", "attachment; filename=\""+name+"\"")
	http.ServeFile(w, r, path)
}

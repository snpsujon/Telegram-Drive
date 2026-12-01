package config

import (
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Host                  string
	Port                  int
	DatabaseURL           string
	RedisURL              string
	JWTSecret             string
	SessionEncryptionKey  string
	WebAppURL             string
	APIPublicURL          string
	GoogleClientID        string
	GoogleClientSecret    string
	FirebaseProjectID     string
	SkipEmailVerification bool
	CORSOrigins           []string
}

func Load() Config {
	_ = godotenv.Load()
	_ = godotenv.Load("../.env")
	_ = godotenv.Load("../../.env")

	port := 8080
	if p := os.Getenv("API_PORT"); p != "" {
		if n, err := strconv.Atoi(p); err == nil {
			port = n
		}
	}

	host := os.Getenv("API_HOST")
	if host == "" {
		host = "0.0.0.0"
	}

	cors := []string{
		"http://localhost:3000",
		"http://127.0.0.1:3000",
		// v2 desktop (Tauri dev server + production WebView origin)
		"http://localhost:1420",
		"http://127.0.0.1:1420",
		"https://tauri.localhost",
		"http://tauri.localhost",
	}
	if extra := os.Getenv("CORS_ORIGINS"); extra != "" {
		for _, o := range strings.Split(extra, ",") {
			o = strings.TrimSpace(o)
			if o != "" {
				cors = append(cors, o)
			}
		}
	}

	webApp := os.Getenv("WEB_APP_URL")
	if webApp == "" {
		webApp = os.Getenv("NEXT_PUBLIC_APP_URL")
	}
	if webApp == "" {
		webApp = "http://localhost:3000"
	}

	return Config{
		Host:                  host,
		Port:                  port,
		DatabaseURL:           os.Getenv("DATABASE_URL"),
		RedisURL:              os.Getenv("REDIS_URL"),
		JWTSecret:             os.Getenv("JWT_SECRET"),
		SessionEncryptionKey:  os.Getenv("SESSION_ENCRYPTION_KEY"),
		WebAppURL:             webApp,
		APIPublicURL:          firstNonEmpty(os.Getenv("API_PUBLIC_URL"), os.Getenv("NEXT_PUBLIC_API_URL"), "http://127.0.0.1:"+strconv.Itoa(port)),
		GoogleClientID:        os.Getenv("GOOGLE_CLIENT_ID"),
		GoogleClientSecret:    os.Getenv("GOOGLE_CLIENT_SECRET"),
		FirebaseProjectID:     os.Getenv("FIREBASE_PROJECT_ID"),
		SkipEmailVerification: os.Getenv("SKIP_EMAIL_VERIFICATION") == "true",
		CORSOrigins:           cors,
	}
}

func (c Config) Addr() string {
	return c.Host + ":" + strconv.Itoa(c.Port)
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

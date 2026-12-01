package main

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/billing"
	"telegram-drive/v2/api/internal/config"
	"telegram-drive/v2/api/internal/crypto"
	"telegram-drive/v2/api/internal/handler"
	"telegram-drive/v2/api/internal/mail"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/oauth"
	"telegram-drive/v2/api/internal/payment"
	"telegram-drive/v2/api/internal/push"
	"telegram-drive/v2/api/internal/siteconfig"
	"telegram-drive/v2/api/internal/store"
	"telegram-drive/v2/api/internal/telegram"
	"telegram-drive/v2/api/internal/transfer"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func main() {
	cfg := config.Load()

	if cfg.DatabaseURL == "" {
		log.Fatal("DATABASE_URL is required")
	}
	if cfg.JWTSecret == "" {
		log.Fatal("JWT_SECRET is required (set in v2/.env)")
	}
	sessionKey, sessErr := crypto.KeyFromHex(cfg.SessionEncryptionKey)
	if sessErr != nil {
		log.Fatalf("SESSION_ENCRYPTION_KEY: %v", sessErr)
	}

	ctx := context.Background()
	db, err := store.NewPostgres(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("database: %v", err)
	}
	defer db.Close()

	if err := store.RunMigrations(ctx, db); err != nil {
		log.Fatalf("migrations: %v", err)
	}
	log.Println("database: connected, migrations applied")

	systemSettings := store.NewSystemSettingsRepository(db)
	_ = systemSettings.EnsureKey(ctx, store.SettingsKeySMTP, false)
	_ = systemSettings.EnsureKey(ctx, store.SettingsKeyGoogleOAuth, false)
	_ = systemSettings.EnsureKey(ctx, store.SettingsKeyEmailVerification, true)
	_ = systemSettings.EnsureKey(ctx, store.SettingsKeySite, true)

	users := store.NewUserRepository(db)
	sessions := store.NewSessionRepository(db)
	emailTokens := store.NewEmailTokenRepository(db)
	shares := store.NewShareLinkRepository(db)
	activity := store.NewActivityRepository(db)
	pushDevices := store.NewPushDeviceRepository(db)
	teams := store.NewTeamRepository(db)
	tgAccounts := store.NewTelegramAccountRepository(db)
	subscriptionPlans := store.NewSubscriptionPlanRepository(db)
	billingSvc := billing.NewService(subscriptionPlans, users)
	tokens := auth.NewTokenService(cfg.JWTSecret)
	mailer := mail.NewService(systemSettings, sessionKey)
	googleOAuth := oauth.NewGoogle(systemSettings, sessionKey)
	siteSvc := siteconfig.NewService(systemSettings, sessionKey, cfg.APIPublicURL)
	pushSvc := push.NewService(ctx, pushDevices, cfg.FirebaseProjectID)
	siteHandler := handler.NewSiteHandler(siteSvc)

	health := handler.NewHealth(db)
	authHandler := handler.NewAuthHandler(
		users, sessions, emailTokens, teams, tokens, billingSvc, mailer, googleOAuth, siteSvc, systemSettings,
		cfg.WebAppURL, cfg.APIPublicURL, cfg.SkipEmailVerification, sessionKey,
	)
	tgHandler := handler.NewTelegramAccountHandler(tgAccounts, users, billingSvc)
	linker := telegram.NewLinkService(tgAccounts, sessionKey)
	linkHandler := handler.NewTelegramLinkHandler(linker, tgAccounts)
	transferHub := transfer.NewHubWithRedis(cfg.RedisURL)
	driveSvc := telegram.NewDriveService(tgAccounts, sessionKey, transferHub)
	driveHandler := handler.NewDriveHandler(driveSvc, transferHub, users, activity, billingSvc, shares, pushSvc, cfg.WebAppURL)
	hubHandler := handler.NewHubHandler(driveSvc, tgAccounts, users, activity, billingSvc)
	pushHandler := handler.NewPushHandler(pushDevices, pushSvc)
	shareHandler := handler.NewShareHandler(shares, driveSvc)
	teamHandler := handler.NewTeamHandler(teams, users, mailer, cfg.WebAppURL)
	mediaHandler := handler.NewMediaHandler(driveSvc, tokens)

	paymentGateways := store.NewPaymentGatewayRepository(db)
	payEnv := payment.LoadEnvConfig()
	if merged, err := paymentGateways.MergeEnvFromDB(ctx, payEnv, sessionKey); err != nil {
		log.Printf("payment: db config merge: %v (using env only)", err)
	} else {
		payEnv = merged
	}
	payRegistry := payment.NewRegistry(payEnv)
	_ = paymentGateways.SyncConfigured(ctx, payRegistry.ConfiguredIDs())
	adminAudit := store.NewAdminAuditRepository(db)
	adminHandler := handler.NewAdminHandler(
		paymentGateways, subscriptionPlans, users, adminAudit, billingSvc, payRegistry, tokens, mailer, googleOAuth, siteSvc, systemSettings, cfg.APIPublicURL, sessionKey,
	)
	authRequired := middleware.RequireAuthWithUser(tokens, users)
	billingHandler := handler.NewBillingHandler(paymentGateways, subscriptionPlans, users, billingSvc, payRegistry, sessionKey)

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(chimw.Timeout(35 * time.Minute))

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-Admin-Key", "X-Client"},
		ExposedHeaders:   []string{"Content-Disposition"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/health", health.ServeHTTP)
	r.Get("/site/config", siteHandler.PublicConfig)
	r.Get("/site/assets/{file}", siteHandler.ServeAsset)
	r.Get("/site/downloads/{file}", siteHandler.ServeDownload)

	r.Get("/swagger/openapi.yaml", handler.ServeOpenAPISpec)
	r.Get("/swagger", handler.ServeSwaggerUI)
	r.Get("/swagger/", handler.ServeSwaggerUI)

	r.Route("/auth", func(r chi.Router) {
		r.Post("/register", authHandler.Register)
		r.Post("/login", authHandler.Login)
		r.Post("/refresh", authHandler.Refresh)
		r.Post("/logout", authHandler.Logout)
		r.Get("/verify-email", authHandler.VerifyEmail)
		r.Post("/resend-verification", authHandler.ResendVerification)
		r.Post("/forgot-password", authHandler.ForgotPassword)
		r.Post("/reset-password", authHandler.ResetPassword)
		r.Get("/google/enabled", authHandler.GoogleEnabled)
		r.Get("/google", authHandler.GoogleStart)
		r.Get("/google/callback", authHandler.GoogleCallback)
		r.With(authRequired).Get("/me", authHandler.Me)
		r.With(authRequired).Patch("/me", authHandler.PatchMe)
		r.With(authRequired).Post("/change-password", authHandler.ChangePassword)
		r.With(authRequired).Get("/sessions", authHandler.ListSessions)
		r.With(authRequired).Delete("/sessions/{id}", authHandler.RevokeSession)
		r.With(authRequired).Get("/usage", authHandler.Usage)
		r.With(authRequired).Post("/totp/setup", authHandler.TOTPSetup)
		r.With(authRequired).Post("/totp/confirm", authHandler.TOTPConfirm)
		r.With(authRequired).Post("/totp/disable", authHandler.TOTPDisable)
	})

	r.With(authRequired).Get("/me/usage", authHandler.Usage)

	r.Route("/me/hub", func(r chi.Router) {
		r.Use(authRequired)
		r.Get("/dashboard", hubHandler.Dashboard)
		r.Get("/search", hubHandler.UnifiedSearch)
		r.Get("/recent", hubHandler.RecentFiles)
		r.Get("/transfers", hubHandler.TransferHistory)
	})

	r.Route("/me/push", func(r chi.Router) {
		r.Use(authRequired)
		r.Get("/", pushHandler.Status)
		r.Post("/devices", pushHandler.Register)
		r.Delete("/devices", pushHandler.Delete)
	})

	r.Route("/tg-accounts", func(r chi.Router) {
		r.Use(authRequired)
		r.Get("/", tgHandler.List)
		r.Post("/", tgHandler.Create)
		r.Patch("/{id}", tgHandler.Patch)
		r.Delete("/{id}", tgHandler.Delete)
		r.Route("/{id}/link", func(r chi.Router) {
			r.Post("/relink", linkHandler.Relink)
			r.Post("/code", linkHandler.RequestCode)
			r.Post("/sign-in", linkHandler.SignIn)
			r.Post("/password", linkHandler.Password)
		})
		r.Get("/{id}/folders", driveHandler.ListFolders)
		r.Post("/{id}/folders", driveHandler.CreateFolder)
		r.Delete("/{id}/folders/{folderId}", driveHandler.DeleteFolder)
		r.Get("/{id}/files", driveHandler.ListFiles)
		r.Post("/{id}/files", driveHandler.UploadFile)
		r.Get("/{id}/files/{messageId}/download", driveHandler.DownloadFile)
		r.Delete("/{id}/files/{messageId}", driveHandler.DeleteFile)
		r.Post("/{id}/files/move", driveHandler.MoveFiles)
		r.Get("/{id}/search", driveHandler.SearchFiles)
		r.Post("/{id}/files/{messageId}/share", driveHandler.CreateShareLink)
		r.Get("/{id}/transfers/events", driveHandler.TransferEvents)
		r.Post("/{id}/files/{messageId}/stream-token", mediaHandler.IssueStreamToken)
		r.Get("/{id}/files/{messageId}/thumbnail", mediaHandler.Thumbnail)
		r.Get("/{id}/files/{messageId}/preview", mediaHandler.Preview)
	})

	// Stream uses ?token= (no Bearer) for <video src> / pdf.js
	r.Get("/tg-accounts/{id}/files/{messageId}/stream", mediaHandler.Stream)

	r.Route("/billing", func(r chi.Router) {
		r.Get("/plans", billingHandler.ListPlans)
		r.Get("/gateways", billingHandler.ListActiveGateways)
		r.With(authRequired).Post("/checkout", billingHandler.CreateCheckout)
		r.Post("/webhooks/stripe", billingHandler.StripeWebhook)
	})

	r.Get("/share/{token}", shareHandler.PublicInfo)
	r.Get("/share/{token}/download", shareHandler.PublicDownload)
	r.Post("/share/{token}/download", shareHandler.PublicDownload)

	r.With(authRequired).Get("/shares", driveHandler.ListShareLinks)
	r.With(authRequired).Delete("/shares/{shareId}", driveHandler.DeleteShareLink)

	r.Route("/teams", func(r chi.Router) {
		r.Use(authRequired)
		r.Get("/", teamHandler.List)
		r.Post("/", teamHandler.Create)
		r.Get("/{id}/members", teamHandler.Members)
		r.Post("/{id}/invite", teamHandler.Invite)
	})

	r.Route("/admin", func(r chi.Router) {
		r.Use(middleware.RequireAdminKey)
		r.Get("/overview", adminHandler.Overview)
		r.Get("/gateways", adminHandler.ListGateways)
		r.Post("/gateways/sync", adminHandler.SyncGateways)
		r.Get("/gateways/{id}/config", adminHandler.GetGatewayConfig)
		r.Put("/gateways/{id}/config", adminHandler.PutGatewayConfig)
		r.Patch("/gateways/{id}", adminHandler.PatchGateway)
		r.Get("/checkouts", adminHandler.ListCheckouts)
		r.Get("/plans", adminHandler.ListPlans)
		r.Post("/plans", adminHandler.CreatePlan)
		r.Put("/plans/{slug}", adminHandler.UpdatePlan)
		r.Delete("/plans/{slug}", adminHandler.DeletePlan)
		r.Get("/users", adminHandler.ListUsers)
		r.Get("/users/{id}", adminHandler.GetUser)
		r.Patch("/users/{id}", adminHandler.PatchUser)
		r.Post("/users/{id}/impersonate", adminHandler.ImpersonateUser)
		r.Get("/audit", adminHandler.ListAudit)
		r.Get("/smtp/config", adminHandler.GetSMTPConfig)
		r.Put("/smtp/config", adminHandler.PutSMTPConfig)
		r.Patch("/smtp", adminHandler.PatchSMTP)
		r.Post("/smtp/test", adminHandler.TestSMTP)
		r.Get("/oauth/google/config", adminHandler.GetGoogleOAuthConfig)
		r.Put("/oauth/google/config", adminHandler.PutGoogleOAuthConfig)
		r.Patch("/oauth/google", adminHandler.PatchGoogleOAuth)
		r.Get("/auth/email-verification", adminHandler.GetEmailVerification)
		r.Patch("/auth/email-verification", adminHandler.PatchEmailVerification)
		r.Get("/site/config", adminHandler.GetSiteConfig)
		r.Put("/site/config", adminHandler.PutSiteConfig)
		r.Post("/site/assets", adminHandler.UploadSiteAsset)
		r.Post("/site/downloads", adminHandler.UploadSiteDownload)
	})

	srv := &http.Server{
		Addr:         cfg.Addr(),
		Handler:      r,
		ReadTimeout:  5 * time.Minute,
		WriteTimeout: 35 * time.Minute,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		log.Printf("api listening on %s", cfg.Addr())
		log.Printf("swagger ui: http://127.0.0.1:%d/swagger/", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			if errors.Is(err, net.ErrClosed) {
				log.Fatalf("server: %v", err)
			}
			var opErr *net.OpError
			if errors.As(err, &opErr) && opErr.Op == "listen" {
				log.Fatalf("server: port %d already in use — stop the other API process or set API_PORT in v2/.env", cfg.Port)
			}
			log.Fatalf("server: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Fatalf("shutdown: %v", err)
	}
	log.Println("api stopped")
}

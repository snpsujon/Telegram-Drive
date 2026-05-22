package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/config"
	"telegram-drive/v2/api/internal/crypto"
	"telegram-drive/v2/api/internal/billing"
	"telegram-drive/v2/api/internal/handler"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/payment"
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

	users := store.NewUserRepository(db)
	sessions := store.NewSessionRepository(db)
	tgAccounts := store.NewTelegramAccountRepository(db)
	subscriptionPlans := store.NewSubscriptionPlanRepository(db)
	billingSvc := billing.NewService(subscriptionPlans, users)
	tokens := auth.NewTokenService(cfg.JWTSecret)

	health := handler.NewHealth(db)
	authHandler := handler.NewAuthHandler(users, sessions, tokens, billingSvc)
	tgHandler := handler.NewTelegramAccountHandler(tgAccounts, users, billingSvc)
	linker := telegram.NewLinkService(tgAccounts, sessionKey)
	linkHandler := handler.NewTelegramLinkHandler(linker, tgAccounts)
	transferHub := transfer.NewHub()
	driveSvc := telegram.NewDriveService(tgAccounts, sessionKey, transferHub)
	driveHandler := handler.NewDriveHandler(driveSvc, transferHub)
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
		paymentGateways, subscriptionPlans, users, adminAudit, billingSvc, payRegistry, tokens, sessionKey,
	)
	authRequired := middleware.RequireAuthWithUser(tokens, users)
	billingHandler := handler.NewBillingHandler(paymentGateways, subscriptionPlans, billingSvc, payRegistry)

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(chimw.Timeout(35 * time.Minute))

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-Admin-Key"},
		ExposedHeaders:     []string{"Content-Disposition"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/health", health.ServeHTTP)

	r.Get("/swagger/openapi.yaml", handler.ServeOpenAPISpec)
	r.Get("/swagger", handler.ServeSwaggerUI)
	r.Get("/swagger/", handler.ServeSwaggerUI)

	r.Route("/auth", func(r chi.Router) {
		r.Post("/register", authHandler.Register)
		r.Post("/login", authHandler.Login)
		r.Post("/refresh", authHandler.Refresh)
		r.Post("/logout", authHandler.Logout)
		r.With(authRequired).Get("/me", authHandler.Me)
		r.With(authRequired).Patch("/me", authHandler.PatchMe)
		r.With(authRequired).Post("/change-password", authHandler.ChangePassword)
	})

	r.Route("/tg-accounts", func(r chi.Router) {
		r.Use(authRequired)
		r.Get("/", tgHandler.List)
		r.Post("/", tgHandler.Create)
		r.Patch("/{id}", tgHandler.Patch)
		r.Delete("/{id}", tgHandler.Delete)
		r.Route("/{id}/link", func(r chi.Router) {
			r.Post("/code", linkHandler.RequestCode)
			r.Post("/sign-in", linkHandler.SignIn)
			r.Post("/password", linkHandler.Password)
		})
		r.Get("/{id}/folders", driveHandler.ListFolders)
		r.Post("/{id}/folders", driveHandler.CreateFolder)
		r.Get("/{id}/files", driveHandler.ListFiles)
		r.Post("/{id}/files", driveHandler.UploadFile)
		r.Get("/{id}/files/{messageId}/download", driveHandler.DownloadFile)
		r.Delete("/{id}/files/{messageId}", driveHandler.DeleteFile)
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

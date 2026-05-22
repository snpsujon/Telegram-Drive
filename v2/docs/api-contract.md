# Telegram Drive Cloud — API Contract

OpenAPI **3.0.3** specification for the implemented v2 HTTP API (Steps 1–8).

| Resource | URL |
|----------|-----|
| Interactive docs | http://localhost:8080/swagger/ |
| Live spec (same content) | http://localhost:8080/swagger/openapi.yaml |
| Source of truth (embedded in server) | `v2/api/internal/handler/spec/openapi.yaml` |

## Conventions

- **Base URL (dev):** `http://localhost:8080` — set `NEXT_PUBLIC_API_URL` in the web app.
- **Auth:** `POST /auth/register` or `POST /auth/login` → use `Authorization: Bearer <access_token>` on protected routes.
- **Telegram scope:** All `/tg-accounts/{id}/...` routes require the account UUID to belong to the authenticated app user.
- **folder_id query:** Omit or leave empty for **Saved Messages**; use the channel id from `GET .../folders` for `[TD]` folders.
- **Transfers:** Upload/download send progress on `GET .../transfers/events?transfer_id=` (SSE). Open that stream before starting the transfer.
- **Media stream:** Call `POST .../stream-token` (Bearer), then use returned `stream_url` in `<video>` / PDF.js — **no separate port** (fixes v1 hardcoded `14200`).
- **Account limits:** `free=1`, `pro=5`, `team=20` per [DECISIONS.md](./DECISIONS.md); `403` + `code: ACCOUNT_LIMIT` when exceeded. Dev override: `DEV_MAX_TG_ACCOUNTS` in `v2/.env`.

## Route index

| Method | Path | Auth |
|--------|------|------|
| GET | `/health` | — |
| POST | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | — |
| GET | `/auth/me` | Bearer |
| GET, POST | `/tg-accounts` | Bearer |
| DELETE | `/tg-accounts/{id}` | Bearer |
| POST | `/tg-accounts/{id}/link/code`, `.../sign-in`, `.../password` | Bearer |
| GET | `/tg-accounts/{id}/folders` | Bearer |
| GET, POST | `/tg-accounts/{id}/files` | Bearer |
| GET | `/tg-accounts/{id}/files/{messageId}/download` | Bearer |
| DELETE | `/tg-accounts/{id}/files/{messageId}` | Bearer |
| GET | `/tg-accounts/{id}/transfers/events` | Bearer (SSE) |
| POST | `/tg-accounts/{id}/files/{messageId}/stream-token` | Bearer |
| GET | `/tg-accounts/{id}/files/{messageId}/stream` | `?token=` only |
| GET | `/tg-accounts/{id}/files/{messageId}/thumbnail`, `.../preview` | Bearer or `?token=` |

---

## OpenAPI 3.0.3 document

```yaml
openapi: 3.0.3
info:
  title: Telegram Drive Cloud API
  description: |
    v2 SaaS API for Telegram Drive Cloud.

    **Auth:** Register or login to get `access_token` and `refresh_token`.
    Use `Authorization: Bearer <access_token>` for protected routes.

    **Telegram:** Add a `telegram_accounts` row (metadata), then use `/link/*` to connect via gotd.
  version: 0.1.0
  contact:
    name: Telegram Drive v2

servers:
  - url: http://localhost:8080
    description: Local development

tags:
  - name: health
    description: Service health
  - name: auth
    description: SaaS user authentication
  - name: telegram-accounts
    description: Linked Telegram accounts (metadata + link flow)
  - name: drive
    description: Folders, files, upload/download, transfers
  - name: media
    description: Stream tokens, previews, thumbnails

paths:
  /health:
    get:
      tags: [health]
      summary: Health check
      operationId: getHealth
      responses:
        "200":
          description: Service healthy
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/HealthResponse"
        "503":
          description: Degraded (e.g. database unreachable)
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/HealthResponse"

  /auth/register:
    post:
      tags: [auth]
      summary: Register app user
      operationId: register
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/CredentialsRequest"
      responses:
        "200":
          description: Registered and tokens issued
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/TokenResponse"
        "400":
          $ref: "#/components/responses/BadRequest"
        "409":
          description: Email already registered
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"

  /auth/login:
    post:
      tags: [auth]
      summary: Login
      operationId: login
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/CredentialsRequest"
      responses:
        "200":
          description: Tokens issued
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/TokenResponse"
        "400":
          $ref: "#/components/responses/BadRequest"
        "401":
          $ref: "#/components/responses/Unauthorized"

  /auth/refresh:
    post:
      tags: [auth]
      summary: Refresh access token
      operationId: refresh
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/RefreshRequest"
      responses:
        "200":
          description: New tokens
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/TokenResponse"
        "401":
          $ref: "#/components/responses/Unauthorized"

  /auth/logout:
    post:
      tags: [auth]
      summary: Logout (revoke refresh session)
      operationId: logout
      requestBody:
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/LogoutRequest"
      responses:
        "204":
          description: Logged out

  /auth/me:
    get:
      tags: [auth]
      summary: Current app user
      operationId: getMe
      security:
        - BearerAuth: []
      responses:
        "200":
          description: User profile
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/UserResponse"
        "401":
          $ref: "#/components/responses/Unauthorized"

  /tg-accounts:
    get:
      tags: [telegram-accounts]
      summary: List linked Telegram accounts
      operationId: listTelegramAccounts
      security:
        - BearerAuth: []
      responses:
        "200":
          description: Account list
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/TelegramAccountListResponse"
        "401":
          $ref: "#/components/responses/Unauthorized"
    post:
      tags: [telegram-accounts]
      summary: Add Telegram account metadata (pending link)
      operationId: createTelegramAccount
      security:
        - BearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/CreateTelegramAccountRequest"
      responses:
        "201":
          description: Created
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/TelegramAccountResponse"
        "400":
          $ref: "#/components/responses/BadRequest"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "403":
          description: Account limit reached
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"
              example:
                error: "account limit reached (free tier: 1 Telegram account(s))"
                code: ACCOUNT_LIMIT

  /tg-accounts/{id}:
    delete:
      tags: [telegram-accounts]
      summary: Remove Telegram account
      operationId: deleteTelegramAccount
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
      responses:
        "204":
          description: Deleted
        "401":
          $ref: "#/components/responses/Unauthorized"
        "404":
          $ref: "#/components/responses/NotFound"

  /tg-accounts/{id}/link/code:
    post:
      tags: [telegram-accounts]
      summary: Request Telegram login code
      operationId: linkRequestCode
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/LinkPhoneRequest"
      responses:
        "200":
          description: Code sent
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/LinkStepResponse"
        "400":
          $ref: "#/components/responses/BadRequest"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "404":
          $ref: "#/components/responses/NotFound"
        "409":
          description: Already linked
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"
        "429":
          description: Telegram rate limit (FLOOD_WAIT)
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"
        "502":
          description: Telegram API error
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"

  /tg-accounts/{id}/link/sign-in:
    post:
      tags: [telegram-accounts]
      summary: Sign in with verification code
      operationId: linkSignIn
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/LinkCodeRequest"
      responses:
        "200":
          description: Signed in or 2FA required
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/LinkFlowResult"
        "400":
          $ref: "#/components/responses/BadRequest"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "404":
          $ref: "#/components/responses/NotFound"
        "502":
          description: Telegram API error
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"

  /tg-accounts/{id}/link/password:
    post:
      tags: [telegram-accounts]
      summary: Submit 2FA cloud password
      operationId: linkPassword
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/LinkPasswordRequest"
      responses:
        "200":
          description: Linked successfully
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/LinkFlowResult"
        "400":
          $ref: "#/components/responses/BadRequest"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "404":
          $ref: "#/components/responses/NotFound"
        "502":
          description: Telegram API error
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"

  /tg-accounts/{id}/folders:
    get:
      tags: [drive]
      summary: List drive folders (Saved Messages + [TD] channels)
      operationId: listDriveFolders
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
      responses:
        "200":
          description: Folder list
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/DriveFolderListResponse"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "404":
          $ref: "#/components/responses/NotFound"
        "409":
          description: Account not linked
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"
        "502":
          description: Telegram API error
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"

  /tg-accounts/{id}/files:
    get:
      tags: [drive]
      summary: List files in a folder
      operationId: listDriveFiles
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: folder_id
          in: query
          required: false
          description: Channel ID for a [TD] folder; omit for Saved Messages
          schema:
            type: integer
            format: int64
      responses:
        "200":
          description: File list (up to 300 per folder)
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/DriveFileListResponse"
        "400":
          $ref: "#/components/responses/BadRequest"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "404":
          $ref: "#/components/responses/NotFound"
        "409":
          description: Account not linked
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"
        "502":
          description: Telegram API error
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ErrorResponse"
    post:
      tags: [drive]
      summary: Upload a file (multipart)
      operationId: uploadDriveFile
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [file, transfer_id]
              properties:
                file:
                  type: string
                  format: binary
                transfer_id:
                  type: string
                folder_id:
                  type: integer
                  format: int64
      responses:
        "200":
          description: Upload complete
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/UploadFileResponse"
        "413":
          description: File too large
        "401":
          $ref: "#/components/responses/Unauthorized"
        "409":
          description: Account not linked

  /tg-accounts/{id}/files/{messageId}/download:
    get:
      tags: [drive]
      summary: Download file attachment
      operationId: downloadDriveFile
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: messageId
          in: path
          required: true
          schema:
            type: integer
            format: int64
        - name: transfer_id
          in: query
          required: true
          schema:
            type: string
        - name: folder_id
          in: query
          schema:
            type: integer
            format: int64
      responses:
        "200":
          description: File stream
          content:
            application/octet-stream:
              schema:
                type: string
                format: binary

  /tg-accounts/{id}/files/{messageId}:
    delete:
      tags: [drive]
      summary: Delete file message
      operationId: deleteDriveFile
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: messageId
          in: path
          required: true
          schema:
            type: integer
            format: int64
        - name: folder_id
          in: query
          schema:
            type: integer
            format: int64
      responses:
        "200":
          description: Deleted
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/DeleteFileResponse"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "404":
          $ref: "#/components/responses/NotFound"
        "502":
          description: Telegram API error

  /tg-accounts/{id}/transfers/events:
    get:
      tags: [drive]
      summary: SSE transfer progress
      operationId: transferEvents
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: transfer_id
          in: query
          required: true
          schema:
            type: string
      responses:
        "200":
          description: text/event-stream
          content:
            text/event-stream:
              schema:
                type: string

  /tg-accounts/{id}/files/{messageId}/stream-token:
    post:
      tags: [media]
      summary: Issue short-lived stream URL (API host, no separate port)
      operationId: issueStreamToken
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: messageId
          in: path
          required: true
          schema:
            type: integer
            format: int64
        - name: folder_id
          in: query
          schema:
            type: integer
            format: int64
      responses:
        "200":
          description: Token and full stream URL
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/StreamTokenResponse"
        "401":
          $ref: "#/components/responses/Unauthorized"
        "409":
          description: Account not linked

  /tg-accounts/{id}/files/{messageId}/stream:
    get:
      tags: [media]
      summary: Stream media (video/audio/PDF); use token from stream-token
      operationId: streamDriveFile
      description: |
        Does not use Bearer auth. Pass `token` query param from `POST .../stream-token`.
        Supports `Range` header (206 Partial Content) when file size is known.
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: messageId
          in: path
          required: true
          schema:
            type: integer
            format: int64
        - name: token
          in: query
          required: true
          schema:
            type: string
        - name: folder_id
          in: query
          description: Must match token claims if set at issue time
          schema:
            type: integer
            format: int64
      responses:
        "200":
          description: Full file stream
          content:
            application/octet-stream:
              schema:
                type: string
                format: binary
        "206":
          description: Partial content (Range request)
        "403":
          description: Invalid or missing stream token

  /tg-accounts/{id}/files/{messageId}/thumbnail:
    get:
      tags: [media]
      summary: Thumbnail image for grid cards
      operationId: getDriveThumbnail
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: messageId
          in: path
          required: true
          schema:
            type: integer
            format: int64
        - name: folder_id
          in: query
          schema:
            type: integer
            format: int64
        - name: token
          in: query
          description: Optional; same media token as stream
          schema:
            type: string
      responses:
        "200":
          description: Image bytes
          content:
            image/jpeg:
              schema:
                type: string
                format: binary
            image/png:
              schema:
                type: string
                format: binary
        "404":
          $ref: "#/components/responses/NotFound"

  /tg-accounts/{id}/files/{messageId}/preview:
    get:
      tags: [media]
      summary: Image preview (up to 5 MiB)
      operationId: getDrivePreview
      security:
        - BearerAuth: []
      parameters:
        - $ref: "#/components/parameters/AccountId"
        - name: messageId
          in: path
          required: true
          schema:
            type: integer
            format: int64
        - name: folder_id
          in: query
          schema:
            type: integer
            format: int64
        - name: token
          in: query
          schema:
            type: string
      responses:
        "200":
          description: Image bytes
          content:
            image/jpeg:
              schema:
                type: string
                format: binary
        "404":
          $ref: "#/components/responses/NotFound"

components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
      description: Access token from /auth/login or /auth/register

  parameters:
    AccountId:
      name: id
      in: path
      required: true
      schema:
        type: string
        format: uuid
      description: Telegram account UUID

  responses:
    BadRequest:
      description: Invalid request
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"
    Unauthorized:
      description: Missing or invalid token
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"
    NotFound:
      description: Resource not found
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"

  schemas:
    ErrorResponse:
      type: object
      properties:
        error:
          type: string
        code:
          type: string
          description: Machine-readable code (e.g. ACCOUNT_LIMIT)
      required: [error]

    HealthResponse:
      type: object
      properties:
        status:
          type: string
          example: ok
        service:
          type: string
          example: telegram-drive-api
        version:
          type: string
          example: "0.1.0"
        database:
          type: string
          enum: [connected, unreachable, not_configured]
      required: [status, service, version]

    CredentialsRequest:
      type: object
      properties:
        email:
          type: string
          format: email
        password:
          type: string
          minLength: 8
      required: [email, password]

    RefreshRequest:
      type: object
      properties:
        refresh_token:
          type: string
      required: [refresh_token]

    LogoutRequest:
      type: object
      properties:
        refresh_token:
          type: string

    TokenResponse:
      type: object
      properties:
        access_token:
          type: string
        refresh_token:
          type: string
        expires_at:
          type: string
          format: date-time
        token_type:
          type: string
          example: Bearer
      required: [access_token, refresh_token, expires_at, token_type]

    UserResponse:
      type: object
      properties:
        id:
          type: string
          format: uuid
        email:
          type: string
          format: email
        plan:
          type: string
          enum: [free, pro, team]
        account_limit:
          type: integer
          description: Max Telegram accounts for this plan
      required: [id, email, plan, account_limit]

    TelegramAccountStatus:
      type: string
      enum: [pending, linked, error]

    TelegramAccountResponse:
      type: object
      properties:
        id:
          type: string
          format: uuid
        label:
          type: string
        phone:
          type: string
        api_id:
          type: integer
          format: int64
        status:
          $ref: "#/components/schemas/TelegramAccountStatus"
        status_message:
          type: string
        created_at:
          type: string
          format: date-time
      required: [id, label, api_id, status, created_at]

    TelegramAccountListResponse:
      type: object
      properties:
        accounts:
          type: array
          items:
            $ref: "#/components/schemas/TelegramAccountResponse"
        plan:
          type: string
          enum: [free, pro, team]
        account_limit:
          type: integer
        account_count:
          type: integer
      required: [accounts, plan, account_limit, account_count]

    CreateTelegramAccountRequest:
      type: object
      properties:
        label:
          type: string
          maxLength: 120
        phone:
          type: string
        api_id:
          type: integer
          format: int64
        api_hash:
          type: string
          minLength: 16
      required: [label, api_id, api_hash]

    LinkPhoneRequest:
      type: object
      properties:
        phone:
          type: string
          example: "+1234567890"
      required: [phone]

    LinkCodeRequest:
      type: object
      properties:
        code:
          type: string
      required: [code]

    LinkPasswordRequest:
      type: object
      properties:
        password:
          type: string
      required: [password]

    LinkStepResponse:
      type: object
      properties:
        success:
          type: boolean
        next_step:
          type: string
          example: code
        message:
          type: string
          example: code_sent

    LinkFlowResult:
      type: object
      properties:
        success:
          type: boolean
        next_step:
          type: string
          enum: [password, linked]
        message:
          type: string

    DriveFolder:
      type: object
      properties:
        id:
          type: integer
          format: int64
          nullable: true
          description: null = Saved Messages
        name:
          type: string
        parent_id:
          type: integer
          format: int64
          nullable: true
      required: [id, name]

    DriveFolderListResponse:
      type: object
      properties:
        folders:
          type: array
          items:
            $ref: "#/components/schemas/DriveFolder"
      required: [folders]

    DriveFile:
      type: object
      properties:
        id:
          type: integer
          format: int64
        folder_id:
          type: integer
          format: int64
          nullable: true
        name:
          type: string
        size:
          type: integer
          format: int64
        mime_type:
          type: string
        file_ext:
          type: string
        created_at:
          type: string
          format: date-time
        icon_type:
          type: string
      required: [id, name, size, created_at, icon_type]

    DriveFileListResponse:
      type: object
      properties:
        files:
          type: array
          items:
            $ref: "#/components/schemas/DriveFile"
      required: [files]

    StreamTokenResponse:
      type: object
      properties:
        token:
          type: string
        stream_url:
          type: string
          description: Full URL on API host; use in video/audio/PDF.js
        expires_at:
          type: string
          format: date-time
      required: [token, stream_url, expires_at]

    UploadFileResponse:
      type: object
      properties:
        success:
          type: boolean
        transfer_id:
          type: string
        name:
          type: string
      required: [success, transfer_id, name]

    DeleteFileResponse:
      type: object
      properties:
        success:
          type: boolean
      required: [success]

    TransferProgressEvent:
      type: object
      description: SSE event data (event name `progress`)
      properties:
        id:
          type: string
        percent:
          type: integer
        kind:
          type: string
          enum: [upload, download]
        status:
          type: string
          enum: [done, error]
        error:
          type: string

```

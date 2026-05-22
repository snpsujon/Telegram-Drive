# API documentation

| Resource | URL (local) |
|----------|-------------|
| **Swagger UI** | http://localhost:8080/swagger/ |
| **OpenAPI YAML** | http://localhost:8080/swagger/openapi.yaml |

## Editing the spec

Source of truth (embedded in the binary):

`internal/handler/spec/openapi.yaml`

Human-readable contract (same spec + route index):

`v2/docs/api-contract.md`

Keep `docs/openapi.yaml` in sync with the handler spec when you change routes.

## Try authenticated endpoints in Swagger

1. Call `POST /auth/login` or `POST /auth/register`.
2. Copy `access_token` from the response.
3. Click **Authorize** in Swagger UI.
4. Enter: `Bearer <access_token>` (include the word `Bearer` and a space).

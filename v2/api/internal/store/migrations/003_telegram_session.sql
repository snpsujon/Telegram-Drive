-- v2 Step 4: encrypted Telegram MTProto session + pending link state

ALTER TABLE telegram_accounts
    ADD COLUMN IF NOT EXISTS session_encrypted BYTEA,
    ADD COLUMN IF NOT EXISTS pending_auth_encrypted BYTEA;

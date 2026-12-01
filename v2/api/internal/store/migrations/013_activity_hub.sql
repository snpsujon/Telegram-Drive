-- Transfer history, cross-account recent files, optional webhooks (automation stub)

CREATE TABLE IF NOT EXISTS transfer_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    telegram_account_id UUID REFERENCES telegram_accounts(id) ON DELETE SET NULL,
    kind VARCHAR(16) NOT NULL,
    file_name TEXT NOT NULL DEFAULT '',
    bytes BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(16) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_transfer_logs_user ON transfer_logs(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS recent_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    telegram_account_id UUID NOT NULL REFERENCES telegram_accounts(id) ON DELETE CASCADE,
    message_id BIGINT NOT NULL,
    folder_id BIGINT,
    file_name TEXT NOT NULL DEFAULT '',
    mime_type TEXT NOT NULL DEFAULT '',
    size BIGINT NOT NULL DEFAULT 0,
    accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, telegram_account_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_recent_files_user ON recent_files(user_id, accessed_at DESC);

CREATE TABLE IF NOT EXISTS user_webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    secret TEXT,
    events TEXT[] NOT NULL DEFAULT '{transfer.completed}',
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_webhooks_user ON user_webhooks(user_id);

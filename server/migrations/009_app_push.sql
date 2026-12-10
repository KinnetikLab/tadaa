-- App nativa: tokens de push de Expo por dispositivo y marca de envío por notificación.
CREATE TABLE IF NOT EXISTS user_push_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  platform text CHECK (platform IN ('ios','android')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_push_tokens_user ON user_push_tokens(user_id);
ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS pushed_at timestamptz;
-- Lo que ya existía no se manda como push.
UPDATE user_notifications SET pushed_at=now() WHERE pushed_at IS NULL;
CREATE INDEX IF NOT EXISTS user_notifications_unpushed ON user_notifications(created_at) WHERE pushed_at IS NULL;

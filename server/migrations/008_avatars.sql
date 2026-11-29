-- Foto de perfil del usuario (imagen ya reducida en el navegador, máx. ~300 KB).
CREATE TABLE IF NOT EXISTS user_avatars (
  user_id uuid PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  mime text NOT NULL CHECK (mime IN ('image/webp','image/jpeg','image/png')),
  data bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

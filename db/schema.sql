-- Reimagined Library database schema

CREATE TABLE IF NOT EXISTS files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(180) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    original_name TEXT NOT NULL,
    stored_name VARCHAR(80) NOT NULL UNIQUE,
    thumbnail_name VARCHAR(80),
    hls_ready BOOLEAN NOT NULL DEFAULT FALSE,
    mime_type VARCHAR(255) NOT NULL DEFAULT 'application/octet-stream',
    size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
    sha256 CHAR(64) NOT NULL,
    downloads BIGINT NOT NULL DEFAULT 0 CHECK (downloads >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Migrate databases created before thumbnail and HLS support.
ALTER TABLE files ADD COLUMN IF NOT EXISTS thumbnail_name VARCHAR(80);
ALTER TABLE files ADD COLUMN IF NOT EXISTS hls_ready BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS tags (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(40) NOT NULL,
    slug VARCHAR(50) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS file_tags (
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    tag_id BIGINT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (file_id, tag_id)
);

CREATE INDEX IF NOT EXISTS files_created_at_idx ON files (created_at DESC);
CREATE INDEX IF NOT EXISTS files_title_idx ON files (title);
CREATE INDEX IF NOT EXISTS tags_slug_idx ON tags (slug);
CREATE INDEX IF NOT EXISTS file_tags_tag_id_idx ON file_tags (tag_id);

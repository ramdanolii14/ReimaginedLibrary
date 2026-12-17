import type { QueryResultRow } from "pg";
import { getPool, query } from "@/lib/db";
import { slugify } from "@/lib/slugify";

export type FileTag = { name: string; slug: string };

export type FileRecord = QueryResultRow & {
  id: string;
  slug: string;
  title: string;
  description: string;
  original_name: string;
  stored_name: string;
  thumbnail_name: string | null;
  hls_ready: boolean;
  mime_type: string;
  size_bytes: string;
  sha256: string;
  downloads: string;
  created_at: Date;
  updated_at: Date;
  tags: FileTag[];
};

export type ArchiveStats = QueryResultRow & {
  file_count: string;
  total_bytes: string;
  download_count: string;
};

const FILE_SELECT = `
  SELECT
    f.id::text AS id, f.slug, f.title, f.description, f.original_name,
    f.stored_name, f.thumbnail_name, f.hls_ready, f.mime_type,
    f.size_bytes::text AS size_bytes, f.sha256,
    f.downloads::text AS downloads, f.created_at, f.updated_at,
    COALESCE(
      json_agg(json_build_object('name', t.name, 'slug', t.slug) ORDER BY t.name)
        FILTER (WHERE t.id IS NOT NULL),
      '[]'::json
    ) AS tags
  FROM files f
  LEFT JOIN file_tags ft ON ft.file_id = f.id
  LEFT JOIN tags t ON t.id = ft.tag_id
`;

export async function listFiles(options: { q?: string; tag?: string; limit?: number; offset?: number } = {}): Promise<FileRecord[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (options.q?.trim()) {
    values.push(`%${options.q.trim().slice(0, 100)}%`);
    const index = values.length;
    conditions.push(`(
      f.title ILIKE $${index}
      OR f.description ILIKE $${index}
      OR f.original_name ILIKE $${index}
      OR EXISTS (
        SELECT 1 FROM file_tags search_ft
        JOIN tags search_t ON search_t.id = search_ft.tag_id
        WHERE search_ft.file_id = f.id AND search_t.name ILIKE $${index}
      )
    )`);
  }

  if (options.tag?.trim()) {
    values.push(options.tag.trim().slice(0, 50));
    conditions.push(`EXISTS (
      SELECT 1 FROM file_tags filter_ft
      JOIN tags filter_t ON filter_t.id = filter_ft.tag_id
      WHERE filter_ft.file_id = f.id AND filter_t.slug = $${values.length}
    )`);
  }

  const limit = Math.min(Math.max(options.limit ?? 24, 1), 100);
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  values.push(limit, offset);
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const result = await query<FileRecord>(
    `${FILE_SELECT} ${where} GROUP BY f.id ORDER BY f.created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return result.rows;
}

export async function countFiles(search = ""): Promise<number> {
  const term = search.trim().slice(0, 100);
  const values: unknown[] = [];
  let where = "";

  if (term) {
    values.push(`%${term}%`);
    where = `WHERE (
      f.title ILIKE $1
      OR f.description ILIKE $1
      OR f.original_name ILIKE $1
      OR EXISTS (
        SELECT 1 FROM file_tags search_ft
        JOIN tags search_t ON search_t.id = search_ft.tag_id
        WHERE search_ft.file_id = f.id AND search_t.name ILIKE $1
      )
    )`;
  }

  const result = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM files f ${where}`,
    values,
  );
  return Number(result.rows[0]?.total || 0);
}

async function findFile(column: "slug" | "id", value: string): Promise<FileRecord | null> {
  const result = await query<FileRecord>(
    `${FILE_SELECT} WHERE f.${column} = $1 GROUP BY f.id LIMIT 1`,
    [value],
  );
  return result.rows[0] ?? null;
}

export function getFileBySlug(slug: string): Promise<FileRecord | null> {
  return findFile("slug", slug);
}

export function getFileById(id: string): Promise<FileRecord | null> {
  return findFile("id", id);
}

type StreamFileMetadata = QueryResultRow & {
  stored_name: string;
  hls_ready: boolean;
};

const streamFileCache = new Map<string, {
  file: StreamFileMetadata | null;
  expiresAt: number;
}>();

const STREAM_FILE_CACHE_TTL = 5 * 60 * 1000;
const MISSING_STREAM_CACHE_TTL = 5 * 1000;
const STREAM_FILE_CACHE_LIMIT = 1024;

/**
 * HLS segments are immutable and share one file record. Cache the small
 * amount of metadata needed to serve them instead of running a full
 * catalogue query for every segment request.
 */
export async function getStreamFileById(id: string): Promise<StreamFileMetadata | null> {
  const now = Date.now();
  const cached = streamFileCache.get(id);

  if (cached && cached.expiresAt > now) {
    streamFileCache.delete(id);
    streamFileCache.set(id, cached);
    return cached.file;
  }

  if (cached) streamFileCache.delete(id);

  const result = await query<StreamFileMetadata>(
    "SELECT stored_name, hls_ready FROM files WHERE id = $1 LIMIT 1",
    [id],
  );
  const file = result.rows[0] ?? null;

  if (streamFileCache.size >= STREAM_FILE_CACHE_LIMIT) {
    const oldestKey = streamFileCache.keys().next().value;
    if (oldestKey) streamFileCache.delete(oldestKey);
  }

  streamFileCache.set(id, {
    file,
    expiresAt: now + (file ? STREAM_FILE_CACHE_TTL : MISSING_STREAM_CACHE_TTL),
  });

  return file;
}

export function invalidateStreamFileCache(id: string): void {
  streamFileCache.delete(id);
}

export async function updateFileRecord(
  id: string,
  input: { title: string; slug: string; description: string; originalName: string; tags: string[] },
): Promise<string | null> {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const updated = await client.query<{ slug: string }>(
      `UPDATE files
       SET title = $2, slug = $3, description = $4, original_name = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING slug`,
      [id, input.title, input.slug, input.description, input.originalName],
    );

    if (!updated.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query("DELETE FROM file_tags WHERE file_id = $1", [id]);

    for (const name of input.tags) {
      const tagSlug = slugify(name).slice(0, 50);
      if (!tagSlug) continue;

      const tagResult = await client.query<{ id: string }>(
        `INSERT INTO tags (name, slug) VALUES ($1, $2)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id::text AS id`,
        [name, tagSlug],
      );

      await client.query(
        "INSERT INTO file_tags (file_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [id, tagResult.rows[0].id],
      );
    }

    await client.query("DELETE FROM tags t WHERE NOT EXISTS (SELECT 1 FROM file_tags ft WHERE ft.tag_id = t.id)");
    await client.query("COMMIT");
    return updated.rows[0].slug;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteFileRecord(
  id: string,
): Promise<{ stored_name: string; thumbnail_name: string | null } | null> {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const result = await client.query<{ stored_name: string; thumbnail_name: string | null }>(
      "DELETE FROM files WHERE id = $1 RETURNING stored_name, thumbnail_name",
      [id],
    );

    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query("DELETE FROM tags t WHERE NOT EXISTS (SELECT 1 FROM file_tags ft WHERE ft.tag_id = t.id)");
    await client.query("COMMIT");
    invalidateStreamFileCache(id);
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getArchiveStats(): Promise<ArchiveStats> {
  const result = await query<ArchiveStats>(`
    SELECT COUNT(*)::text AS file_count,
           COALESCE(SUM(size_bytes), 0)::text AS total_bytes,
           COALESCE(SUM(downloads), 0)::text AS download_count
    FROM files
  `);
  return result.rows[0];
}

export async function getPopularTags(): Promise<Array<FileTag & { file_count: number }>> {
  const result = await query<QueryResultRow & FileTag & { file_count: number }>(`
    SELECT t.name, t.slug, COUNT(ft.file_id)::int AS file_count
    FROM tags t
    JOIN file_tags ft ON ft.tag_id = t.id
    GROUP BY t.id
    ORDER BY file_count DESC, t.name ASC
    LIMIT 12
  `);
  return result.rows;
}

export async function createFileRecord(input: {
  title: string;
  slug: string;
  description: string;
  originalName: string;
  storedName: string;
  thumbnailName: string | null;
  hlsReady: boolean;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  tags: string[];
}): Promise<{ id: string; slug: string }> {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query<{ id: string; slug: string }>(
      `INSERT INTO files (
        slug, title, description, original_name, stored_name, thumbnail_name, hls_ready,
        mime_type, size_bytes, sha256
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id::text AS id, slug`,
      [
        input.slug, input.title, input.description, input.originalName,
        input.storedName, input.thumbnailName, input.hlsReady, input.mimeType,
        input.sizeBytes, input.sha256,
      ],
    );

    const file = inserted.rows[0];

    for (const name of input.tags) {
      const tagSlug = slugify(name).slice(0, 50);
      if (!tagSlug) continue;

      const tagResult = await client.query<{ id: string }>(
        `INSERT INTO tags (name, slug) VALUES ($1, $2)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id::text AS id`,
        [name, tagSlug],
      );

      await client.query(
        "INSERT INTO file_tags (file_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [file.id, tagResult.rows[0].id],
      );
    }

    await client.query("COMMIT");
    return file;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

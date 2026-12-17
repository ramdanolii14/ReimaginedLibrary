import { existsSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { createThumbnail } from "../src/lib/thumbnails";

type FileRow = {
  id: string;
  stored_name: string;
  original_name: string;
  mime_type: string;
  thumbnail_name: string | null;
};

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is missing. Load .env.local before running this script.");
  }

  const storageDirectory = path.resolve(
    process.env.FILE_STORAGE_PATH || path.join(process.cwd(), "storage", "objects"),
  );
  const thumbnailDirectory = path.resolve(
    process.env.FILE_THUMBNAIL_PATH || path.join(process.cwd(), "storage", "thumbnails"),
  );

  await mkdir(thumbnailDirectory, { recursive: true });
  const pool = new Pool({ connectionString });

  try {
    const result = await pool.query<FileRow>(`
      SELECT id::text AS id, stored_name, original_name, mime_type, thumbnail_name
      FROM files
      ORDER BY created_at ASC
    `);

    let generated = 0;
    let skipped = 0;

    for (const file of result.rows) {
      if (file.thumbnail_name) {
        try {
          await stat(path.join(thumbnailDirectory, file.thumbnail_name));
          skipped++;
          continue;
        } catch {
          // Regenerate a missing preview file.
        }
      }

      if (path.basename(file.stored_name) !== file.stored_name) {
        skipped++;
        continue;
      }

      const sourcePath = path.join(storageDirectory, file.stored_name);

      if (!existsSync(sourcePath)) {
        console.warn(`Missing original file: ${file.original_name}`);
        if (file.thumbnail_name) {
          await pool.query("UPDATE files SET thumbnail_name = NULL WHERE id = $1", [file.id]);
        }
        skipped++;
        continue;
      }

      const thumbnailName = `${file.stored_name}.webp`;
      const thumbnailPath = path.join(thumbnailDirectory, thumbnailName);
      const created = await createThumbnail(
        sourcePath,
        thumbnailPath,
        file.mime_type,
        file.original_name,
      );

      if (created) {
        await pool.query(
          "UPDATE files SET thumbnail_name = $1 WHERE id = $2",
          [thumbnailName, file.id],
        );
        generated++;
        console.log(`Generated: ${file.original_name}`);
      } else {
        if (file.thumbnail_name) {
          await pool.query("UPDATE files SET thumbnail_name = NULL WHERE id = $1", [file.id]);
        }
        skipped++;
      }
    }

    console.log(`Finished. Generated: ${generated}, skipped: ${skipped}.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

import { existsSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { createThumbnail } from "../src/lib/thumbnails";
import { createHlsStream, isVideoFile } from "../src/lib/hls";

type FileRow = {
  id: string;
  stored_name: string;
  original_name: string;
  mime_type: string;
  thumbnail_name: string | null;
  hls_ready: boolean;
};

async function fileExists(filename: string): Promise<boolean> {
  try {
    return (await stat(filename)).isFile();
  } catch {
    return false;
  }
}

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
  const hlsDirectory = path.resolve(
    process.env.FILE_HLS_PATH || path.join(process.cwd(), "storage", "hls"),
  );

  await mkdir(thumbnailDirectory, { recursive: true });
  await mkdir(hlsDirectory, { recursive: true });

  const pool = new Pool({ connectionString });

  try {
    const result = await pool.query<FileRow>(`
      SELECT
        id::text AS id, stored_name, original_name, mime_type,
        thumbnail_name, hls_ready
      FROM files
      ORDER BY created_at ASC
    `);

    let thumbnailsGenerated = 0;
    let streamsGenerated = 0;
    let skipped = 0;

    for (const file of result.rows) {
      if (!/^[0-9a-f-]{36}$/i.test(file.stored_name)) {
        console.warn(`Invalid storage name for: ${file.original_name}`);
        skipped++;
        continue;
      }

      const sourcePath = path.join(storageDirectory, file.stored_name);

      if (!existsSync(sourcePath)) {
        console.warn(`Missing original file: ${file.original_name}`);
        await pool.query(
          "UPDATE files SET thumbnail_name = NULL, hls_ready = FALSE WHERE id = $1",
          [file.id],
        );
        skipped++;
        continue;
      }

      let thumbnailName: string | null = null;
      const expectedThumbnail = `${file.stored_name}.webp`;
      const thumbnailPath = path.join(thumbnailDirectory, expectedThumbnail);

      if (await fileExists(thumbnailPath)) {
        thumbnailName = expectedThumbnail;
      } else {
        const generated = await createThumbnail(
          sourcePath,
          thumbnailPath,
          file.mime_type,
          file.original_name,
        );

        if (generated) {
          thumbnailName = expectedThumbnail;
          thumbnailsGenerated++;
          console.log(`Thumbnail: ${file.original_name}`);
        }
      }

      let hlsReady = false;

      if (isVideoFile(file.mime_type, file.original_name)) {
        const outputDirectory = path.join(hlsDirectory, file.stored_name);
        const playlistExists = await fileExists(path.join(outputDirectory, "index.m3u8"));

        if (file.hls_ready && playlistExists) {
          hlsReady = true;
        } else {
          hlsReady = await createHlsStream(sourcePath, outputDirectory);

          if (hlsReady) {
            streamsGenerated++;
            console.log(`HLS: ${file.original_name}`);
          }
        }
      }

      await pool.query(
        "UPDATE files SET thumbnail_name = $1, hls_ready = $2 WHERE id = $3",
        [thumbnailName, hlsReady, file.id],
      );

      if (!thumbnailName && !hlsReady) skipped++;
    }

    console.log(
      `Finished. Thumbnails: ${thumbnailsGenerated}, HLS streams: ${streamsGenerated}, skipped: ${skipped}.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

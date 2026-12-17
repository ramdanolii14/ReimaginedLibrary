import { randomUUID, createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import Busboy from "busboy";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { createFileRecord } from "@/lib/files";
import { createThumbnail } from "@/lib/thumbnails";
import { createHlsStream, isVideoFile } from "@/lib/hls";
import { slugify } from "@/lib/slugify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024 * 1024;

type StoredUpload = {
  storedName: string;
  originalName: string;
  mimeType: string;
  size: number;
  sha256: string;
};

class UploadError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function getStorageDirectory(): string {
  return path.resolve(process.env.FILE_STORAGE_PATH || path.join(process.cwd(), "storage", "objects"));
}

function getThumbnailDirectory(): string {
  return path.resolve(
    process.env.FILE_THUMBNAIL_PATH || path.join(process.cwd(), "storage", "thumbnails"),
  );
}

function getHlsDirectory(): string {
  return path.resolve(process.env.FILE_HLS_PATH || path.join(process.cwd(), "storage", "hls"));
}

function cleanOriginalName(filename: string): string {
  return path.basename(filename.replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 255) || "download";
}

function parseTags(value: string): string[] {
  return [...new Set(value.split(",").map((tag) => tag.trim().replace(/\s+/g, " ")).filter(Boolean))]
    .filter((tag) => tag.length <= 40)
    .slice(0, 10);
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();

  if (!session) {
    return NextResponse.json({ error: "Administrator access is required to upload files." }, { status: 401 });
  }

  if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
    return NextResponse.json({ error: "Expected a multipart file upload." }, { status: 415 });
  }

  if (!request.body) {
    return NextResponse.json({ error: "The upload body is empty." }, { status: 400 });
  }

  const configuredLimit = Number(process.env.MAX_UPLOAD_BYTES || DEFAULT_MAX_UPLOAD_BYTES);
  const limit = Number.isFinite(configuredLimit) && configuredLimit > 0 ? configuredLimit : DEFAULT_MAX_UPLOAD_BYTES;
  const storageDirectory = getStorageDirectory();
  const thumbnailDirectory = getThumbnailDirectory();
  const hlsDirectory = getHlsDirectory();
  let upload: StoredUpload | null = null;
  let uploadTask: Promise<void> | null = null;
  let parseError: Error | null = null;
  let generatedThumbnailName: string | null = null;
  let generatedHlsReady = false;
  const fields: Record<string, string> = {};

  try {
    await mkdir(storageDirectory, { recursive: true });

    const parser = Busboy({
      headers: Object.fromEntries(request.headers.entries()),
      limits: { files: 1, fields: 5, fileSize: limit },
    });

    parser.on("field", (name, value) => {
      fields[name] = value;
    });

    parser.on("file", (fieldName, stream, info) => {
      if (fieldName !== "file" || uploadTask) {
        stream.resume();
        parseError = new UploadError("Please upload exactly one file using the file field.");
        return;
      }

      const storedName = randomUUID();
      const targetPath = path.join(storageDirectory, storedName);
      const hash = createHash("sha256");
      let size = 0;

      upload = {
        storedName,
        originalName: cleanOriginalName(info.filename),
        mimeType: info.mimeType || "application/octet-stream",
        size: 0,
        sha256: "",
      };

      const hashStream = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          size += chunk.length;
          hash.update(chunk);
          callback(null, chunk);
        },
      });

      uploadTask = pipeline(stream, hashStream, createWriteStream(targetPath, { flags: "wx" }))
        .then(() => {
          if (stream.truncated) {
            throw new UploadError("The file is larger than the configured upload limit.", 413);
          }
          if (upload) {
            upload.size = size;
            upload.sha256 = hash.digest("hex");
          }
        })
        .catch((error: unknown) => {
          parseError = error instanceof Error ? error : new Error("The file upload failed.");
        });
    });

    parser.on("filesLimit", () => {
      parseError = new UploadError("Only one file can be uploaded at a time.");
    });
    parser.on("fieldsLimit", () => {
      parseError = new UploadError("Too many form fields were submitted.");
    });
    parser.on("error", (error: Error) => {
      parseError = error;
    });

    const nodeBody = Readable.fromWeb(request.body as import("node:stream/web").ReadableStream<Uint8Array>);
    await pipeline(nodeBody, parser);

    if (uploadTask) await uploadTask;
    if (parseError) throw parseError;

    const title = (fields.title || "").trim().slice(0, 160);
    const description = (fields.description || "").trim().slice(0, 5000);
    const tags = parseTags(fields.tags || "");

    if (!title) throw new UploadError("A title is required.");
    if (!upload || upload.size <= 0) throw new UploadError("Choose a non-empty file before uploading.");

    const thumbnailName = `${upload.storedName}.webp`;
    const thumbnailCreated = await createThumbnail(
      path.join(storageDirectory, upload.storedName),
      path.join(thumbnailDirectory, thumbnailName),
      upload.mimeType,
      upload.originalName,
    );

    generatedThumbnailName = thumbnailCreated ? thumbnailName : null;

    if (isVideoFile(upload.mimeType, upload.originalName)) {
      generatedHlsReady = await createHlsStream(
        path.join(storageDirectory, upload.storedName),
        path.join(hlsDirectory, upload.storedName),
      );
    }

    const slugBase = slugify(title).slice(0, 140) || "file";
    const slug = `${slugBase}-${upload.storedName.slice(0, 8)}`;

    const record = await createFileRecord({
      title,
      slug,
      description,
      originalName: upload.originalName,
      storedName: upload.storedName,
      thumbnailName: generatedThumbnailName,
      hlsReady: generatedHlsReady,
      mimeType: upload.mimeType.slice(0, 255),
      sizeBytes: upload.size,
      sha256: upload.sha256,
      tags,
    });

    return NextResponse.json({ ok: true, id: record.id, slug: record.slug }, { status: 201 });
  } catch (error) {
    if (upload?.storedName) {
      await unlink(path.join(storageDirectory, upload.storedName)).catch(() => undefined);
    }
    if (generatedThumbnailName) {
      await unlink(path.join(thumbnailDirectory, generatedThumbnailName)).catch(() => undefined);
    }
    if (generatedHlsReady && upload?.storedName) {
      await rm(path.join(hlsDirectory, upload.storedName), { recursive: true, force: true }).catch(() => undefined);
    }

    const status = error instanceof UploadError ? error.status : 500;
    const message = error instanceof Error ? error.message : "The file could not be uploaded.";

    if (status >= 500) {
      console.error("File upload failed:", error);
      return NextResponse.json({ error: "The file could not be saved. Check server logs and storage permissions." }, { status });
    }

    return NextResponse.json({ error: message }, { status });
  }
}

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { getFileById } from "@/lib/files";
import { isVideoFile } from "@/lib/hls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function rangeNotSatisfiable(size: number) {
  return new Response(null, {
    status: 416,
    headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" },
  });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  const file = await getFileById(id);

  if (!file || !isVideoFile(file.mime_type, file.original_name) || path.basename(file.stored_name) !== file.stored_name) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  const storageDirectory = path.resolve(
    process.env.FILE_STORAGE_PATH || path.join(process.cwd(), "storage", "objects"),
  );
  const filePath = path.join(storageDirectory, file.stored_name);

  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    return NextResponse.json({ error: "The original video is unavailable." }, { status: 404 });
  }

  const size = fileStat.size;
  let start = 0;
  let end = Math.max(size - 1, 0);
  let status = 200;
  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());

    if (!match || (!match[1] && !match[2]) || size === 0) return rangeNotSatisfiable(size);

    if (!match[1]) {
      const suffixLength = Number(match[2]);
      if (!Number.isFinite(suffixLength) || suffixLength <= 0) return rangeNotSatisfiable(size);
      start = Math.max(size - suffixLength, 0);
    } else {
      start = Number(match[1]);
      end = match[2] ? Number(match[2]) : size - 1;
    }

    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) {
      return rangeNotSatisfiable(size);
    }

    end = Math.min(end, size - 1);
    status = 206;
  }

  const extension = path.extname(file.original_name).toLowerCase();
  const fallbackMimeTypes: Record<string, string> = {
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
    ".ogv": "video/ogg",
    ".avi": "video/x-msvideo",
    ".mkv": "video/x-matroska",
    ".mpeg": "video/mpeg",
    ".mpg": "video/mpeg",
    ".3gp": "video/3gpp",
    ".ts": "video/mp2t",
  };
  const contentType = file.mime_type.startsWith("video/")
    ? file.mime_type
    : fallbackMimeTypes[extension] || "application/octet-stream";

  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    "Content-Disposition": "inline",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });

  if (status === 206) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);

  const stream = createReadStream(filePath, { start, end });
  const body = Readable.toWeb(stream) as ReadableStream<Uint8Array>;
  return new Response(body, { status, headers });
}

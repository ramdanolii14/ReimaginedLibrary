import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { getFileById } from "@/lib/files";
import { query } from "@/lib/db";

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
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const file = await getFileById(id);
  if (!file || path.basename(file.stored_name) !== file.stored_name) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const storageDirectory = path.resolve(process.env.FILE_STORAGE_PATH || path.join(process.cwd(), "storage", "objects"));
  const filePath = path.join(storageDirectory, file.stored_name);

  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    return NextResponse.json({ error: "The file is no longer available on the storage volume." }, { status: 404 });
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

  const encodedName = encodeURIComponent(file.original_name).replace(/['()]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const headers = new Headers({
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodedName}`,
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=0, must-revalidate",
    "X-Content-Type-Options": "nosniff",
  });

  if (status === 206) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);

  await query("UPDATE files SET downloads = downloads + 1 WHERE id = $1", [id]);

  const stream = createReadStream(filePath, { start, end });
  const body = Readable.toWeb(stream) as ReadableStream<Uint8Array>;
  return new Response(body, { status, headers });
}

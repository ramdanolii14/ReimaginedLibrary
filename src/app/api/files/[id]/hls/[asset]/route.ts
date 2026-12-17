import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getStreamFileById } from "@/lib/files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; asset: string }> },
) {
  const { id, asset } = await context.params;

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Stream not found." }, { status: 404 });
  }

  const isPlaylist = asset === "index.m3u8";
  const isSegment = /^segment_\d+\.ts$/.test(asset);

  if (!isPlaylist && !isSegment) {
    return NextResponse.json({ error: "Stream asset not found." }, { status: 404 });
  }

  const file = await getStreamFileById(id);

  if (!file || !file.hls_ready) {
    return NextResponse.json({ error: "HLS stream is not available." }, { status: 404 });
  }

  const hlsDirectory = path.resolve(
    process.env.FILE_HLS_PATH || path.join(process.cwd(), "storage", "hls"),
    file.stored_name,
  );

  if (path.basename(hlsDirectory) !== file.stored_name) {
    return NextResponse.json({ error: "Stream not found." }, { status: 404 });
  }

  const assetPath = path.join(hlsDirectory, asset);

  try {
    const details = await stat(assetPath);

    if (!details.isFile()) {
      return NextResponse.json({ error: "Stream asset not found." }, { status: 404 });
    }

    const stream = createReadStream(assetPath);
    const body = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

    return new Response(body, {
      headers: {
        "Content-Type": isPlaylist ? "application/vnd.apple.mpegurl" : "video/mp2t",
        "Content-Length": String(details.size),
        "Cache-Control": isPlaylist ? "public, max-age=60" : "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Stream asset is unavailable." }, { status: 404 });
  }
}

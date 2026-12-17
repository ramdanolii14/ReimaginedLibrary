import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getFileById } from "@/lib/files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });
  }

  const file = await getFileById(id);
  const thumbnailName = file?.thumbnail_name;

  if (!thumbnailName || !/^[0-9a-f-]{36}\.webp$/i.test(thumbnailName)) {
    return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });
  }

  const thumbnailDirectory = path.resolve(
    process.env.FILE_THUMBNAIL_PATH || path.join(process.cwd(), "storage", "thumbnails"),
  );
  const thumbnailPath = path.join(thumbnailDirectory, thumbnailName);

  try {
    const details = await stat(thumbnailPath);
    const stream = createReadStream(thumbnailPath);
    const body = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

    return new Response(body, {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(details.size),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Thumbnail file is unavailable." }, { status: 404 });
  }
}

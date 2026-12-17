import { unlink, rm } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/auth";
import { deleteFileRecord, getFileById, updateFileRecord } from "@/lib/files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanOriginalName(value: unknown): string {
  if (typeof value !== "string") return "";
  return path.basename(value.replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 255);
}

function parseTags(value: unknown): string[] {
  if (typeof value !== "string") return [];

  return [...new Set(
    value.split(",")
      .map((tag) => tag.trim().replace(/\s+/g, " "))
      .filter((tag) => tag.length > 0 && tag.length <= 40),
  )].slice(0, 10);
}

async function requireAdmin() {
  return getAdminSession();
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    const payload: unknown = await request.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    body = payload as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 5000) : "";
  const originalName = cleanOriginalName(body.originalName);
  const tags = parseTags(body.tags);

  if (!title) {
    return NextResponse.json({ error: "A title is required." }, { status: 400 });
  }

  if (!originalName) {
    return NextResponse.json({ error: "A filename is required." }, { status: 400 });
  }

  const current = await getFileById(id);
  if (!current) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  // Keep the public slug stable so existing shared links continue to work.
  const slug = current.slug;

  try {
    const updatedSlug = await updateFileRecord(id, {
      title,
      slug,
      description,
      originalName,
      tags,
    });

    if (!updatedSlug) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/files");
    revalidatePath(`/files/${current.slug}`);
    revalidatePath(`/files/${updatedSlug}`);

    return NextResponse.json({ ok: true, slug: updatedSlug });
  } catch (error) {
    console.error("File update failed:", error);
    return NextResponse.json({ error: "The file changes could not be saved." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const current = await getFileById(id);
  if (!current) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  try {
    const deleted = await deleteFileRecord(id);
    if (!deleted) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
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

    const cleanup: Promise<unknown>[] = [];

    if (UUID_PATTERN.test(deleted.stored_name) && path.basename(deleted.stored_name) === deleted.stored_name) {
      cleanup.push(unlink(path.join(storageDirectory, deleted.stored_name)));
      cleanup.push(rm(path.join(hlsDirectory, deleted.stored_name), { recursive: true, force: true }));
    }

    if (
      deleted.thumbnail_name &&
      /^[0-9a-f-]{36}\.webp$/i.test(deleted.thumbnail_name) &&
      path.basename(deleted.thumbnail_name) === deleted.thumbnail_name
    ) {
      cleanup.push(unlink(path.join(thumbnailDirectory, deleted.thumbnail_name)));
    }

    const cleanupResults = await Promise.allSettled(cleanup);
    const failedCleanup = cleanupResults.filter((result) => result.status === "rejected");
    if (failedCleanup.length) {
      console.warn(`File ${id} was removed from the database, but some stored assets could not be cleaned up.`);
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/files");
    revalidatePath(`/files/${current.slug}`);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("File deletion failed:", error);
    return NextResponse.json({ error: "The file could not be deleted." }, { status: 500 });
  }
}

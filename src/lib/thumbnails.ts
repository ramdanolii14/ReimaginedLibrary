import { execFile as execFileCallback } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const execFile = promisify(execFileCallback);
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".tif", ".tiff", ".bmp"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi", ".mpeg", ".mpg"]);

async function convertWithPoppler(source: string, temporaryPrefix: string): Promise<string> {
  await execFile("pdftoppm", [
    "-f", "1",
    "-l", "1",
    "-singlefile",
    "-scale-to", "960",
    "-png",
    source,
    temporaryPrefix,
  ], { timeout: 20_000, maxBuffer: 2 * 1024 * 1024 });

  return `${temporaryPrefix}.png`;
}

async function convertWithFfmpeg(source: string, temporaryImage: string): Promise<string> {
  await execFile("ffmpeg", [
    "-hide_banner",
    "-loglevel", "error",
    "-ss", "1",
    "-i", source,
    "-frames:v", "1",
    "-vf", "scale=w='min(960,iw)':h=-2",
    "-y",
    temporaryImage,
  ], { timeout: 30_000, maxBuffer: 2 * 1024 * 1024 });

  return temporaryImage;
}

/**
 * Create a small WebP preview from the uploaded file itself.
 * Unsupported formats or missing optional converters use the UI icon fallback.
 */
export async function createThumbnail(
  sourcePath: string,
  destinationPath: string,
  mimeType: string,
  originalName: string,
): Promise<boolean> {
  const extension = path.extname(originalName).toLowerCase();
  const isImage = (mimeType.startsWith("image/") || IMAGE_EXTENSIONS.has(extension))
    && mimeType !== "image/svg+xml"
    && extension !== ".svg";
  const isPdf = mimeType === "application/pdf" || extension === ".pdf";
  const isVideo = mimeType.startsWith("video/") || VIDEO_EXTENSIONS.has(extension);

  if (!isImage && !isPdf && !isVideo) return false;

  const directory = path.dirname(destinationPath);
  const temporaryPrefix = path.join(directory, `${path.basename(destinationPath, ".webp")}-${randomUUID()}`);
  const temporaryImage = `${temporaryPrefix}.png`;

  try {
    await mkdir(directory, { recursive: true });

    if (isImage) {
      await sharp(sourcePath, { limitInputPixels: 100_000_000, animated: false })
        .rotate()
        .resize({ width: 960, height: 640, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82, effort: 4 })
        .toFile(destinationPath);

      return true;
    }

    const extractedImage = isPdf
      ? await convertWithPoppler(sourcePath, temporaryPrefix)
      : await convertWithFfmpeg(sourcePath, temporaryImage);

    await sharp(extractedImage, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize({ width: 960, height: 640, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 })
      .toFile(destinationPath);

    return true;
  } catch (error) {
    await rm(destinationPath, { force: true }).catch(() => undefined);
    const reason = error instanceof Error ? error.message : "Unknown thumbnail error";
    console.warn(`Thumbnail extraction skipped for ${path.basename(sourcePath)}: ${reason}`);
    return false;
  } finally {
    await rm(temporaryImage, { force: true }).catch(() => undefined);
  }
}

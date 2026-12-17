import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

const execFile = promisify(execFileCallback);
const VIDEO_EXTENSIONS = new Set([
  ".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi", ".mpeg", ".mpg", ".3gp", ".ts",
]);

export function isVideoFile(mimeType: string, originalName: string): boolean {
  return mimeType.startsWith("video/") || VIDEO_EXTENSIONS.has(path.extname(originalName).toLowerCase());
}

/**
 * Encode a separate HLS rendition. The original upload is never modified.
 * A 9-second target at a capped 1.6 Mbps video + 96 kbps audio bitrate
 * keeps ordinary HLS segments close to 2 MB. HLS cuts on keyframes, so
 * segment sizes are approximate rather than fixed byte blocks.
 */
export async function createHlsStream(sourcePath: string, outputDirectory: string): Promise<boolean> {
  const playlistPath = path.join(outputDirectory, "index.m3u8");

  try {
    await mkdir(outputDirectory, { recursive: true });

    await execFile("ffmpeg", [
      "-hide_banner",
      "-loglevel", "error",
      "-y",
      "-i", sourcePath,
      "-map", "0:v:0",
      "-map", "0:a:0?",
      "-sn",
      "-dn",
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-pix_fmt", "yuv420p",
      "-vf", "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-b:v", "1400k",
      "-maxrate", "1600k",
      "-bufsize", "1600k",
      "-sc_threshold", "0",
      "-force_key_frames", "expr:gte(t,n_forced*9)",
      "-c:a", "aac",
      "-b:a", "96k",
      "-ac", "2",
      "-hls_time", "9",
      "-hls_playlist_type", "vod",
      "-hls_segment_type", "mpegts",
      "-hls_flags", "independent_segments",
      "-hls_segment_filename", path.join(outputDirectory, "segment_%05d.ts"),
      playlistPath,
    ], {
      timeout: 30 * 60 * 1000,
      maxBuffer: 8 * 1024 * 1024,
    });

    const entries = await readdir(outputDirectory);
    const hasPlaylist = entries.includes("index.m3u8");
    const hasSegments = entries.some((entry) => /^segment_\d+\.ts$/.test(entry));

    if (!hasPlaylist || !hasSegments) {
      throw new Error("FFmpeg did not produce a complete HLS playlist and segments.");
    }

    return true;
  } catch (error) {
    await rm(outputDirectory, { recursive: true, force: true }).catch(() => undefined);
    const reason = error instanceof Error ? error.message : "Unknown FFmpeg error";
    console.warn(`HLS generation skipped for ${path.basename(sourcePath)}: ${reason}`);
    return false;
  }
}

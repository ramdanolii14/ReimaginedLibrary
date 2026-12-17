import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownToLine, ArrowLeft, CalendarDays, Check, FileArchive, FileCode2, FileImage, FileText, Fingerprint, HardDrive, ShieldCheck } from "lucide-react";
import { getFileBySlug } from "@/lib/files";
import { formatBytes, formatDate, getExtension } from "@/lib/format";
import { isVideoFile } from "@/lib/hls";
import VideoPlayer from "@/components/VideoPlayer";

export const dynamic = "force-dynamic";

type FilePageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: FilePageProps): Promise<Metadata> {
  const { slug } = await params;
  const file = await getFileBySlug(slug);
  return {
    title: file?.title || "File not found",
    description: file?.description || "File record in Reimagined Library.",
  };
}

function getFileVisual(mimeType: string) {
  if (mimeType.startsWith("image/")) return FileImage;
  if (mimeType.includes("zip") || mimeType.includes("archive") || mimeType.includes("compressed")) return FileArchive;
  if (mimeType.includes("text") || mimeType.includes("pdf") || mimeType.includes("document")) return FileText;
  if (mimeType.includes("javascript") || mimeType.includes("json") || mimeType.includes("xml")) return FileCode2;
  return FileText;
}

export default async function FileDetailPage({ params }: FilePageProps) {
  const { slug } = await params;
  const file = await getFileBySlug(slug);
  if (!file) notFound();

  const Visual = getFileVisual(file.mime_type);
  const videoFile = isVideoFile(file.mime_type, file.original_name);
  const videoSource = file.hls_ready
    ? `/api/files/${file.id}/hls/index.m3u8`
    : `/api/files/${file.id}/stream`;

  return (
    <section className="detail-page">
      <Link href="/" className="back-link"><ArrowLeft size={15} /> Back to the archive</Link>
      <div className="detail-layout">
        <div className="detail-main">
          <p className="eyebrow"><span className="eyebrow-line" /> Archive record / {file.id.slice(0, 8).toUpperCase()}</p>

          {videoFile ? (
            <VideoPlayer
              sourceUrl={videoSource}
              posterUrl={file.thumbnail_name ? `/api/files/${file.id}/thumbnail` : undefined}
              title={file.title}
            />
          ) : file.thumbnail_name ? (
            <div className="detail-preview">
              <img
                src={`/api/files/${file.id}/thumbnail`}
                alt={`Preview of ${file.original_name}`}
              />
            </div>
          ) : (
            <div className="detail-file-mark"><Visual size={34} strokeWidth={1.35} /><span>{getExtension(file.original_name)}</span></div>
          )}

          <h1>{file.title}</h1>
          <p className="detail-description">{file.description || "No description has been added to this record."}</p>
          <div className="detail-tags">
            {file.tags.length ? file.tags.map((tag) => <Link href={`/?tag=${encodeURIComponent(tag.slug)}`} key={tag.slug}>#{tag.name}</Link>) : <span className="muted-copy">No tags assigned</span>}
          </div>
          <a href={`/api/files/${file.id}/download`} className="button button-dark download-button">
            <ArrowDownToLine size={18} /> Download file <span>{formatBytes(file.size_bytes)}</span>
          </a>
          <p className="public-file-note"><ShieldCheck size={15} /> Public file. No account is required to download.</p>
        </div>

        <aside className="detail-aside">
          <div className="aside-heading"><span>File information</span><span className="aside-index">01 / 01</span></div>
          <div className="metadata-list">
            <div className="metadata-row"><span><FileText size={15} /> Original filename</span><strong className="metadata-filename">{file.original_name}</strong></div>
            <div className="metadata-row"><span><HardDrive size={15} /> File size</span><strong>{formatBytes(file.size_bytes)}</strong></div>
            <div className="metadata-row"><span><CalendarDays size={15} /> Added to archive</span><strong>{formatDate(file.created_at)}</strong></div>
            <div className="metadata-row"><span><ArrowDownToLine size={15} /> Downloads</span><strong>{Number(file.downloads).toLocaleString("en")}</strong></div>
            <div className="metadata-row"><span><Fingerprint size={15} /> SHA-256</span><strong className="metadata-hash">{file.sha256}</strong></div>
            <div className="metadata-row"><span><Check size={15} /> File type</span><strong>{file.mime_type}</strong></div>
          </div>
          <p className="metadata-footnote">Checksum is provided for integrity verification after download.</p>
        </aside>
      </div>
    </section>
  );
}

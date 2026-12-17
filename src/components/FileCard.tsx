import Link from "next/link";
import { FileArchive, FileCode2, FileImage, FileText, File as FileIcon, ArrowUpRight, Download } from "lucide-react";
import type { FileRecord } from "@/lib/files";
import { formatBytes, formatDate, getExtension } from "@/lib/format";

function getFileIcon(mimeType: string) {
  if (mimeType.startsWith("image/")) return FileImage;
  if (mimeType.includes("zip") || mimeType.includes("compressed") || mimeType.includes("archive")) return FileArchive;
  if (mimeType.includes("text") || mimeType.includes("pdf") || mimeType.includes("document")) return FileText;
  if (mimeType.includes("javascript") || mimeType.includes("json") || mimeType.includes("xml")) return FileCode2;
  return FileIcon;
}

export default function FileCard({ file, index = 0 }: { file: FileRecord; index?: number }) {
  const Icon = getFileIcon(file.mime_type);

  return (
    <article className={`file-card file-card-${index % 3}`}>
      <Link href={`/files/${file.slug}`} className="file-card-link" aria-label={`View ${file.title}`}>
        <div className="file-card-top">
          <span className="file-type-icon"><Icon size={21} strokeWidth={1.55} /></span>
          <span className="file-extension">{getExtension(file.original_name)}</span>
          <ArrowUpRight className="card-arrow" size={17} />
        </div>

        <div className={`file-card-preview ${file.thumbnail_name ? "has-thumbnail" : "no-thumbnail"}`}>
          {file.thumbnail_name ? (
            <img
              src={`/api/files/${file.id}/thumbnail`}
              alt={`Preview of ${file.original_name}`}
              loading="lazy"
            />
          ) : (
            <Icon size={36} strokeWidth={1.2} />
          )}
        </div>

        <div className="file-card-content">
          <p className="file-card-date">{formatDate(file.created_at)}</p>
          <h3>{file.title}</h3>
          <p className="file-card-description">{file.description || "No description has been added."}</p>
        </div>
        <div className="file-card-bottom">
          <span className="file-card-size">{formatBytes(file.size_bytes)}</span>
          <span className="file-card-downloads"><Download size={13} /> {Number(file.downloads).toLocaleString("en")}</span>
        </div>
        {file.tags.length ? (
          <div className="file-card-tags">
            {file.tags.slice(0, 3).map((tag) => <span key={tag.slug}>{tag.name}</span>)}
            {file.tags.length > 3 ? <span>+{file.tags.length - 3}</span> : null}
          </div>
        ) : null}
      </Link>
    </article>
  );
}

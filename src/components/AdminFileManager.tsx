"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  File,
  FileImage,
  FileVideo,
  LoaderCircle,
  Search,
  Trash2,
} from "lucide-react";
import { formatBytes, formatDate } from "@/lib/format";

export type ManagedFile = {
  id: string;
  slug: string;
  title: string;
  original_name: string;
  mime_type: string;
  size_bytes: string;
  downloads: string;
  created_at: string;
  thumbnail_name: string | null;
};

type AdminFileManagerProps = {
  files: ManagedFile[];
  query: string;
  currentPage: number;
  totalPages: number;
  totalFiles: number;
};

function fileIcon(mimeType: string) {
  if (mimeType.startsWith("image/")) return FileImage;
  if (mimeType.startsWith("video/")) return FileVideo;
  return File;
}

export default function AdminFileManager({
  files,
  query,
  currentPage,
  totalPages,
  totalFiles,
}: AdminFileManagerProps) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function deleteFile(file: ManagedFile) {
    const confirmed = window.confirm(
      \`Delete "\${file.title}"? This permanently removes the original file, preview, and HLS stream.\`,
    );
    if (!confirmed) return;

    setDeletingId(file.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(\`/api/admin/files/\${file.id}\`, { method: "DELETE" });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "The file could not be deleted.");
        return;
      }

      setNotice(\`"\${file.title}" was deleted.\`);
      router.refresh();
    } catch {
      setError("The server could not be reached. Try again.");
    } finally {
      setDeletingId("");
    }
  }

  function pageHref(page: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(page));
    return \`/admin/files?\${params.toString()}\`;
  }

  return (
    <div className="admin-file-manager">
      <div className="admin-files-toolbar">
        <form className="admin-files-search" action="/admin/files" method="get">
          <Search size={17} />
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Search title, filename, or tag"
            aria-label="Search files"
          />
          <button type="submit">Search</button>
          {query ? <Link href="/admin/files">Clear</Link> : null}
        </form>
        <span className="admin-files-count">{totalFiles.toLocaleString("en")} records</span>
      </div>

      {error ? <p className="form-error admin-files-feedback" role="alert">{error}</p> : null}
      {notice ? <p className="admin-files-notice" role="status">{notice}</p> : null}

      {files.length ? (
        <>
          <div className="admin-file-table-wrap">
            <table className="admin-file-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Size</th>
                  <th>Downloads</th>
                  <th>Added</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {files.map((file) => {
                  const Icon = fileIcon(file.mime_type);
                  return (
                    <tr key={file.id}>
                      <td>
                        <div className="admin-file-identity">
                          {file.thumbnail_name ? (
                            <img src={\`/api/files/\${file.id}/thumbnail\`} alt="" />
                          ) : (
                            <span className="admin-file-fallback"><Icon size={19} /></span>
                          )}
                          <span className="admin-file-copy">
                            <strong>{file.title}</strong>
                            <small>{file.original_name}</small>
                          </span>
                        </div>
                      </td>
                      <td className="admin-file-mono">{formatBytes(file.size_bytes)}</td>
                      <td className="admin-file-mono">{Number(file.downloads).toLocaleString("en")}</td>
                      <td className="admin-file-date">{formatDate(file.created_at)}</td>
                      <td>
                        <div className="admin-file-actions">
                          <Link
                            href={\`/admin/files/\${file.id}/edit\`}
                            className="admin-file-action"
                            aria-label={\`Edit \${file.title}\`}
                            title="Edit file"
                          >
                            <Edit3 size={15} />
                          </Link>
                          <Link
                            href={\`/files/\${file.slug}\`}
                            className="admin-file-action"
                            aria-label={\`View \${file.title}\`}
                            title="View public record"
                            target="_blank"
                          >
                            <ExternalLink size={15} />
                          </Link>
                          <button
                            type="button"
                            className="admin-file-action is-danger"
                            aria-label={\`Delete \${file.title}\`}
                            title="Delete file"
                            disabled={deletingId === file.id}
                            onClick={() => void deleteFile(file)}
                          >
                            {deletingId === file.id ? <LoaderCircle className="spin" size={15} /> : <Trash2 size={15} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="admin-files-pagination">
            <span>Page {currentPage} of {totalPages}</span>
            <div>
              {currentPage > 1 ? (
                <Link href={pageHref(currentPage - 1)} className="admin-page-control" aria-label="Previous page">
                  <ChevronLeft size={16} /> Previous
                </Link>
              ) : (
                <span className="admin-page-control is-disabled"><ChevronLeft size={16} /> Previous</span>
              )}
              {currentPage < totalPages ? (
                <Link href={pageHref(currentPage + 1)} className="admin-page-control" aria-label="Next page">
                  Next <ChevronRight size={16} />
                </Link>
              ) : (
                <span className="admin-page-control is-disabled">Next <ChevronRight size={16} /></span>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="empty-state admin-empty">
          <div className="empty-mark"><Search size={22} /></div>
          <p className="eyebrow">No matching files</p>
          <h3>{query ? "Nothing matched your search." : "Your archive is empty."}</h3>
          <p>{query ? "Try another title, filename, or tag." : "Upload a file to start building your collection."}</p>
          {query ? <Link href="/admin/files" className="text-link">Clear search</Link> : null}
        </div>
      )}
    </div>
  );
}

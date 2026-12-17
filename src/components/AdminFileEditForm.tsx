"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Check, ExternalLink, LoaderCircle, Save } from "lucide-react";
import { formatBytes, formatDate } from "@/lib/format";

type EditableFile = {
  id: string;
  slug: string;
  title: string;
  description: string;
  original_name: string;
  tags: Array<{ name: string; slug: string }>;
  mime_type: string;
  size_bytes: string;
  downloads: string;
  sha256: string;
  created_at: string;
};

export default function AdminFileEditForm({ file }: { file: EditableFile }) {
  const router = useRouter();
  const [title, setTitle] = useState(file.title);
  const [originalName, setOriginalName] = useState(file.original_name);
  const [description, setDescription] = useState(file.description);
  const [tags, setTags] = useState(file.tags.map((tag) => tag.name).join(", "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);

    try {
      const response = await fetch(\`/api/admin/files/\${file.id}\`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, originalName, description, tags }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "The changes could not be saved.");
        return;
      }

      setSaved(true);
      router.replace("/admin/files");
      router.refresh();
    } catch {
      setError("The server could not be reached. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-edit-layout">
      <form className="admin-edit-form" onSubmit={handleSubmit}>
        <div className="admin-edit-section">
          <p className="eyebrow"><span className="eyebrow-line" /> Record details</p>
          <label className="form-field">
            <span>Title <i>Required</i></span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required disabled={saving} />
          </label>
          <label className="form-field">
            <span>Original filename <i>Rename</i></span>
            <input value={originalName} onChange={(event) => setOriginalName(event.target.value)} maxLength={255} required disabled={saving} />
            <small>This name is shown in the archive and used as the downloaded filename. The stored object remains safely identified by its internal ID.</small>
          </label>
          <label className="form-field">
            <span>Description <i>Optional</i></span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} maxLength={5000} disabled={saving} />
          </label>
          <label className="form-field">
            <span>Tags <i>Optional</i></span>
            <input value={tags} onChange={(event) => setTags(event.target.value)} maxLength={500} placeholder="linux, backup, tools" disabled={saving} />
            <small>Separate tags with commas. Up to 10 tags, each up to 40 characters.</small>
          </label>
        </div>

        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {saved ? <p className="admin-files-notice"><Check size={15} /> Changes saved.</p> : null}

        <div className="admin-edit-actions">
          <button type="submit" className="button button-dark" disabled={saving}>
            {saving ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}
            {saving ? "Saving changes" : "Save changes"}
          </button>
          <Link href="/admin/files" className="button button-light"><ArrowLeft size={15} /> Cancel</Link>
        </div>
      </form>

      <aside className="admin-edit-aside">
        <div className="aside-heading"><span>Original asset</span><span className="aside-index">READ ONLY</span></div>
        <div className="metadata-list">
          <div className="metadata-row"><span>File size</span><strong>{formatBytes(file.size_bytes)}</strong></div>
          <div className="metadata-row"><span>File type</span><strong>{file.mime_type}</strong></div>
          <div className="metadata-row"><span>Downloads</span><strong>{Number(file.downloads).toLocaleString("en")}</strong></div>
          <div className="metadata-row"><span>Added</span><strong>{formatDate(file.created_at)}</strong></div>
          <div className="metadata-row"><span>SHA-256</span><strong className="metadata-hash">{file.sha256}</strong></div>
        </div>
        <Link href={\`/files/\${file.slug}\`} className="text-link" target="_blank">
          Open public record <ExternalLink size={14} />
        </Link>
        <p className="admin-edit-note">Editing this record changes its metadata only. The original file, checksum, thumbnail, and generated video stream are not re-encoded.</p>
      </aside>
    </div>
  );
}

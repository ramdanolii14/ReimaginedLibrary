import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Boxes, Download, HardDrive, Plus } from "lucide-react";
import FileCard from "@/components/FileCard";
import { getAdminSession } from "@/lib/auth";
import { getArchiveStats, listFiles } from "@/lib/files";
import { formatBytes } from "@/lib/format";

export const metadata: Metadata = { title: "Manage archive" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const [files, stats] = await Promise.all([listFiles({ limit: 24 }), getArchiveStats()]);

  return (
    <section className="admin-page">
      <div className="admin-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" /> Administrator workspace</p>
          <h1>Archive <em>control.</em></h1>
          <p className="section-intro">Signed in as {session.email}. Manage the files available in the public archive.</p>
        </div>
        <Link href="/admin/upload" className="button button-dark"><Plus size={16} /> Add a file <ArrowUpRight size={15} /></Link>
      </div>

      <div className="admin-stats">
        <div><span><Boxes size={16} /> Files</span><strong>{Number(stats.file_count).toLocaleString("en")}</strong></div>
        <div><span><HardDrive size={16} /> Stored</span><strong>{formatBytes(stats.total_bytes)}</strong></div>
        <div><span><Download size={16} /> Downloads</span><strong>{Number(stats.download_count).toLocaleString("en")}</strong></div>
      </div>

      <div className="section-heading admin-list-heading">
        <div><p className="eyebrow"><span className="eyebrow-line" /> Latest records</p><h2>Recent uploads</h2></div>
        <div className="admin-list-links">
          <Link href="/admin/files" className="text-link">Manage all files <ArrowUpRight size={14} /></Link>
          <Link href="/" className="text-link">View public archive <ArrowUpRight size={14} /></Link>
        </div>
      </div>

      {files.length ? (
        <div className="file-grid">{files.map((file, index) => <FileCard key={file.id} file={file} index={index} />)}</div>
      ) : (
        <div className="empty-state admin-empty">
          <div className="empty-mark"><Boxes size={24} /></div>
          <p className="eyebrow">No records yet</p>
          <h3>Start building the collection.</h3>
          <p>Add the first file with its title, description, and tags.</p>
          <Link href="/admin/upload" className="text-link">Upload the first file <ArrowUpRight size={14} /></Link>
        </div>
      )}
    </section>
  );
}

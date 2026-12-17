import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Plus } from "lucide-react";
import AdminFileManager from "@/components/AdminFileManager";
import { getAdminSession } from "@/lib/auth";
import { countFiles, listFiles } from "@/lib/files";

export const metadata: Metadata = { title: "Manage files" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

type AdminFilesPageProps = {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
};

export default async function AdminFilesPage({ searchParams }: AdminFilesPageProps) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const pageValue = typeof params.page === "string" ? Number(params.page) : 1;
  const requestedPage = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const totalFiles = await countFiles(query);
  const totalPages = Math.max(1, Math.ceil(totalFiles / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const files = await listFiles({
    q: query,
    limit: PAGE_SIZE,
    offset: (currentPage - 1) * PAGE_SIZE,
  });

  const managedFiles = files.map((file) => ({
    id: file.id,
    slug: file.slug,
    title: file.title,
    original_name: file.original_name,
    mime_type: file.mime_type,
    size_bytes: file.size_bytes,
    downloads: file.downloads,
    created_at: file.created_at.toISOString(),
    thumbnail_name: file.thumbnail_name,
  }));

  return (
    <section className="admin-files-page">
      <Link href="/admin" className="back-link"><ArrowLeft size={15} /> Back to dashboard</Link>
      <div className="admin-files-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" /> Administrator workspace / Library</p>
          <h1>Manage <em>files.</em></h1>
          <p className="section-intro">Search, rename, update, and remove records from your archive.</p>
        </div>
        <div className="admin-files-heading-actions">
          <Link href="/admin/upload" className="button button-dark"><Plus size={16} /> Add a file <ArrowUpRight size={15} /></Link>
        </div>
      </div>

      <AdminFileManager
        files={managedFiles}
        query={query}
        currentPage={currentPage}
        totalPages={totalPages}
        totalFiles={totalFiles}
      />
    </section>
  );
}

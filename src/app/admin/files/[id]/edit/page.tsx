import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AdminFileEditForm from "@/components/AdminFileEditForm";
import { getAdminSession } from "@/lib/auth";
import { getFileById } from "@/lib/files";

export const metadata: Metadata = { title: "Edit file" };
export const dynamic = "force-dynamic";

type EditFilePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditFilePage({ params }: EditFilePageProps) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const file = await getFileById(id);
  if (!file) notFound();

  const editableFile = {
    id: file.id,
    slug: file.slug,
    title: file.title,
    description: file.description,
    original_name: file.original_name,
    tags: file.tags,
    mime_type: file.mime_type,
    size_bytes: file.size_bytes,
    downloads: file.downloads,
    sha256: file.sha256,
    created_at: file.created_at.toISOString(),
  };

  return (
    <section className="admin-edit-page">
      <Link href="/admin/files" className="back-link"><ArrowLeft size={15} /> Back to all files</Link>
      <div className="admin-edit-heading">
        <p className="eyebrow"><span className="eyebrow-line" /> Administrator workspace / Edit record</p>
        <h1>Refine the <em>record.</em></h1>
        <p className="section-intro">Update the details shown in the public archive. The stored original remains unchanged.</p>
      </div>
      <AdminFileEditForm file={editableFile} />
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";
import { UploadForm } from "@/components/Forms";
import { getAdminSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Add a file" };

export default async function UploadPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  return (
    <section className="upload-page">
      <Link href="/admin" className="back-link"><ArrowLeft size={15} /> Back to management</Link>
      <div className="upload-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" /> New archive record</p>
          <h1>Add something<br /><em>to keep.</em></h1>
          <p className="section-intro">Give the file a useful title and enough context to make it easy to find later.</p>
        </div>
        <div className="upload-aside-note"><Info size={17} /><p>Files are stored on this server. Metadata is saved in PostgreSQL.</p></div>
      </div>
      <div className="upload-panel"><UploadForm /></div>
    </section>
  );
}

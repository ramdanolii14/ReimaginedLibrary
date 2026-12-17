import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { LoginForm } from "@/components/Forms";
import { getAdminSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Administrator sign in" };

export default async function LoginPage() {
  const session = await getAdminSession();
  if (session) redirect("/admin");

  return (
    <section className="auth-page">
      <Link href="/" className="back-link"><ArrowLeft size={15} /> Return to archive</Link>
      <div className="auth-panel">
        <div className="auth-icon"><LockKeyhole size={22} strokeWidth={1.5} /></div>
        <p className="eyebrow"><span className="eyebrow-line" /> Restricted area</p>
        <h1>Administrator<br /><em>access.</em></h1>
        <p className="auth-description">Sign in to add new files and maintain the collection.</p>
        <LoginForm />
        <p className="auth-footnote">There is no public registration. Admin credentials are configured on the server.</p>
      </div>
    </section>
  );
}

import Link from "next/link";
import { Archive, ArrowUpRight, CircleUserRound, LogOut, Plus } from "lucide-react";
import { getAdminSession } from "@/lib/auth";

export default async function SiteHeader() {
  const session = await getAdminSession();

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="brand" aria-label="Reimagined Library home">
          <span className="brand-mark"><Archive size={17} strokeWidth={1.7} /></span>
          <span className="brand-name">reimagined<span>library</span></span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <Link href="/" className="nav-link">The archive</Link>
          {session ? (
            <>
              <Link href="/admin" className="nav-link">Dashboard</Link>
              <Link href="/admin/files" className="nav-link">Files</Link>
            </>
          ) : null}
          <a href="https://github.com/ramdanolii14/ReimaginedLibrary" target="_blank" rel="noreferrer" className="nav-link nav-external">
            Source <ArrowUpRight size={13} />
          </a>
        </nav>
        <div className="header-actions">
          {session ? (
            <>
              <Link href="/admin/upload" className="button button-dark button-small"><Plus size={15} /> Add file</Link>
              <form action="/api/auth/logout" method="post">
                <button className="icon-button" type="submit" aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
              </form>
            </>
          ) : (
            <Link href="/admin/login" className="admin-entry"><CircleUserRound size={16} /> Admin <ArrowUpRight size={13} /></Link>
          )}
        </div>
      </div>
    </header>
  );
}

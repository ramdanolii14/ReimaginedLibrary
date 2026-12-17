import Link from "next/link";
import { Archive, ArrowUpRight } from "lucide-react";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <Link href="/" className="brand footer-brand">
          <span className="brand-mark"><Archive size={16} strokeWidth={1.7} /></span>
          <span className="brand-name">reimagined<span>library</span></span>
        </Link>
        <p>A considered place for files worth keeping.</p>
      </div>
      <div className="footer-bottom">
        <span>Personal file archive</span>
        <a href="https://github.com/ramdanolii14/ReimaginedLibrary" target="_blank" rel="noreferrer">
          Project source <ArrowUpRight size={13} />
        </a>
      </div>
    </footer>
  );
}

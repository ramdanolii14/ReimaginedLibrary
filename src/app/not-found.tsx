import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";

export default function NotFound() {
  return (
    <section className="not-found-page">
      <div className="empty-mark"><FileQuestion size={26} strokeWidth={1.4} /></div>
      <p className="eyebrow">Record unavailable</p>
      <h1>This page is not<br /><em>on the shelves.</em></h1>
      <p>The file may have moved, or the address may be incorrect.</p>
      <Link href="/" className="button button-dark"><ArrowLeft size={15} /> Return to archive</Link>
    </section>
  );
}

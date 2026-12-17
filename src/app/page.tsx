import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Boxes, HardDrive, LibraryBig } from "lucide-react";
import FileCard from "@/components/FileCard";
import SearchBar from "@/components/SearchBar";
import { getArchiveStats, getPopularTags, listFiles } from "@/lib/files";
import { formatBytes } from "@/lib/format";

export const dynamic = "force-dynamic";

type HomeProps = {
  searchParams: Promise<{ q?: string; tag?: string }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const q = params.q?.trim() || "";
  const tag = params.tag?.trim() || "";

  const [files, stats, tags] = await Promise.all([
    listFiles({ q, tag, limit: 24 }),
    getArchiveStats(),
    getPopularTags(),
  ]);

  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> Personal digital archive <span className="eyebrow-index">No. 001</span></p>
          <h1>Keep the things<br /><em>worth keeping.</em></h1>
          <p className="hero-description">
            A home for useful downloads, collected resources, and files you would rather not lose.
            Every item has its own details, so the archive stays easy to explore.
          </p>
          <div className="hero-links">
            <a href="#collection" className="button button-dark">Explore the archive <ArrowDownRight size={16} /></a>
            <span className="hero-note">Open to everyone. Curated by one admin.</span>
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="art-coordinate">RL / 26.12</div>
          <div className="paper-stack">
            <div className="paper paper-back">
              <span className="paper-index">03 / 03</span>
              <span className="paper-rule" />
              <span className="paper-scribble" />
            </div>
            <div className="paper paper-mid">
              <span className="paper-index">02 / 03</span>
              <span className="paper-rule short" />
              <span className="paper-rule" />
              <span className="paper-scribble two" />
            </div>
            <div className="paper paper-front">
              <span className="paper-index">ARCHIVE RECORD / 001</span>
              <div className="paper-symbol"><LibraryBig size={34} strokeWidth={1.1} /></div>
              <span className="paper-title">A place for<br />useful things.</span>
              <span className="paper-footer">FILE COLLECTION · EST. 2026</span>
            </div>
          </div>
          <span className="art-side-label">COLLECT / CATALOGUE / KEEP</span>
          <span className="art-circle" />
        </div>
      </section>

      <section className="archive-overview" aria-label="Archive statistics">
        <div className="overview-item">
          <span className="overview-icon"><Boxes size={17} /></span>
          <div><strong>{Number(stats.file_count).toLocaleString("en")}</strong><span>Files collected</span></div>
        </div>
        <div className="overview-item">
          <span className="overview-icon"><HardDrive size={17} /></span>
          <div><strong>{formatBytes(stats.total_bytes)}</strong><span>Archive size</span></div>
        </div>
        <div className="overview-item">
          <span className="overview-icon"><ArrowUpRight size={17} /></span>
          <div><strong>{Number(stats.download_count).toLocaleString("en")}</strong><span>Downloads served</span></div>
        </div>
      </section>

      <section id="collection" className="collection-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow"><span className="eyebrow-line" /> The collection</p>
            <h2>{q || tag ? "Filtered records" : "Recently archived"}</h2>
            <p className="section-intro">{q || tag ? "Browse the records matching your search." : "Browse the latest additions to the archive."}</p>
          </div>
          <span className="record-count">{files.length.toString().padStart(2, "0")} records shown</span>
        </div>

        <SearchBar initialQuery={q} initialTag={tag} tags={tags} />

        {tags.length > 0 ? (
          <div className="tag-rail" aria-label="Popular tags">
            <span className="tag-rail-label">Browse by tag</span>
            {tags.map((item) => (
              <Link key={item.slug} href={tag === item.slug ? "/" : `/?tag=${encodeURIComponent(item.slug)}`} className={`tag-chip ${tag === item.slug ? "tag-chip-active" : ""}`}>
                {item.name}<span>{item.file_count}</span>
              </Link>
            ))}
          </div>
        ) : null}

        {files.length ? (
          <div className="file-grid">
            {files.map((file, index) => <FileCard key={file.id} file={file} index={index} />)}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-mark"><LibraryBig size={25} strokeWidth={1.3} /></div>
            <p className="eyebrow">Nothing filed here yet</p>
            <h3>{q || tag ? "No matching records." : "The shelves are still empty."}</h3>
            <p>{q || tag ? "Try another search term or clear the active filters." : "The first file added by the administrator will appear here."}</p>
            {q || tag ? <Link href="/" className="text-link">Clear search <ArrowUpRight size={14} /></Link> : null}
          </div>
        )}
        {files.length === 24 ? <p className="collection-footnote">Showing the latest 24 records. Use search or tags to narrow the collection.</p> : null}
      </section>
    </>
  );
}

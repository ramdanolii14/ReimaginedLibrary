"use client";

import { Search, X } from "lucide-react";

type SearchBarProps = {
  initialQuery?: string;
  initialTag?: string;
  tags: Array<{ name: string; slug: string }>;
};

export default function SearchBar({ initialQuery = "", initialTag = "", tags }: SearchBarProps) {
  const hasFilters = Boolean(initialQuery || initialTag);

  return (
    <form action="/" method="get" className="search-panel">
      <div className="search-input-wrap">
        <Search size={18} strokeWidth={1.7} />
        <input
          type="search"
          name="q"
          defaultValue={initialQuery}
          placeholder="Search titles, descriptions, or tags"
          aria-label="Search the archive"
        />
      </div>
      <div className="search-divider" />
      <label className="filter-select-wrap">
        <span className="sr-only">Filter by tag</span>
        <select name="tag" defaultValue={initialTag} aria-label="Filter by tag">
          <option value="">All tags</option>
          {tags.map((tag) => <option key={tag.slug} value={tag.slug}>{tag.name}</option>)}
        </select>
      </label>
      <button type="submit" className="search-submit"><Search size={17} /><span>Search</span></button>
      {hasFilters ? <a className="search-clear" href="/" aria-label="Clear filters" title="Clear filters"><X size={15} /></a> : null}
    </form>
  );
}

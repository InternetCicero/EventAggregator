import { useState } from 'react';
import { barTags, searchTags } from '../lib/tagFilter';

function TagButton({ tag, count, active, onToggle }) {
  return (
    <button type="button" className={active ? 'tag-toggle is-active' : 'tag-toggle'} aria-pressed={active} onClick={() => onToggle(tag)}>
      {tag} <span className="tag-toggle-count">{count}</span>
    </button>
  );
}

// counts: [{ tag, count }] unter den übrigen Filtern; selected: gewählte Tags
export default function TagBar({ counts, selected, onToggle }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  if (counts.length === 0 && selected.length === 0) return null;

  const items = open ? searchTags(counts, selected, query) : barTags(counts, selected);

  return (
    <div className="tag-bar">
      {open && (
        <input
          type="search"
          className="tag-search"
          placeholder="Tag suchen…"
          aria-label="Tag suchen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div className={open ? 'tag-list is-all' : 'tag-list'} role="group" aria-label="Tags (mehrere wählbar)">
        {!open && <span className="tag-bar-label">Tags</span>}
        {items.map((c) => (
          <TagButton key={c.tag} {...c} active={selected.includes(c.tag)} onToggle={onToggle} />
        ))}
        {open && items.length === 0 && <span className="hint">Kein Tag gefunden.</span>}
        <button
          type="button"
          className="link-button tag-more"
          aria-expanded={open}
          onClick={() => {
            setOpen((o) => !o);
            setQuery('');
          }}
        >
          {open ? 'Weniger Tags' : `Alle Tags (${searchTags(counts, selected).length})`}
        </button>
      </div>
    </div>
  );
}

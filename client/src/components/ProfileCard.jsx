// Einklappbare Karte für einen Profilbereich: Titel und Kurzfassung in einer Zeile, Inhalt erst nach dem Aufklappen.
// Der Inhalt bleibt im Dokument (hidden), damit nichts verloren geht, wenn man zuklappt.
export default function ProfileCard({ id, title, summary, open, onToggle, action, className = '', children }) {
  return (
    <section className={`pcard profile-section ${open ? 'is-open' : ''} ${className}`}>
      <div className="pcard-head">
        <h2>
          <button type="button" className="pcard-toggle" aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle}>
            <span className="pcard-title">{title}</span>
            {summary ? <span className="pcard-summary">{summary}</span> : null}
            <span className="pcard-chevron" aria-hidden="true" />
          </button>
        </h2>
        {action}
      </div>
      <div id={`${id}-body`} className="pcard-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}

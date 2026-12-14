import { countExportable, downloadIcs } from '../lib/ics';
import { CalendarPlusIcon } from './Icons';
import SaveButton from './SaveButton';
import AttendanceButton from './AttendanceButton';
import { uniqueTags } from '../lib/tagFilter';
import { httpHref } from '../lib/safeUrl';

const FORMAT_LABELS = {
  online: 'Online',
  onsite: 'Vor Ort',
  hybrid: 'Hybrid',
};

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// reasons: optionale Begründungen aus "Für dich" (z. B. ["Kategorie Consulting", "in München"])
// onToggleTag: wenn gesetzt, sind die Tags anklickbar und schalten den Filter (selectedTags = gewählte)
export default function EventCard({ event, reasons, selectedTags = [], onToggleTag, note }) {
  return (
    <article className="event-card">
      <div className="event-card-badges">
        <div className="event-card-category">{event.category}</div>
        {FORMAT_LABELS[event.format] && (
          <div className={`event-card-format is-${event.format}`}>{FORMAT_LABELS[event.format]}</div>
        )}
      </div>
      <h3 className="event-card-title">
        {httpHref(event.url) ? (
          <a href={httpHref(event.url)} target="_blank" rel="noopener noreferrer">
            {event.title}
          </a>
        ) : (
          event.title
        )}
      </h3>
      <div className="event-card-meta">
        <span>{formatDate(event.start_date)}</span>
        {event.location && <span>{event.location}</span>}
      </div>
      {note && <p className="event-card-note">{note}</p>}
      {reasons?.length > 0 && <p className="event-card-reasons">Warum: {reasons.join(' · ')}</p>}
      {event.description && <p className="event-card-desc">{event.description}</p>}
      {event.tags?.length > 0 && (
        <div className="event-card-tags">
          {onToggleTag
            ? uniqueTags(event.tags).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={selectedTags.includes(t) ? 'tag-pill is-button is-active' : 'tag-pill is-button'}
                  aria-pressed={selectedTags.includes(t)}
                  onClick={() => onToggleTag(t)}
                >
                  {t}
                </button>
              ))
            : event.tags.map((t) => (
                <span key={t} className="tag-pill">
                  {t}
                </span>
              ))}
        </div>
      )}
      <div className="event-card-footer">
        <div className="event-card-source">Quelle: {event.source === 'manual' ? 'Manuell eingereicht' : event.source}</div>
        <div className="event-card-actions">
          {countExportable([event]) > 0 && (
            <button
              type="button"
              className="icon-action"
              onClick={() => downloadIcs([event])}
              aria-label={`In Kalender: ${event.title} (.ics-Datei)`}
              title="In Kalender"
            >
              <CalendarPlusIcon />
            </button>
          )}
          <SaveButton event={event} />
        </div>
      </div>
      <AttendanceButton event={event} />
      {event.also_listed?.length > 0 && (
        <div className="event-card-also">
          Auch bei:{' '}
          {event.also_listed.map((l, i) => (
            <span key={l.source}>
              {i > 0 && ', '}
              {httpHref(l.url) ? (
                <a href={httpHref(l.url)} target="_blank" rel="noopener noreferrer">
                  {l.source === 'manual' ? 'Manuell eingereicht' : l.source}
                </a>
              ) : l.source === 'manual' ? (
                'Manuell eingereicht'
              ) : (
                l.source
              )}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

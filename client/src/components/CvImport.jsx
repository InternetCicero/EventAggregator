import { useRef, useState } from 'react';
import { MAX_CV_CHARS, parseCv } from '../lib/profile/cvParse';
import { SECTIONS, applySuggestions, buildSuggestions, describe, hasSuggestions } from '../lib/profile/cvSuggest';
import { PDF_MESSAGES } from '../lib/profile/pdfErrors';

// CV einlesen (Spec 2026-12-11-profil-v2, Abschnitt 6): PDF oder eingefügter Text wird im Browser ausgewertet.
// Nichts wird gesendet oder gespeichert; übernommen wird nur, was abgehakt ist, und gespeichert erst mit "Profil speichern".

export function Suggestions({ suggestions, selected, onToggle, onApply, onCancel }) {
  return (
    <div className="cv-suggest">
      <p className="hint">Das haben wir erkannt. Hake ab, was nicht passt. Danach kannst du alles unten noch ändern.</p>
      {SECTIONS.filter(({ key }) => suggestions[key]?.length).map(({ key, title }) => (
        <fieldset key={key} className="cv-suggest-group">
          <legend>{title}</legend>
          {suggestions[key].map((item, i) => (
            <label key={i} className="checkbox-label">
              <input type="checkbox" checked={selected[key]?.includes(i) ?? false} onChange={() => onToggle(key, i)} />
              <span>{describe(key, item)}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <div className="profile-actions">
        <button type="button" onClick={onApply}>
          Übernehmen
        </button>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Verwerfen
        </button>
      </div>
    </div>
  );
}

export default function CvImport({ draft, onChange, categories }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(null); // { kind: 'ok' | 'warn', text }
  const [result, setResult] = useState(null); // { suggestions, method }
  const [selected, setSelected] = useState({});
  const fileRef = useRef(null);

  function show(parsed, method) {
    const suggestions = buildSuggestions(parsed, draft);
    if (!hasSuggestions(suggestions)) {
      const found = SECTIONS.some(({ key }) => parsed?.[key]?.length);
      setInfo({
        kind: 'warn',
        text: found
          ? 'Alles, was wir erkannt haben, steht schon in deinem Profil.'
          : 'Wir haben nichts Passendes erkannt. Du kannst deine Angaben unten selbst eintragen.',
      });
      return;
    }
    setSelected(Object.fromEntries(SECTIONS.map(({ key }) => [key, suggestions[key].map((_, i) => i)])));
    setResult({ suggestions, method });
    setInfo(null);
  }

  function evaluateText() {
    if (!text.trim()) return;
    show(parseCv(text, { categories }), 'text');
    setText(''); // der CV-Text wird nicht aufbewahrt
  }

  async function evaluateFile(file) {
    if (!file) return;
    setBusy(true);
    setInfo(null);
    setResult(null);
    try {
      const { readPdfText } = await import('../lib/profile/pdfText'); // lädt pdfjs erst jetzt
      show(parseCv(await readPdfText(file), { categories }), 'pdf');
    } catch (err) {
      setInfo({ kind: 'warn', text: PDF_MESSAGES[err?.code] ?? PDF_MESSAGES.failed });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function toggle(key, i) {
    setSelected((s) => ({ ...s, [key]: s[key]?.includes(i) ? s[key].filter((x) => x !== i) : [...(s[key] ?? []), i] }));
  }

  function apply() {
    const { draft: next, added } = applySuggestions(draft, result.suggestions, selected, { method: result.method, categories });
    setResult(null);
    if (!added) return setInfo({ kind: 'warn', text: 'Nichts ausgewählt, also wurde nichts übernommen.' });
    onChange(next);
    setOpen(false);
    setInfo({ kind: 'ok', text: `${added} ${added === 1 ? 'Eintrag' : 'Einträge'} übernommen. Prüfe sie unten und klicke dann auf „Profil speichern“.` });
  }

  return (
    <section className="profile-section cv-import">
      <h2>Schneller starten</h2>
      {!open ? (
        <p>
          <button type="button" className="btn-ghost" aria-expanded="false" onClick={() => setOpen(true)}>
            CV einlesen
          </button>{' '}
          <span className="hint">Spart Tipparbeit. Dein CV wird nur in deinem Browser gelesen und nicht gesendet oder gespeichert.</span>
        </p>
      ) : (
        <div className="cv-panel">
          {!result && (
            <>
              <label className="filter-field">
                <span className="filter-label">PDF auswählen (Text-PDF, bis 5 MB und 10 Seiten)</span>
                <input ref={fileRef} type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(e) => evaluateFile(e.target.files?.[0])} />
              </label>
              <label className="filter-field">
                <span className="filter-label">Oder Text einfügen (Name und Kontaktdaten kannst du weglassen)</span>
                <textarea value={text} maxLength={MAX_CV_CHARS} rows={6} onChange={(e) => setText(e.target.value)} />
              </label>
              <div className="profile-actions">
                <button type="button" disabled={busy || !text.trim()} onClick={evaluateText}>
                  Text auswerten
                </button>
                <button type="button" className="btn-ghost" onClick={() => { setOpen(false); setInfo(null); setText(''); }}>
                  Schließen
                </button>
              </div>
              <p className="hint">Übernommen werden nur Studium, Erfahrung, Fähigkeiten, Sprachen und Interessen. Zeilen mit E-Mail, Telefon, Adresse oder Geburtsdatum werden übersprungen.</p>
            </>
          )}
          {busy && <p className="hint" role="status">PDF wird gelesen …</p>}
          {result && (
            <Suggestions
              suggestions={result.suggestions}
              selected={selected}
              onToggle={toggle}
              onApply={apply}
              onCancel={() => setResult(null)}
            />
          )}
        </div>
      )}
      {info && (
        <p className={`cv-info ${info.kind === 'ok' ? 'profile-message' : 'hint'}`} role="status">
          {info.text}
        </p>
      )}
    </section>
  );
}

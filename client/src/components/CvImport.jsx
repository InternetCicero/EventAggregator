import { useRef, useState } from 'react';
import { MAX_CV_CHARS, parseCv } from '../lib/profile/cvParse';
import { AI_ERRORS, MAX_AI_CHARS, buildPrompt, parseAiJson } from '../lib/profile/cvAi';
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
  const [aiText, setAiText] = useState('');
  const [copied, setCopied] = useState(false);
  const fileRef = useRef(null);
  const promptRef = useRef(null);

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

  function evaluateAi() {
    if (!aiText.trim()) return;
    try {
      show(parseAiJson(aiText, { categories }), 'ki');
      setAiText(''); // die Antwort der KI wird nicht aufbewahrt
    } catch (err) {
      setInfo({ kind: 'warn', text: AI_ERRORS[err?.code] ?? AI_ERRORS['no-json'] });
    }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(buildPrompt(categories));
      setCopied(true);
    } catch {
      promptRef.current?.select(); // ohne Zwischenablage: Text markieren, der Nutzer kopiert selbst
    }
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
      <h2>
        Schneller starten <span className="beta-badge">Beta</span>
      </h2>
      {!open ? (
        <p>
          <button type="button" className="btn-ghost" aria-expanded="false" onClick={() => setOpen(true)}>
            CV einlesen
          </button>{' '}
          <span className="hint">Spart Tipparbeit. Dein CV wird nur in deinem Browser gelesen und nicht gesendet oder gespeichert.</span>
        </p>
      ) : (
        <div className="cv-panel">
          <p className="hint cv-beta" role="note">
            <strong>Beta:</strong> Das Einlesen läuft ohne KI, nur mit festen Regeln direkt in deinem Browser. Deshalb klappt es nicht bei jedem Layout und erkennt manches falsch. Prüfe die Vorschläge, bevor du sie übernimmst. Mit der eigenen KI (unten) wird es meist besser.
          </p>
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
                <button type="button" className="btn-ghost" onClick={() => { setOpen(false); setInfo(null); setText(''); setAiText(''); }}>
                  Schließen
                </button>
              </div>
              <details className="cv-ai">
                <summary>Mit deiner eigenen KI (z. B. ChatGPT oder Claude)</summary>
                <p className="hint">
                  1. Kopiere den Text unten. 2. Gib ihn in deine KI ein und hänge deinen CV an. 3. Füge die Antwort hier ein. Dein CV geht dabei an den Anbieter deiner KI. Das entscheidest du, wir sehen ihn nicht.
                </p>
                <textarea ref={promptRef} readOnly rows={5} value={buildPrompt(categories)} aria-label="Prompt für deine KI" />
                <div className="profile-actions">
                  <button type="button" className="btn-ghost" onClick={copyPrompt}>
                    {copied ? 'Kopiert' : 'Prompt kopieren'}
                  </button>
                </div>
                <label className="filter-field">
                  <span className="filter-label">Antwort deiner KI einfügen</span>
                  <textarea value={aiText} maxLength={MAX_AI_CHARS} rows={5} onChange={(e) => setAiText(e.target.value)} />
                </label>
                <div className="profile-actions">
                  <button type="button" disabled={!aiText.trim()} onClick={evaluateAi}>
                    Antwort auswerten
                  </button>
                </div>
              </details>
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

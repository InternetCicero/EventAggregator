import { useEffect, useState } from 'react';
import { MAX_SAVED } from '../lib/saved';
import { SAVED_MESSAGE } from '../lib/useSaved';

const TEXT = {
  limit: `Die Merkliste ist voll (${MAX_SAVED} Events). Entfernen Sie zuerst ein Event.`,
  blocked: 'Der Browser-Speicher ist gesperrt. Die Merkliste gilt nur, bis Sie die Seite schließen.',
};

// Kurze Hinweise zur Merkliste; ein Statusbereich für Screenreader
export default function SavedToast() {
  const [kind, setKind] = useState(null);
  useEffect(() => {
    let timer;
    const on = (e) => {
      setKind(e.detail.kind);
      clearTimeout(timer);
      timer = setTimeout(() => setKind(null), 6000);
    };
    window.addEventListener(SAVED_MESSAGE, on);
    return () => {
      window.removeEventListener(SAVED_MESSAGE, on);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="saved-toast-region" role="status" aria-live="polite">
      {kind && <p className="saved-toast">{TEXT[kind]}</p>}
    </div>
  );
}

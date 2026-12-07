import { toggleSaved, useSavedItems } from '../lib/useSaved';
import { hasItem } from '../lib/saved';
import { StarIcon } from './Icons';

// Stern zum Merken; Zustand ist überall gleich (Karten, Merkliste, anderer Tab)
export default function SaveButton({ event }) {
  const saved = hasItem(useSavedItems(), event.id);
  return (
    <button
      type="button"
      className={saved ? 'icon-action is-saved' : 'icon-action'}
      aria-pressed={saved}
      aria-label={`Merken: ${event.title}`}
      title={saved ? 'Gemerkt, zum Entfernen klicken' : 'Merken'}
      onClick={() => toggleSaved(event)}
    >
      <StarIcon filled={saved} />
    </button>
  );
}

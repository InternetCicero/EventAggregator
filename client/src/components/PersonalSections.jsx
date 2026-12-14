import {
  DEGREES,
  EXPERIENCE_KINDS,
  GOAL_HORIZONS,
  GOAL_KINDS,
  LANGUAGE_LEVELS,
  LIMITS,
  SKILL_LEVELS,
} from '../lib/matching/profile';
import { summarizeList } from '../lib/profile/summary';
import GoalSteps from './GoalSteps';
import { useAttendance } from '../lib/attendance';
import ProfileCard from './ProfileCard';

// Abschnitte von Profil v2 (Spec 2026-12-11-profil-v2, Abschnitt 5 und 8): Studium, Erfahrung,
// Fähigkeiten, Sprachen, Ziele. Ein leerer Abschnitt zeigt nur Überschrift und "hinzufügen".

const SKILL_LABELS = { 1: 'Grundlagen', 2: 'sicher', 3: 'sehr gut' };
const THIS_YEAR = new Date().getFullYear();

const NEW_ITEM = {
  study: () => ({ degree: null, subject: '', university: '', startYear: null, endYear: null, current: false }),
  experience: () => ({ kind: null, organization: '', role: '', startMonth: null, endMonth: null, current: false, keywords: [] }),
  skills: () => ({ name: '', level: null }),
  languages: () => ({ name: '', level: null }),
  goals: () => ({ kind: GOAL_KINDS[0], field: '', horizon: null, note: '' }),
};

function Select({ label, value, options, onChange, labelOf = (o) => o, allowEmpty = true }) {
  return (
    <label className="filter-field">
      <span className="filter-label">{label}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}>
        {allowEmpty && <option value="">–</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {labelOf(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Text({ label, value, onChange, max = 80, placeholder }) {
  return (
    <label className="filter-field">
      <span className="filter-label">{label}</span>
      <input value={value ?? ''} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function YearInput({ label, value, onChange }) {
  return (
    <label className="filter-field">
      <span className="filter-label">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={1980}
        max={THIS_YEAR + 8}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
    </label>
  );
}

function MonthInput({ label, value, onChange }) {
  return (
    <label className="filter-field">
      <span className="filter-label">{label}</span>
      <input type="month" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} />
    </label>
  );
}

function Current({ checked, onChange, label }) {
  return (
    <label className="checkbox-label">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

// Eine Liste mit Einträgen, "hinzufügen" und "entfernen" in einer einklappbaren Karte.
// Solange die Liste leer ist, steht "hinzufügen" in der Kopfzeile; danach unter den Einträgen.
function ListSection({ field, legend, hint, addLabel, draft, onChange, renderItem, itemLabel, open, setOpen, intro = null, renderExtra = null }) {
  const items = draft[field];
  const max = LIMITS[field];
  const setItems = (next) => onChange({ ...draft, [field]: next });
  const update = (i, patch) => setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const add = () => {
    setItems([...items, NEW_ITEM[field]()]);
    setOpen(field, true);
  };
  const addButton = (
    <button type="button" className="btn-ghost pcard-add" disabled={items.length >= max} onClick={add}>
      + {addLabel}
    </button>
  );

  return (
    <ProfileCard
      id={`pc-${field}`}
      title={legend}
      summary={summarizeList(field, items)}
      open={open[field] === true}
      onToggle={() => setOpen(field, !open[field])}
      action={items.length === 0 ? addButton : null}
    >
      {intro}
      {hint && <p className="hint">{hint}</p>}
      {items.map((item, i) => (
        <div className="profile-entry" key={i}>
          <div className="profile-entry-fields">{renderItem(item, (patch) => update(i, patch))}</div>
          {renderExtra && <div className="profile-entry-extra">{renderExtra(item, i, { items, setItems, update })}</div>}
          <button
            type="button"
            className="btn-ghost profile-entry-remove"
            aria-label={`${itemLabel(item, i)} entfernen`}
            onClick={() => setItems(items.filter((_, j) => j !== i))}
          >
            Entfernen
          </button>
        </div>
      ))}
      {items.length > 0 && (
        <div>
          {addButton}
          {items.length >= max && <span className="hint"> Höchstens {max}.</span>}
        </div>
      )}
    </ProfileCard>
  );
}

export default function PersonalSections({ draft, onChange, categories, open, setOpen }) {
  const { items: attendances } = useAttendance();
  const linkableEvents = attendances.filter((a) => a.status === 'going');
  const props = { draft, onChange, open, setOpen };
  return (
    <>
      <ListSection
        {...props}
        field="study"
        legend="Studium"
        addLabel="Studiengang hinzufügen"
        itemLabel={(it, i) => `Studiengang ${it.subject || i + 1}`}
        renderItem={(it, set) => (
          <>
            <Select label="Abschluss" value={it.degree} options={DEGREES} onChange={(degree) => set({ degree })} />
            <Text label="Fach" value={it.subject} placeholder="z. B. BWL" onChange={(subject) => set({ subject })} />
            <Text label="Hochschule" value={it.university} placeholder="z. B. TU Dresden" onChange={(university) => set({ university })} />
            <YearInput label="Beginn (Jahr)" value={it.startYear} onChange={(startYear) => set({ startYear })} />
            {!it.current && <YearInput label="Ende (Jahr)" value={it.endYear} onChange={(endYear) => set({ endYear })} />}
            <Current label="Studiere ich gerade" checked={it.current} onChange={(current) => set({ current })} />
          </>
        )}
      />

      <ListSection
        {...props}
        field="experience"
        legend="Erfahrung"
        addLabel="Station hinzufügen"
        itemLabel={(it, i) => `Station ${it.organization || it.role || i + 1}`}
        renderItem={(it, set) => (
          <>
            <Select label="Art" value={it.kind} options={EXPERIENCE_KINDS} onChange={(kind) => set({ kind })} />
            <Text label="Organisation" value={it.organization} onChange={(organization) => set({ organization })} />
            <Text label="Rolle" value={it.role} placeholder="z. B. Praktikant Strategy" onChange={(role) => set({ role })} />
            <MonthInput label="Beginn" value={it.startMonth} onChange={(startMonth) => set({ startMonth })} />
            {!it.current && <MonthInput label="Ende" value={it.endMonth} onChange={(endMonth) => set({ endMonth })} />}
            <Current label="Läuft noch" checked={it.current} onChange={(current) => set({ current })} />
          </>
        )}
      />

      <ListSection
        {...props}
        field="skills"
        legend="Fähigkeiten"
        addLabel="Fähigkeit hinzufügen"
        itemLabel={(it, i) => `Fähigkeit ${it.name || i + 1}`}
        renderItem={(it, set) => (
          <>
            <Text label="Fähigkeit" value={it.name} max={40} placeholder="z. B. Excel" onChange={(name) => set({ name })} />
            <Select
              label="Niveau"
              value={it.level == null ? null : String(it.level)}
              options={SKILL_LEVELS.map(String)}
              labelOf={(l) => SKILL_LABELS[l]}
              onChange={(level) => set({ level: level == null ? null : Number(level) })}
            />
          </>
        )}
      />

      <ListSection
        {...props}
        field="languages"
        legend="Sprachen"
        addLabel="Sprache hinzufügen"
        itemLabel={(it, i) => `Sprache ${it.name || i + 1}`}
        renderItem={(it, set) => (
          <>
            <Text label="Sprache" value={it.name} max={40} placeholder="z. B. Englisch" onChange={(name) => set({ name })} />
            <Select label="Niveau" value={it.level} options={LANGUAGE_LEVELS} onChange={(level) => set({ level })} />
          </>
        )}
      />

      <ListSection
        {...props}
        field="goals"
        legend="Ziele"
        hint="Bis zu drei."
        addLabel="Ziel hinzufügen"
        itemLabel={(it, i) => `Ziel ${it.kind || i + 1}`}
        renderExtra={(it, i, { items, setItems, update }) => (
          <>
            {items.length > 1 && (i === 0 ? <span className="goal-main-tag">Hauptziel</span> : (
              <button type="button" className="goal-main-set" onClick={() => setItems([items[i], ...items.filter((_, j) => j !== i)])}>
                Als Hauptziel festlegen
              </button>
            ))}
            <GoalSteps goal={it} profile={draft} linkableEvents={linkableEvents} onChange={(patch) => update(i, patch)} />
          </>
        )}
        renderItem={(it, set) => (
          <>
            <Select label="Ziel" value={it.kind} options={GOAL_KINDS} allowEmpty={false} onChange={(kind) => set({ kind })} />
            <label className="filter-field">
              <span className="filter-label">Bereich</span>
              <input
                list="profile-goal-fields"
                value={it.field}
                maxLength={80}
                placeholder="z. B. Consulting"
                onChange={(e) => set({ field: e.target.value })}
              />
            </label>
            <Select label="Bis wann" value={it.horizon} options={GOAL_HORIZONS} onChange={(horizon) => set({ horizon })} />
            <Text label="Notiz (optional)" value={it.note} max={LIMITS.goalNote} onChange={(note) => set({ note })} />
          </>
        )}
      />
      <datalist id="profile-goal-fields">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </>
  );
}

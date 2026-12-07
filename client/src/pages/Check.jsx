import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import QuestionStep from '../components/check/QuestionStep';
import Result from '../components/check/Result';
import SectionTabs from '../components/SectionTabs';
import '../components/check/check.css';
import { mergeProfile } from '../lib/check/merge';
import { QUESTIONS } from '../lib/check/questions';
import { evaluate, isComplete } from '../lib/check/scoring';
import { EVENT_TABS } from '../lib/sections';
import { isActive, loadProfile, saveProfile } from '../lib/matching/profile';

// Gleiche Kategorien wie auf der Seite; Rückfall, falls die Liste nicht lädt
const FALLBACK_CATEGORIES = [
  'Workshop & Case Study', 'Hackathon', 'Networking', 'Consulting', 'Banking & Finance', 'Start-up & Venture Capital',
  'Corporate & Industry', 'Legal', 'Messen & Karrieretage', 'Bildung & Vortrag', 'Sonstiges',
];

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Arbeitsstil-Check: 9 Fragen, Ergebnis, Übernahme ins Profil. Die Antworten bleiben im Arbeitsspeicher dieser
// Seite; gespeichert wird nur das Ergebnis im Profil (im Browser). An den Server geht nichts.
export default function Check() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [answers, setAnswers] = useState({});
  const [step, setStep] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const existing = useMemo(() => loadProfile(browserStorage()), []);

  useEffect(() => {
    api.getCategories().then((c) => Array.isArray(c) && c.length && setCategories(c)).catch(() => {});
  }, []);

  const done = step >= QUESTIONS.length;
  const result = useMemo(() => (done && isComplete(answers) ? evaluate(answers, { knownCategories: categories }) : null), [done, answers, categories]);

  function apply(adopted, mode, style) {
    const profile = mergeProfile(existing, adopted, { mode, style: { ...style, takenAt: new Date().toISOString().slice(0, 10) } });
    const stored = saveProfile(browserStorage(), profile, { categories });
    if (!stored) {
      setSaveError(true);
      return;
    }
    navigate('/fuer-dich');
  }

  function restart() {
    setAnswers({});
    setStep(0);
    setSaveError(false);
  }

  return (
    <div className="check-page">
      <SectionTabs tabs={EVENT_TABS} label="Events" />
      {!done && (
        <div className="page-intro">
          <h1>Arbeitsstil-Check</h1>
          <p className="hint">
            9 kurze Fragen, etwa 2 Minuten. Deine Antworten bleiben auf diesem Gerät, nur das Ergebnis landet in deinem Profil.{' '}
            <Link to="/fuer-dich">Zurück zu „Für dich“</Link>
          </p>
        </div>
      )}
      {!done && (
        <QuestionStep
          key={QUESTIONS[step].id}
          question={QUESTIONS[step]}
          value={answers[QUESTIONS[step].id]}
          onChange={(v) => setAnswers((a) => ({ ...a, [QUESTIONS[step].id]: v }))}
          onNext={() => {
            const q = QUESTIONS[step];
            if (q.type === 'multi' && !Array.isArray(answers[q.id])) setAnswers((a) => ({ ...a, [q.id]: [] }));
            setStep((s) => s + 1);
          }}
          onBack={() => setStep((s) => Math.max(0, s - 1))}
          index={step}
          total={QUESTIONS.length}
          canGoBack={step > 0}
        />
      )}
      {done && result && <Result result={result} hasProfile={isActive(existing)} onApply={apply} onRestart={restart} saveError={saveError} />}
      {done && !result && (
        <p className="error">
          Es fehlen Antworten. <button type="button" className="link-button" onClick={restart}>Von vorn beginnen</button>
        </p>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import NetworkTabs from '../components/NetworkTabs';
import IconButton from '../components/IconButton';
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon } from '../components/Icons';

// „So funktioniert's“: kurze animierte Abläufe zum Netzwerk. Reine Darstellung, keine Daten, kein Abruf.
// Jeder Ablauf hat 3 bis 4 Schritte; ein kleiner Bildschirm zeigt, was man sieht. Nach 4 Sekunden springt der nächste Schritt auf,
// mit „Pause“ oder einem Klick auf einen Schritt bleibt er stehen. Bei „weniger Bewegung“ läuft nichts von selbst.

const QR_CELLS = [
  1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0, 0, 1,
];

function Qr() {
  return (
    <div className="tut-qr" aria-hidden="true">
      {QR_CELLS.map((on, i) => (
        <span key={i} className={on ? 'on' : undefined} />
      ))}
    </div>
  );
}

function Person({ name, hint, tone = 'a' }) {
  return (
    <div className={`tut-person tone-${tone}`}>
      <span className="tut-avatar" aria-hidden="true">
        {name[0]}
      </span>
      <span>
        <strong>{name}</strong>
        {hint && <small>{hint}</small>}
      </span>
    </div>
  );
}

const FLOWS = [
  {
    id: 'qr',
    title: 'Jemanden zu deinen Kontakten hinzufügen',
    intro: 'Du triffst jemanden im Hörsaal oder auf einem Event. In Sekunden seid ihr verbunden, ohne Nachnamen zu tippen.',
    steps: [
      {
        title: 'Auf „+ Kontakt“ tippen',
        text: 'Unter Netzwerk → Kontakte findest du oben den Knopf „+ Kontakt“.',
        screen: (
          <div className="tut-screen">
            <div className="tut-bar">
              <b>Kontakte</b>
              <span className="tut-btn tut-pulse">+ Kontakt</span>
            </div>
            <Person name="Mira" hint="Level 3" tone="a" />
            <Person name="Jonas" hint="Level 2" tone="b" />
          </div>
        ),
      },
      {
        title: 'Code zeigen',
        text: 'Wähle „Persönlich“ für den festen Code oder „Event“, wenn du auf einem Treffen bist. Der Event-Code gilt 24 Stunden und merkt sich, wo ihr euch getroffen habt.',
        screen: (
          <div className="tut-screen">
            <div className="tut-chips">
              <span className="on">Persönlich</span>
              <span>Event</span>
            </div>
            <Qr />
            <small className="tut-cap">Zeig den Code oder schick den Link</small>
          </div>
        ),
      },
      {
        title: 'Die andere Person scannt',
        text: 'Mit der Handykamera scannen. Der Link öffnet sich im Student Hub. Wer noch kein Konto hat, braucht dafür zuerst einen Zugangscode.',
        screen: (
          <div className="tut-screen tut-scan">
            <Qr />
            <span className="tut-scanline" aria-hidden="true" />
            <small className="tut-cap">Scannen …</small>
          </div>
        ),
      },
      {
        title: 'Verbunden',
        text: 'Beide sehen die Anfrage und bestätigen. Danach steht der Kontakt in der Liste. Eine private Notiz sieht nur ihr selbst.',
        screen: (
          <div className="tut-screen tut-done">
            <span className="tut-check" aria-hidden="true">
              ✓
            </span>
            <strong>Ihr seid verbunden</strong>
            <Person name="Mira" hint="Notiz: Karrieremesse" tone="a" />
          </div>
        ),
      },
    ],
  },
  {
    id: 'import',
    title: 'Kontakte aus LinkedIn mitbringen',
    intro: 'Du lädst deine eigene LinkedIn-Datei hoch. Sie wird nur in deinem Browser gelesen. Wir speichern sie nicht.',
    steps: [
      {
        title: 'Daten bei LinkedIn anfordern',
        text: 'Bei LinkedIn: Einstellungen → Datenschutz → „Eine Kopie deiner Daten anfordern“ → „Kontakte“ wählen. Die Datei kommt per E-Mail, das kann etwas dauern.',
        screen: (
          <div className="tut-screen">
            <div className="tut-list">
              <span>Beiträge</span>
              <span className="on">Kontakte</span>
              <span>Nachrichten</span>
            </div>
            <span className="tut-btn tut-pulse">Archiv anfordern</span>
          </div>
        ),
      },
      {
        title: 'Datei laden',
        text: 'Im Student Hub unter Netzwerk → Kontakte → „Importieren“ die ZIP-Datei auswählen. Auch eine CSV- oder vCard-Datei geht.',
        screen: (
          <div className="tut-screen tut-drop">
            <span className="tut-file tut-fall" aria-hidden="true">
              ZIP
            </span>
            <div className="tut-dropzone">Datei auswählen</div>
          </div>
        ),
      },
      {
        title: 'Im Browser auswerten',
        text: 'Aus den Kontakten werden nur Prüfwerte gebildet. Namen und Adressbuch verlassen dein Gerät nicht.',
        screen: (
          <div className="tut-screen">
            <div className="tut-hash" aria-hidden="true">
              <span>a3f9…</span>
              <span>7c1e…</span>
              <span>b02d…</span>
            </div>
            <small className="tut-cap">Nur Prüfwerte, kein Adressbuch</small>
          </div>
        ),
      },
      {
        title: 'Treffer vernetzen',
        text: 'Du siehst nur Mitglieder, die selbst „auffindbar“ eingestellt haben. Jeden Treffer vernetzt du mit einem Tipp, die Person muss zustimmen.',
        screen: (
          <div className="tut-screen">
            <b className="tut-h">Gefunden (2)</b>
            <Person name="Lena" hint="Vernetzen" tone="a" />
            <Person name="Tarek" hint="Vernetzen" tone="b" />
          </div>
        ),
      },
    ],
  },
  {
    id: 'warm',
    title: 'Über einen gemeinsamen Kontakt vorgestellt werden',
    intro: 'Statt eine Fremde oder einen Fremden anzuschreiben, bittest du jemanden, den ihr beide kennt, um eine Vorstellung.',
    steps: [
      {
        title: 'Gemeinsame Kontakte ansehen',
        text: 'Auf dem Profil steht, über wen ihr verbunden seid. Das sehen nur Mitglieder, die „über gemeinsame Kontakte erreichbar“ eingeschaltet haben.',
        screen: (
          <div className="tut-screen">
            <Person name="Sophie" hint="2 gemeinsame Kontakte" tone="b" />
            <div className="tut-path" aria-hidden="true">
              <span>Du</span>
              <i />
              <span className="mid">Mira</span>
              <i />
              <span>Sophie</span>
            </div>
          </div>
        ),
      },
      {
        title: 'Vorstellen lassen',
        text: 'Tippe auf „Vorstellen lassen“, wähle den Grund und, wenn du magst, schreibe einen Satz dazu.',
        screen: (
          <div className="tut-screen">
            <span className="tut-btn tut-pulse">Vorstellen lassen</span>
            <div className="tut-chips">
              <span className="on">gleiches Ziel</span>
              <span>gleiche Branche</span>
              <span>gleiches Event</span>
            </div>
          </div>
        ),
      },
      {
        title: 'Dein Kontakt entscheidet',
        text: 'Mira bekommt die Bitte unter „Bitten um Vorstellung“ und kann annehmen oder ablehnen. Du kannst bis zu 5 Bitten pro Woche stellen.',
        screen: (
          <div className="tut-screen">
            <div className="tut-card">
              <small>Bitte von dir an Sophie</small>
              <div className="tut-row">
                <span className="tut-btn tut-pulse">Annehmen</span>
                <span className="tut-btn ghost">Ablehnen</span>
              </div>
            </div>
          </div>
        ),
      },
      {
        title: 'Beide stimmen zu',
        text: 'Sophie bekommt die Vorstellung und entscheidet selbst. Sagt sie ja, seid ihr verbunden.',
        screen: (
          <div className="tut-screen tut-done">
            <span className="tut-check" aria-hidden="true">
              ✓
            </span>
            <strong>Vorgestellt</strong>
            <small className="tut-cap">Du und Sophie, über Mira</small>
          </div>
        ),
      },
    ],
  },
  {
    id: 'einladen',
    title: 'Jemanden auf den Student Hub einladen',
    intro: 'Ab Level 2 darfst du insgesamt 5 Personen einladen. Wer dabei ist, kommt mit deinem Link direkt ans Ziel.',
    steps: [
      {
        title: 'Einladung erzeugen',
        text: 'Unter Netzwerk → Kontakte → „+ Kontakt“ findest du „Auf den Student Hub einladen“. Ein Tipp erzeugt eine Einladung. Daneben siehst du, wie viele von 5 übrig sind.',
        screen: (
          <div className="tut-screen">
            <b className="tut-h">Einladen (4 von 5 übrig)</b>
            <span className="tut-btn tut-pulse">Einladung erzeugen</span>
          </div>
        ),
      },
      {
        title: 'Link teilen',
        text: 'Du bekommst einen Link mit fertigem Zugangscode. Schick ihn per Nachricht. Der Code gilt einmal und läuft nicht ab.',
        screen: (
          <div className="tut-screen">
            <div className="tut-card">
              <small>offen</small>
              <code>ABCD-EFGH-JKLM</code>
              <span className="tut-btn tut-pulse">Link kopieren</span>
            </div>
          </div>
        ),
      },
      {
        title: 'Die Person meldet sich an',
        text: 'Der Link öffnet „Registrieren“ mit eingetragenem Code. Die Person gibt ihre E-Mail ein und bestätigt den Code aus der Mail.',
        screen: (
          <div className="tut-screen">
            <div className="tut-toggle on">
              <span>Zugangscode vorausgefüllt</span>
              <i />
            </div>
            <span className="tut-btn">Registrieren</span>
          </div>
        ),
      },
      {
        title: 'Vernetzen',
        text: 'Ihr bekommt euch gegenseitig als Vorschlag zum Vernetzen. Du siehst „eingelöst“, den Namen aber erst, wenn ihr verbunden seid. Die E-Mail siehst du nie. Eine noch offene Einladung kannst du zurückziehen.',
        screen: (
          <div className="tut-screen tut-done">
            <span className="tut-check" aria-hidden="true">
              ✓
            </span>
            <strong>Eingelöst</strong>
            <Person name="Ben" hint="Vorschlag: Vernetzen" tone="b" />
          </div>
        ),
      },
    ],
  },
  {
    id: 'privat',
    title: 'Selbst bestimmen, wer was sieht',
    intro: 'Alles Optionale ist beim Start aus. Du schaltest ein, was du teilen möchtest, und kannst es jederzeit zurücknehmen.',
    steps: [
      {
        title: 'Sichtbarkeit öffnen',
        text: 'Unter Ich → Sichtbarkeit findest du alle Schalter an einer Stelle.',
        screen: (
          <div className="tut-screen">
            <div className="tut-tabs">
              <span>Profil</span>
              <span>Zusagen</span>
              <span className="on">Sichtbarkeit</span>
            </div>
          </div>
        ),
      },
      {
        title: 'Auffindbar machen',
        text: 'Nur wenn du „auffindbar“ einschaltest, können andere dich über ihre Kontaktliste finden. Vorher nie.',
        screen: (
          <div className="tut-screen">
            <div className="tut-toggle on">
              <span>Über Kontaktlisten auffindbar</span>
              <i />
            </div>
            <div className="tut-toggle">
              <span>Über gemeinsame Kontakte erreichbar</span>
              <i />
            </div>
          </div>
        ),
      },
      {
        title: 'Nur Kontakte sehen mehr',
        text: 'Deinen LinkedIn-Link sehen nur deine Kontakte. Wer nicht verbunden ist, sieht ihn nicht.',
        screen: (
          <div className="tut-screen">
            <Person name="Mira" hint="verbunden: sieht den Link" tone="a" />
            <Person name="Fremd" hint="nicht verbunden: kein Link" tone="b" />
          </div>
        ),
      },
    ],
  },
];

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function Flow({ flow }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const timer = useRef(null);
  const count = flow.steps.length;
  useEffect(() => {
    if (!playing) return undefined;
    timer.current = setTimeout(() => setStep((s) => (s + 1) % count), 4000);
    return () => clearTimeout(timer.current);
  }, [playing, step, count]);
  const go = (i) => {
    setPlaying(false);
    setStep((i + count) % count);
  };
  const cur = flow.steps[step];
  return (
    <section className="tut-flow" aria-labelledby={`tut-${flow.id}`}>
      <h2 id={`tut-${flow.id}`} className="day-heading">
        {flow.title}
      </h2>
      <p className="hint">{flow.intro}</p>
      <div className="tut-stage">
        <div className="tut-phone" aria-hidden="true">
          <div key={`${flow.id}-${step}`} className="tut-anim">
            {cur.screen}
          </div>
        </div>
        <div className="tut-text">
          <ol className="tut-steps">
            {flow.steps.map((s, i) => (
              <li key={s.title} className={i === step ? 'is-active' : i < step ? 'is-past' : undefined}>
                <button type="button" onClick={() => go(i)} aria-current={i === step ? 'step' : undefined}>
                  <span className="tut-num">{i + 1}</span>
                  {s.title}
                </button>
                {i === step && <p>{s.text}</p>}
              </li>
            ))}
          </ol>
          <div className="tut-controls">
            <IconButton icon={ChevronLeftIcon} label="Zurück" onClick={() => go(step - 1)} />
            <IconButton icon={ChevronRightIcon} label="Weiter" onClick={() => go(step + 1)} />
            <IconButton icon={playing ? PauseIcon : PlayIcon} label={playing ? 'Pause' : 'Abspielen'} onClick={() => setPlaying((p) => !p)} aria-pressed={playing} />
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Anleitung() {
  return (
    <div className="tut-page">
      <NetworkTabs />
      <header className="page-intro">
        <h1>So funktioniert das Netzwerk</h1>
        <p className="hint">
          Fünf kurze Abläufe zum Anschauen. Klick auf einen Schritt, um ihn in Ruhe zu lesen. Dein Kontaktbuch bleibt bei dir, und andere sehen nur, was du freigibst. Mehr dazu in der{' '}
          <Link to="/datenschutz">Datenschutzerklärung</Link>.
        </p>
      </header>
      {FLOWS.map((f) => (
        <Flow key={f.id} flow={f} />
      ))}
    </div>
  );
}

import { Link } from 'react-router-dom';

const CONTACT = 'consulting@laurenz-polanski.de';

export default function Datenschutz() {
  return (
    <article className="legal-page">
      <h1>Datenschutz</h1>
      <p>
        Student Hub ist ein privates, nicht-kommerzielles Projekt. Es gibt keine Nutzerkonten, kein Tracking und keine
        Auswertung durch KI.
      </p>

      <h2>Verantwortlich und Kontakt für Auskunft und Löschung</h2>
      <p>
        Laurenz Polanski (Anschrift siehe <Link to="/impressum">Impressum</Link>). Fragen zum Datenschutz, Auskunft über gespeicherte Daten oder Löschung: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>

      <h2>Welche Daten werden gespeichert?</h2>
      <h3>Events</h3>
      <p>
        Öffentlich zugängliche Veranstaltungsinfos (Titel, Datum, Ort, Link) sowie bei Einreichungen optional der Name der
        einreichenden Person.
      </p>
      <h3>Stellen (Jobs & Praktika)</h3>
      <ul>
        <li>Angaben zur Stelle (Firma, Beschreibung, Rahmenbedingungen, Vibe-Einschätzung, Antworten auf Leitfragen).</li>
        <li>
          Optional: Name und Empfehlungstext der empfehlenden Person sowie Name, Rolle und E-Mail-Adresse einer
          Ansprechperson. Die E-Mail-Adresse wird nur mit ausdrücklicher Einwilligung gespeichert und angezeigt.
        </li>
        <li>Optional: Name der einreichenden Person. Er dient nur der Moderation und wird nicht öffentlich angezeigt.</li>
      </ul>
      <p>
        Wer eine Stelle einreicht, bestätigt, dass die genannten Personen mit der Veröffentlichung einverstanden sind
        (Art. 6 Abs. 1 lit. a DSGVO). Die Einwilligung kann jederzeit per E-Mail an die oben genannte Adresse widerrufen
        werden, die Angaben werden dann entfernt.
      </p>

      <h2>Persönliches Profil („Für dich“)</h2>
      <p>
        Unter „Events → Für dich“ können Sie ein Interessenprofil anlegen (Kategorien, Schlagwörter, Städte, Format,
        Zeitraum). Es wird ausschließlich im Speicher Ihres Browsers (localStorage) abgelegt und nie an unseren Server
        übertragen. Auch die Empfehlungen werden in Ihrem Browser berechnet: Ihr Browser lädt dieselbe Event-Liste wie
        alle anderen Besucher und sortiert sie lokal. Wir erfahren also nicht, was in Ihrem Profil steht.
      </p>
      <p>
        Das Speichern erfolgt nur, wenn Sie das Profil selbst anlegen, und ist für diese von Ihnen gewünschte Funktion
        unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Sie können das Profil jederzeit über „Profil löschen“ entfernen
        oder indem Sie die Website-Daten in Ihrem Browser löschen.
      </p>
      <p>
        Der „Arbeitsstil-Check“ stellt neun kurze Fragen zu Ihren Vorlieben bei Events. Ihre Antworten werden nur in dieser
        Seite im Arbeitsspeicher Ihres Browsers verarbeitet und weder gespeichert noch übertragen. In Ihrem Profil bleibt
        nur das Ergebnis (Ihr Typ, drei Achsenwerte und die von Ihnen übernommenen Vorschläge). Der Check trifft keine
        Aussage über Ihre Persönlichkeit.
      </p>

      <h2>Merkliste und Kalenderdateien</h2>
      <p>
        Mit dem Stern bei einem Event können Sie es merken. Die Merkliste liegt ausschließlich im Speicher Ihres Browsers
        (localStorage); gespeichert werden die Nummer des Events und ein kurzer Auszug (Titel, Datum, Ort, Link, Quelle,
        Kategorie, gekürzte Beschreibung). Sie wird nie an unseren Server übertragen. Das Speichern geschieht nur auf Ihren
        Klick und ist für diese von Ihnen gewünschte Funktion unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Sie können
        Einträge über den Stern, „Alle entfernen“ oder durch Löschen der Website-Daten entfernen; vergangene Events löschen
        wir aus Ihrer Liste 14 Tage nach dem Ende selbst.
      </p>
      <p>
        „In Kalender“ erzeugt eine Kalenderdatei (.ics) direkt in Ihrem Browser. Dabei wird nichts an uns oder Dritte
        gesendet; was Ihre Kalender-App mit der Datei macht, richtet sich nach deren Datenschutzhinweisen.
      </p>

      <h2>Karte (OpenStreetMap)</h2>
      <p>
        In der Kartenansicht der Events kann eine Karte von OpenStreetMap angezeigt werden. Sie wird erst geladen, wenn
        Sie auf „Karte laden“ klicken. Dann holt Ihr Browser die Kartenbilder direkt bei der OpenStreetMap Foundation
        (St John’s Innovation Centre, Cowley Road, Cambridge, CB4 0WS, Vereinigtes Königreich). Diese erfährt dabei Ihre
        IP-Adresse, Angaben zu Browser, Gerät und Betriebssystem, die Adresse dieser Website (nur die Domain), Datum und
        Uhrzeit sowie den betrachteten Kartenausschnitt. Zur Auslieferung der Kartenbilder setzt der Anbieter ein Netz von
        Verteilservern ein.
      </p>
      <ul>
        <li>
          Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Für das Vereinigte Königreich besteht ein
          Angemessenheitsbeschluss der Europäischen Kommission.
        </li>
        <li>
          Nur wenn Sie „Wahl merken“ ankreuzen, speichert Ihr Browser die Einwilligung. Mit „Karte wieder ausblenden“
          widerrufen Sie sie, und der gespeicherte Eintrag wird gelöscht.
        </li>
        <li>
          Informationen des Anbieters:{' '}
          <a href="https://osmfoundation.org/wiki/Privacy_Policy" target="_blank" rel="noopener noreferrer">
            Datenschutzhinweise der OpenStreetMap Foundation
          </a>
          .
        </li>
      </ul>
      <p>Die Ortsangaben der Events werden zur Platzierung auf der Karte nicht an Dritte geschickt.</p>

      <h2>Besucherstatistik</h2>
      <p>
        Zur Reichweitenmessung zählen wir Seitenaufrufe und die Verweildauer, ganz ohne Cookies, ohne Speicherung im
        Browser und ohne Dienste von Drittanbietern. Die Messung läuft auf unserem eigenen Server.
      </p>
      <ul>
        <li>
          Gespeichert werden der aufgerufene Seitenbereich (z. B. „Materialien“), das Datum, die Uhrzeit auf die Stunde
          genau, die Verweildauer und eine grobe Gerätekategorie (Handy, Tablet, Desktop oder Sonstige). Nicht gespeichert
          werden IP-Adresse, die Browserkennung selbst, Herkunftsseite oder Standort.
        </li>
        <li>
          Um einen Besucher am selben Tag nur einmal zu zählen, wird aus IP-Adresse und Browserangaben kurzzeitig ein
          Kennwert berechnet. Er nutzt einen zufälligen Schlüssel, der nur im Arbeitsspeicher liegt und täglich
          wechselt. Ab dem nächsten Tag lässt sich der Kennwert deshalb keiner Person mehr zuordnen und nicht mit
          anderen Tagen verknüpfen.
        </li>
        <li>
          Einzelne Aufrufe werden nach spätestens zwei Tagen zu Tageswerten zusammengefasst, die Kennwerte werden dabei
          gelöscht. Die Tageswerte löschen wir nach etwa 13 Monaten.
        </li>
        <li>
          Wenn Ihr Browser „Do Not Track“ oder „Global Privacy Control“ sendet, wird nichts gemessen. Der Admin-Bereich
          wird nicht gemessen.
        </li>
      </ul>
      <p>
        Rechtsgrundlage ist unser berechtigtes Interesse an einer bedarfsgerechten Gestaltung und Weiterentwicklung der
        Seite (Art. 6 Abs. 1 lit. f DSGVO). Da die Statistik keine Informationen auf Ihrem Gerät speichert oder ausliest,
        ist keine Einwilligung nötig.
      </p>

      <h2>Speicherdauer</h2>
      <p>
        Stellen werden nach Ablauf der Bewerbungsfrist bzw. spätestens 90 Tage nach der letzten Aktualisierung nicht mehr
        angezeigt. Auf Anfrage werden sie vollständig gelöscht.
      </p>

      <h2>Hosting</h2>
      <p>
        Die Website wird auf einem Server von Google Cloud betrieben. Beim Aufruf werden technisch notwendige Daten
        (z. B. IP-Adresse) in Server-Logs verarbeitet. Die Schriftart wird von diesem Server selbst ausgeliefert, es werden keine Schriften von Drittanbietern geladen.
      </p>
    </article>
  );
}

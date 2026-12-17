import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';

const CONTACT = 'consulting@laurenz-polanski.de';

export default function Datenschutz() {
  const { status } = useAuth();
  const accountsOn = status === 'anon' || status === 'user';
  return (
    <article className="legal-page">
      <h1>Datenschutz</h1>
      <p>
        Student Hub ist ein privates, nicht-kommerzielles Projekt.{' '}
        {accountsOn
          ? 'Ein Konto ist freiwillig und nur mit Zugangscode möglich. Es gibt kein Tracking und keine Auswertung durch KI.'
          : 'Es gibt keine Nutzerkonten, kein Tracking und keine Auswertung durch KI.'}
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

      <h2>Persönliches Profil („Für dich“ und „Profil“)</h2>
      <p>
        Unter „Profil“ können Sie ein Profil anlegen: Interessen (Kategorien, Schlagwörter, Städte, Format, Zeitraum) und
        freiwillig Angaben zu Studium, Erfahrung, Fähigkeiten, Sprachen und Zielen. Es wird ausschließlich im Speicher Ihres
        Browsers (localStorage) abgelegt und nicht an unseren Server übertragen. Haben Sie ein Konto und sind angemeldet,
        wird es beim Speichern zusätzlich verschlüsselt in Ihrem Konto abgelegt, damit es auf anderen Geräten verfügbar ist
        (siehe „Konto“); ohne Anmeldung bleibt es allein im Browser. Auch die Empfehlungen werden in Ihrem Browser berechnet: Ihr Browser lädt dieselbe Event-Liste wie
        alle anderen Besucher und sortiert sie lokal. Für die Empfehlungen selbst braucht der Server Ihr Profil nicht.
      </p>
      <p>
        Das Speichern erfolgt nur, wenn Sie das Profil selbst anlegen, und ist für diese von Ihnen gewünschte Funktion
        unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Sie können das Profil jederzeit über „Profil löschen“ entfernen
        oder indem Sie die Website-Daten in Ihrem Browser löschen.
      </p>
      <p>
        <strong>CV einlesen (Beta):</strong> Auf „Profil“ können Sie einen Lebenslauf als PDF oder als eingefügten Text
        einlesen lassen, um Ihr Profil schneller auszufüllen. Die Datei und der Text werden ausschließlich in Ihrem Browser
        ausgewertet, nicht hochgeladen und nicht gespeichert; wir sehen weder die Datei noch den Text. Die Auswertung folgt
        festen Regeln und kommt ohne künstliche Intelligenz aus, deshalb ist sie nicht immer genau. Übernommen werden nur
        Studium, Erfahrung, Fähigkeiten, Sprachen und Interessen, und erst, wenn Sie die Vorschläge bestätigen und das Profil
        speichern. Zeilen mit E-Mail-Adresse, Telefonnummer, Adresse oder Geburtsdatum werden übersprungen. Im Profil bleibt
        nur, auf welchem Weg und an welchem Tag Sie importiert haben, nicht der Inhalt des Lebenslaufs.
      </p>
      <p>
        Wenn Sie den Weg „Mit deiner eigenen KI“ wählen, kopieren Sie einen Text in einen KI-Dienst Ihrer Wahl und geben dort
        Ihren Lebenslauf selbst ein. Er geht dann an den Anbieter dieses Dienstes. Das entscheiden und verantworten Sie; wir
        sind daran nicht beteiligt und erhalten nichts davon. Die eingefügte Antwort wird nur in Ihrem Browser geprüft und
        nicht aufbewahrt.
      </p>
      <p>
        <strong>Ziele und Schritte:</strong> Im Profil können Sie zu Ihren Zielen eigene Schritte festlegen und abhaken. Sie
        gehören zu Ihrem Profil und werden wie dieses nur in Ihrem Browser gespeichert, auf Wunsch verschlüsselt in Ihrem
        Konto. Der „Fortschritt“ wird nur aus Ihren abgehakten Schritten in Ihrem Browser berechnet. Wenn Sie sich Schritte
        von Ihrer eigenen KI vorschlagen lassen, kopieren Sie einen Text mit Ihrem Ziel, Bereich und Zeitraum in einen
        KI-Dienst Ihrer Wahl; Studienrichtung und Fähigkeiten nur, wenn Sie das ausdrücklich anhaken. Er geht dann an den
        Anbieter dieses Dienstes; wir sind daran nicht beteiligt und erhalten nichts davon. Die eingefügte Antwort wird nur
        in Ihrem Browser geprüft, Kontaktdaten werden aussortiert, und übernommen wird nur, was Sie auswählen.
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
        Kategorie, gekürzte Beschreibung). Ohne Anmeldung wird sie nicht an unseren Server übertragen; mit Konto wird sie zusätzlich
        verschlüsselt im Konto abgelegt, damit sie auf anderen Geräten verfügbar ist. Das Speichern ist für diese von Ihnen gewünschte Funktion unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Sie können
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

      {accountsOn && (
        <>
          <h2>Konto (optional)</h2>
          <p>
            Ein Konto ist freiwillig. Wer keines anlegt, nutzt Student Hub wie bisher ohne Anmeldung. Zweck ist, dass Sie sich
            ohne Passwort per E-Mail anmelden und Merkliste und Profil auf Wunsch geräteübergreifend nutzen können
            (Art. 6 Abs. 1 lit. b DSGVO). Konten gibt es ab 16 Jahren.
          </p>
          <h3>Gespeicherte Daten</h3>
          <ul>
            <li>E-Mail-Adresse (verschlüsselt gespeichert) und die Herkunft Ihres Zugangscodes (z. B. die Gruppe, die Sie eingeladen hat).</li>
            <li>Zeitpunkt Ihrer Zustimmung und der Altersbestätigung (nicht der Wortlaut), Zeitpunkt von Anmeldungen.</li>
            <li>
              Merkliste und Profil, nur wenn Sie sie selbst im Konto speichern. <strong>Abweichend</strong> von den Abschnitten
              „Persönliches Profil“ und „Merkliste“ liegen diese Daten dann auf unserem Server, verschlüsselt (wie die
              E-Mail-Adresse). Ohne Ihren Klick bleiben sie auf Ihrem Gerät.
            </li>
            <li>
              Teilnahmen und XP, nur wenn Sie sie selbst eintragen: Event-Nummer samt Titel, Datum und Kategorie, Status („ich gehe
              hin“ oder „war dabei“), ein optionaler kurzer Nachweistext (verschlüsselt gespeichert) und die dafür gebuchten XP-Punkte.
              XP berechnet allein der Server; sie sind privat und für niemanden sonst sichtbar.
            </li>
            <li>
              Öffentliches Profil, nur wenn Sie es selbst anlegen und freigeben: Anzeigename (ein Pseudonym genügt), Kurztext,
              Arbeitstyp, optional Studienfach, Stadt und Zielarten sowie Ihr Level. Sichtbar ist es dann für angemeldete
              Mitglieder, nicht für Blockierte. Teilnahmen („Wer ist dabei“) und Rangliste geben Sie getrennt frei. Sie können alles
              jederzeit zurücknehmen. Wer ein Profil meldet, dessen Meldung wird gespeichert; der Betreiber kann Profile ausblenden.
            </li>
            <li>
              Kontakte und Rangliste, nur wenn Sie sich vernetzen oder die Rangliste freigeben: Wer mit wem vernetzt ist (nur für die
              Beteiligten sichtbar) und, bei Freigabe, Ihr Name, Level und Ihre XP in der Rangliste für angemeldete Mitglieder.
              Dazu gehören Einladungscodes zum Vernetzen (verschlüsselt, mit Ablauf), Ihre privaten Notizen zu Kontakten (verschlüsselt, nur für
              Sie sichtbar), Vorstellungen zwischen zwei Ihrer Kontakte (beide müssen zustimmen) und, wenn Sie es eintragen, der Link zu Ihrem
              LinkedIn-Profil, den nur Ihre Kontakte sehen. Wenn Sie „Über gemeinsame Kontakte erreichbar“ einschalten (Standard: aus),
              sehen andere Mitglieder mit derselben Einstellung, welche Kontakte Sie gemeinsam haben, und können sich über diesen Kontakt
              vorstellen lassen. Diese Wege werden nicht gespeichert, nur die Bitte um Vorstellung (verschlüsselter Satz, 14 Tage).
            </li>
            <li>
              Einladungen auf die Plattform, nur wenn ein Mitglied ab Level 2 eine Person einlädt: Die Einladung ist ein einmal nutzbarer
              Zugangscode, der verschlüsselt gespeichert wird, solange er offen ist. Gespeichert wird, wer eingeladen hat. Die eingeladene Person
              erhält dieselbe Herkunft wie die einladende Person. Die einladende Person sieht nie die E-Mail-Adresse der eingeladenen Person und
              deren Namen erst nach dem Vernetzen. Beide bekommen den jeweils anderen als Vorschlag zum Vernetzen. Jedes Mitglied hat höchstens
              5 Einladungen.
            </li>
            <li>
              Kontakte importieren und „auffindbar“, nur wenn Sie es selbst einschalten bzw. nutzen: Eine importierte Kontaktliste (z. B. der
              LinkedIn-Export) wird nur in Ihrem Browser gelesen und weder hochgeladen noch gespeichert. Zum Abgleich gehen ausschließlich
              Prüfwerte (SHA-256) von E-Mail-Adressen und LinkedIn-Kennungen an den Server; sie werden dort sofort mit den Werten von Mitgliedern
              verglichen und nicht aufbewahrt. Wer „auffindbar“ einschaltet (Standard: aus), dessen E-Mail-Adresse und LinkedIn-Kennung werden
              als gesalzene Prüfwerte gespeichert, bis die Einstellung ausgeschaltet oder das Konto gelöscht wird. Treffer sehen nur Name und
              Level und können eine Anfrage senden.
            </li>
            <li>
              Anmeldung mit LinkedIn, nur wenn Sie Ihr Konto selbst verknüpfen: LinkedIn teilt uns dabei eine Kennung mit. Wir speichern nur einen
              Suchwert dieser Kennung, keinen Namen, kein Foto und kein Zugriffstoken, und führen Konten nie anhand der E-Mail-Adresse zusammen.
              Sie können die Verknüpfung jederzeit unter „Mein Konto“ lösen. Beim Anmelden verarbeitet LinkedIn Ihre Daten nach eigener Datenschutzerklärung.
            </li>
            <li>
              Projekte und Empfehlungen, nur wenn Sie sie selbst anlegen: Projekttexte und wer mitmacht (für angemeldete Mitglieder
              mit freigegebenem Profil sichtbar) sowie Empfehlungstexte (verschlüsselt gespeichert, auf Ihrem Profil erst nach Ihrer
              eigenen Freigabe sichtbar).
            </li>
            <li>Je Sitzung: gekürzte IP-Adresse, Gerätekategorie und Zeitpunkte. Sie sehen und beenden Ihre Sitzungen im Konto.</li>
            <li>Ein Sicherheitsprotokoll (z. B. fehlgeschlagene Anmeldungen, gekürzte IP-Adresse) zur Abwehr von Angriffen.</li>
          </ul>
          <h3>Cookies</h3>
          <p>
            Nach der Anmeldung setzen wir ein technisch notwendiges Sitzungs-Cookie (<code>__Host-sid</code>, nur für diese
            Seite, nicht auslesbar durch Skripte). Während der Anmeldung gilt kurz ein zweites Cookie, das den Code an Ihren
            Browser bindet. Dafür ist keine Einwilligung nötig (§ 25 Abs. 2 Nr. 2 TDDDG).
          </p>
          <h3>Empfänger und Drittland</h3>
          <p>
            Die Anmelde-E-Mails verschickt die manitu GmbH (St. Wendel, Deutschland) in unserem Auftrag (Auftragsverarbeiter). Gehostet wird bei Google
            Cloud in den USA (Region us-central1). Das ist eine Übermittlung in ein Drittland, abgesichert über den
            Auftragsverarbeitungsvertrag und Standardvertragsklauseln bzw. den EU-US-Datenschutzrahmen. Die Herkunft Ihres
            Zugangscodes geben wir nicht an Dritte weiter.
          </p>
          <h3>Speicherdauer</h3>
          <ul>
            <li>Nicht bestätigte Registrierungen: 24 Stunden. Anmelde-Codes: 10 Minuten.</li>
            <li>Sitzungen: bis zum Ablauf (höchstens 90 Tage) oder bis zur Abmeldung.</li>
            <li>Sicherheitsprotokoll: 90 Tage.</li>
            <li>Konten ohne Anmeldung: 24 Monate. Einen Monat vorher schicken wir Ihnen einen Hinweis.</li>
            <li>Löschen Sie Ihr Konto, ist es sofort weg. In Sicherungskopien kann es noch bis zu 14 Tage vorkommen.</li>
          </ul>
          <h3>Ihre Rechte</h3>
          <p>
            Im Konto können Sie alle Daten herunterladen (Auskunft, Datenübertragbarkeit), sich auf allen Geräten abmelden und das
            Konto löschen. Berichtigung, Einschränkung oder Widerspruch: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. Sie können
            sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, in Sachsen bei der{' '}
            <a href="https://www.datenschutz.sachsen.de/beschwerde-einreichen.html" rel="noopener noreferrer">
              Sächsischen Datenschutz- und Transparenzbeauftragten
            </a>
            .
          </p>
        </>
      )}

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

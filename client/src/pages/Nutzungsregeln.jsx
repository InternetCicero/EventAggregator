import { Link } from 'react-router-dom';

export default function Nutzungsregeln() {
  return (
    <article className="legal-page">
      <h1>Nutzungsregeln</h1>
      <p>
        Student Hub ist ein privates, nicht-kommerzielles Projekt. Ein Konto ist freiwillig und nur mit Zugangscode
        möglich. Mit der Registrierung stimmen Sie diesen Regeln zu.
      </p>
      <ul>
        <li>Gehen Sie respektvoll mit anderen Mitgliedern und den Angaben im Hub um.</li>
        <li>Geben Sie Ihren Zugangscode und Ihre Anmelde-Codes nicht an Dritte weiter.</li>
        <li>Nutzen Sie den Hub nicht, um ihn zu stören, auszuforschen oder automatisiert abzurufen.</li>
        <li>
          Der Betreiber darf Konten sperren oder löschen, etwa bei Missbrauch oder wenn der Zugangscode widerrufen wurde.
        </li>
        <li>Es besteht kein Anspruch auf ein Konto oder dauerhafte Verfügbarkeit.</li>
      </ul>
      <p>
        Wie wir mit Ihren Daten umgehen, steht in der <Link to="/datenschutz">Datenschutzerklärung</Link>.
      </p>
    </article>
  );
}

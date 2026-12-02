/* Zugzwang – legal pages: AGB, Datenschutz, Impressum, Widerruf.
   Operator details come from legal-config.js. These texts are a careful template, not legal advice. */
(function (Z) {
'use strict';
const esc = Z.esc;
const L = window.ZUG_LEGAL || {};
const v = k => esc(L[k] || '');
Z.legalReady = () => ['operator', 'street', 'city', 'email'].every(k => L[k] && !String(L[k]).startsWith('['));
Z.MONTHLY_LIMIT = 30; // CHF per account and 30 days, enforced on the server as well

const addr = () => `${v('operator')}<br>${v('street')}<br>${v('city')}<br>${v('country')}<br>E-Mail: <a href="mailto:${v('email')}">${v('email')}</a>${L.phone ? '<br>Telefon: ' + v('phone') : ''}`;
const PAGES = {
  impressum: { title: 'Impressum', body: () => `
    <h2>Verantwortlich für diese App</h2><p>${addr()}</p>
    ${L.uid ? `<p>UID / MWST-Nummer: ${v('uid')}</p>` : ''}
    <p>Zugzwang ist ein privates Projekt. Entwickelt von einem Schüler, betrieben und verantwortet von der oben genannten Person.</p>
    <h2>Haftung für Links</h2><p>Die App verlinkt auf Angebote anderer (zum Beispiel Lichess, Twitch, Stripe). Für deren Inhalte sind ausschließlich die jeweiligen Anbieter verantwortlich.</p>
    <h2>Urheberrecht</h2><p>Code, Texte und Grafiken von Zugzwang dürfen ohne Erlaubnis nicht kommerziell weiterverwendet werden. Eingebundene freie Software (zum Beispiel Stockfish, GPL) steht unter ihrer eigenen Lizenz.</p>` },

  agb: { title: 'Allgemeine Geschäftsbedingungen', body: () => `
    <p class="note">Stand: ${v('updated')}</p>
    <h2>1. Anbieter und Geltung</h2><p>Diese AGB gelten für die Nutzung der Schach-App Zugzwang und für Käufe darin. Anbieter und Vertragspartner ist ${v('operator')}, ${v('street')}, ${v('city')} (siehe <a href="#impressum">Impressum</a>).</p>
    <h2>2. Leistungen</h2><p>Zugzwang ist kostenlos nutzbar. Optional können virtuelle Edelsteine gekauft werden. Edelsteine lassen sich ausschließlich gegen kosmetische Gegenstände in der App eintauschen (zum Beispiel Figurensätze, Bretter, Rahmen, Titel). Sie verschaffen keinen spielerischen Vorteil.</p>
    <h2>3. Konto</h2><p>Für die Nutzung ist ein Konto mit gültiger E-Mail-Adresse nötig. Pro Person ist ein Konto erlaubt. Halte dein Passwort geheim. Personen unter 18 Jahren dürfen ein Konto nur mit Einverständnis ihrer Eltern oder einer anderen erziehungsberechtigten Person nutzen.</p>
    <h2>4. Edelsteine (virtuelle Güter)</h2><ul>
      <li>Edelsteine sind kein Geld und keine Währung. Mit dem Kauf erhältst du ein nicht übertragbares Recht, sie in der App zu verwenden.</li>
      <li>Edelsteine können nicht in Geld zurückgetauscht, ausgezahlt, verkauft, verschenkt oder auf andere Konten übertragen werden.</li>
      <li>Es gibt in Zugzwang keine Wetten, Glücksspiele oder Gewinnspiele mit Geld oder Edelsteinen.</li>
      <li>Gekaufte Edelsteine sind mit deinem Konto verknüpft. Nach dem Anmelden auf einem neuen Gerät werden Käufe wiederhergestellt.</li>
      <li>Münzen und kostenlos verdiente Edelsteine sind reine Spielwerte ohne Geldwert.</li></ul>
    <h2>5. Preise, Zahlung, Kaufgrenze</h2><p>Alle Preise sind in Schweizer Franken (CHF) und enthalten eine allfällige Mehrwertsteuer. Die Zahlung wird über Stripe abgewickelt. Kartendaten sieht der Anbieter nie. Der Vertrag kommt zustande, wenn du auf der Stripe-Seite die Zahlung abschließt. Die Edelsteine werden sofort danach gutgeschrieben. Zum Schutz junger Spielerinnen und Spieler kann ein Konto innerhalb von 30 Tagen für höchstens CHF ${Z.MONTHLY_LIMIT}.– einkaufen.</p>
    <h2>6. Minderjährige</h2><p>Personen unter 18 Jahren dürfen nur mit Zustimmung ihrer Eltern kaufen. Vor jedem Kauf muss dies bestätigt werden. Eltern können sich bei Fragen oder unerwünschten Käufen jederzeit an ${v('email')} wenden.</p>
    <h2>7. Widerruf</h2><p>Siehe <a href="#widerruf">Widerrufsbelehrung</a>.</p>
    <h2>8. Verhalten</h2><p>Verboten sind insbesondere: Engine-Hilfe in Online-Partien, Beleidigungen oder Belästigung im Chat, mehrere Konten zur Manipulation von Wertungen und das Ausnutzen von Fehlern. Bei Verstößen kann ein Konto gesperrt werden. Bereits gekaufte, nicht verwendete Edelsteine werden bei einer Sperre wegen schwerer Verstöße nicht erstattet.</p>
    <h2>9. Verfügbarkeit und Änderungen</h2><p>Zugzwang wird ohne Garantie auf ununterbrochene Verfügbarkeit angeboten. Funktionen können sich ändern. Wird die App endgültig eingestellt, wird das mindestens 30 Tage vorher angekündigt. Nicht verwendete Edelsteine aus Käufen der letzten 12 Monate werden dann auf Anfrage anteilig erstattet.</p>
    <h2>10. Haftung</h2><p>Der Anbieter haftet unbeschränkt für Vorsatz und grobe Fahrlässigkeit. Im Übrigen ist die Haftung ausgeschlossen, soweit das Gesetz es zulässt.</p>
    <h2>11. Datenschutz</h2><p>Siehe <a href="#datenschutz">Datenschutzerklärung</a>.</p>
    <h2>12. Änderungen der AGB</h2><p>Änderungen werden in der App angekündigt. Für bereits abgeschlossene Käufe gelten die AGB zum Zeitpunkt des Kaufs.</p>
    <h2>13. Recht und Gerichtsstand</h2><p>Es gilt Schweizer Recht. Gerichtsstand ist ${v('court')}. Zwingende Verbraucherschutzrechte deines Wohnsitzlandes bleiben unberührt.</p>` },

  widerruf: { title: 'Widerrufsbelehrung', body: () => `
    <h2>Für Kundinnen und Kunden in der Schweiz</h2><p>Das Schweizer Recht sieht für Online-Käufe kein allgemeines Widerrufsrecht vor. Bei Problemen mit einem Kauf hilft dir der Anbieter trotzdem gerne: ${v('email')}.</p>
    <h2>Für Verbraucherinnen und Verbraucher in der EU</h2><p>Du hast das Recht, binnen 14 Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Frist beginnt mit dem Vertragsschluss. Um dein Widerrufsrecht auszuüben, informiere ${v('operator')}, ${v('street')}, ${v('city')}, E-Mail ${v('email')}, mit einer eindeutigen Erklärung (zum Beispiel per E-Mail) über deinen Entschluss. Im Fall eines Widerrufs erstatten wir alle Zahlungen unverzüglich, spätestens binnen 14 Tagen, über dasselbe Zahlungsmittel.</p>
    <h2>Vorzeitiges Erlöschen</h2><p>Edelsteine sind digitale Inhalte, die sofort nach dem Kauf gutgeschrieben werden. Das Widerrufsrecht erlischt, wenn du vor dem Kauf ausdrücklich zustimmst, dass die Gutschrift sofort erfolgt, und bestätigst, dass du dadurch dein Widerrufsrecht verlierst. Diese Zustimmung wird vor jedem Kauf abgefragt.</p>
    <h2>Muster-Widerrufsformular</h2><p>An ${v('operator')}, ${v('street')}, ${v('city')}, ${v('email')}:<br>Hiermit widerrufe ich den von mir abgeschlossenen Vertrag über den Kauf folgender digitaler Inhalte: ___ · Bestellt am: ___ · Name: ___ · E-Mail des Kontos: ___ · Datum: ___</p>` },

  datenschutz: { title: 'Datenschutzerklärung', body: () => `
    <p class="note">Stand: ${v('updated')}. Gilt nach dem Schweizer Datenschutzgesetz (DSG) und, für Personen in der EU, nach der DSGVO.</p>
    <h2>1. Verantwortlich</h2><p>${addr()}</p>
    <h2>2. Welche Daten wir bearbeiten</h2><ul>
      <li><b>Konto:</b> E-Mail-Adresse, Passwort (nur verschlüsselt als Hash bei Supabase gespeichert), Benutzername, Land, Avatar, Status-Text.</li>
      <li><b>Spiel:</b> Online-Partien, Wertungen, Freundschaften, Club- und Partie-Chats, Abstimmungen. Diese Daten sehen andere angemeldete Spielerinnen und Spieler, deine E-Mail-Adresse nie.</li>
      <li><b>Auf deinem Gerät:</b> Einstellungen, Fortschritt, Partien gegen Bots und deine Edelsteine werden im Speicher deines Browsers (localStorage) abgelegt und nicht an uns übertragen.</li>
      <li><b>Käufe:</b> Kaufzeitpunkt, Paket, Betrag, Status und eine Stripe-Kennung. Kartendaten erhält nur Stripe.</li>
      <li><b>Technik:</b> Beim Aufruf der App speichern die Hosting-Anbieter technisch nötige Daten wie IP-Adresse und Zeitpunkt in Server-Protokollen.</li></ul>
    <h2>3. Zwecke und Rechtsgrundlagen</h2><p>Wir bearbeiten die Daten, um die App und dein Konto bereitzustellen, Online-Partien zu ermöglichen, Käufe abzuwickeln und Missbrauch zu verhindern (Vertrag, berechtigtes Interesse, gesetzliche Pflichten). Es gibt keine Werbung, kein Tracking und keine Analyse-Cookies. Daten werden nicht verkauft.</p>
    <h2>4. Empfänger und Dienste</h2><ul>
      <li><b>GitHub Pages</b> (GitHub Inc., USA): Hosting der App.</li>
      <li><b>Supabase</b> (Supabase Inc., Server in der EU): Konto, Login-Mails und Online-Daten.</li>
      <li><b>Stripe</b> (Stripe Payments Europe Ltd., Irland): Zahlungen.</li>
      <li><b>jsDelivr</b> und <b>Google Fonts</b>: Laden von Programmbibliotheken und Schriften. Dabei wird deine IP-Adresse an diese Dienste übertragen.</li>
      <li><b>Lichess</b> und <b>Twitch</b>: Nur wenn du im Bereich Zusehen Live-Partien oder Streams öffnest.</li></ul>
    <p>Einige Anbieter sitzen in den USA oder können dorthin übermitteln. Die Übermittlung stützt sich auf Standardvertragsklauseln beziehungsweise das Swiss-U.S. und EU-U.S. Data Privacy Framework.</p>
    <h2>5. Aufbewahrung</h2><p>Kontodaten speichern wir, bis du dein Konto löschst. Kaufbelege bewahren wir wegen gesetzlicher Pflichten 10 Jahre auf. Server-Protokolle der Anbieter werden nach kurzer Zeit gelöscht.</p>
    <h2>6. Deine Rechte</h2><p>Du kannst Auskunft, Berichtigung, Löschung, Herausgabe deiner Daten und Einschränkung der Bearbeitung verlangen und einer Bearbeitung widersprechen. Dein Konto kannst du im Profil unter „Profil bearbeiten“ selbst löschen. Schreib sonst an ${v('email')}. Du kannst dich beim Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB) oder bei der Datenschutzbehörde deines EU-Landes beschweren.</p>
    <h2>7. Kinder und Jugendliche</h2><p>Personen unter 16 Jahren dürfen Zugzwang nur mit Einverständnis ihrer Eltern nutzen. Eltern können jederzeit Auskunft oder die Löschung eines Kontos verlangen.</p>
    <h2>8. Sicherheit</h2><p>Verbindungen sind verschlüsselt (HTTPS). Der Zugriff auf Daten ist durch Regeln in der Datenbank beschränkt.</p>` }
};

for (const [id, p] of Object.entries(PAGES)) {
  Z.view(id, { title: p.title, group: 'andere', noHead: true, render(root) {
    root.appendChild(Z.h(`<div class="view-head"><h1>${p.title}</h1></div>`));
    root.appendChild(Z.h(`<div class="seg narrow legal-tabs">${Object.entries(PAGES).map(([k, q]) => `<a class="chip-btn ${k === id ? 'on' : ''}" href="#${k}">${q.title.replace('Allgemeine Geschäftsbedingungen', 'AGB')}</a>`).join('')}</div>`));
    if (!Z.legalReady()) root.appendChild(Z.h('<div class="fb bad">Entwurf: Die Angaben zum Betreiber fehlen noch. Solange werden keine Käufe mit echtem Geld angeboten.</div>'));
    root.appendChild(Z.h(`<article class="card legal">${p.body()}</article>`));
  } });
}

/* read a legal page on top of everything (used from the login and purchase dialogs) */
Z.legalOverlay = id => {
  const p = PAGES[id]; if (!p) return;
  const m = Z.h(`<div class="modal" style="z-index:400" role="dialog" aria-label="${p.title}"><div class="modal-card stack" style="width:min(720px,100%)"><div class="spread"><h2>${p.title}</h2><button type="button" class="end-x" aria-label="Schließen">&#10005;</button></div><article class="legal">${p.body()}</article><button type="button" class="btn primary">Schließen</button></div></div>`);
  m.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'), k = a && a.getAttribute('href').slice(1);
    if (a && PAGES[k]) { e.preventDefault(); m.remove(); Z.legalOverlay(k); return; }
    if (e.target === m || e.target.closest('button')) m.remove();
  });
  document.body.appendChild(m);
};
document.addEventListener('click', e => { const a = e.target.closest('[data-legal]'); if (a) { e.preventDefault(); Z.legalOverlay(a.dataset.legal); } });

/* small footer with legal links on start, shop, profile and settings */
const FOOT_ON = ['start', 'shop', 'einstellungen', 'profil', 'agb', 'datenschutz', 'impressum', 'widerruf'];
const footer = () => Z.h(`<footer class="legal-foot"><a href="#agb">AGB</a><a href="#datenschutz">Datenschutz</a><a href="#impressum">Impressum</a><a href="#widerruf">Widerruf</a></footer>`);
const view = document.getElementById('view');
if (view) new MutationObserver(() => {
  const id = Z.current && Z.current();
  if (!FOOT_ON.includes(id)) return;
  const f = view.querySelector(':scope > .legal-foot');
  if (!f) view.appendChild(footer()); else if (view.lastElementChild !== f) view.appendChild(f);
}).observe(view, { childList: true });
})(window.Z = window.Z || {});

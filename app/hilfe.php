<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/layout.php';

$me = require_login();

/*
 * Hilfe-/Erklärungsseite: wenig Text, viele beschriftete Screenshots.
 * WICHTIG: Bei neuen oder geänderten Funktionen diese Seite mitpflegen und
 * – wenn sich die Oberfläche ändert – die Screenshots unter assets/help/ neu erzeugen.
 * Die Zahlen in "co" (Callouts) entsprechen den orangen Markierungen im jeweiligen Bild.
 */
$steps = [
    [
        'img' => 'help/01-uebersicht.png', 'icon' => 'compass',
        'title' => 'Überblick',
        'lead' => 'Links wählst du Familie und Urlaub, in der Mitte steht die Urlaubskarte, darunter die Bereiche.',
        'co' => [
            'Familie wechseln – oben steht die aktuelle Familie.',
            'Neuen Urlaub anlegen.',
            'Deine Urlaube und die Notfallmappe.',
            'Eckdaten: Abreise, Rückreise, Tage vor Ort, Mitreisende.',
            'Die Bereiche – hier läuft die ganze Planung. Die Zahl bei Packlisten und Aufgaben zeigt, was noch offen ist.',
            'Impressum, Datenschutz und Betreiber.',
        ],
    ],
    [
        'img' => 'help/02-packliste.png', 'icon' => 'luggage',
        'title' => 'Packliste',
        'lead' => 'Jede Person bekommt ihre eigene Liste, dazu gibt es Sachen für alle. Listen lassen sich zuklappen, damit du weniger scrollen musst. Darüber zeigt „Eure Urlaubstage“ Wetter, Essen und Programm pro Tag – während des Urlaubs ab dem aktuellen Tag.',
        'co' => [
            'Zeigt, in welchem Bereich du gerade bist.',
            'Liste auf- oder zuklappen: auf den Kopf tippen. Das Gerät merkt sich, was zu ist; bei der Suche sind alle Listen offen.',
            'Neuen Eintrag unten eintippen.',
            'Häkchen setzen = eingepackt. Abgehaktes rückt nach oben, die Ansicht bleibt bei den offenen Einträgen darunter.',
            'Kategorie-Menü (•••): umbenennen, als Vorlage speichern, löschen.',
        ],
    ],
    [
        'img' => 'help/02b-gemeinsam.png', 'icon' => 'users',
        'title' => 'Gemeinsam packen',
        'lead' => 'Fahren mehrere Familien mit, gibt es einen eigenen Bereich für alles, was alle betrifft.',
        'co' => [
            'Bereich „Gemeinsam“ – erscheint, sobald eine zweite Familie dabei ist. Am Handy unten über „Packen“.',
            'So viele Familien haben schon abgehakt. Erledigt ist ein Eintrag erst, wenn jede Familie ihr Häkchen gesetzt hat.',
            'Von allen abgehakt: Der Eintrag ist durchgestrichen, zählt als gepackt und steht ganz oben. Darunter folgt, was nur ihr schon abgehakt habt, dann das Offene.',
            'Abschnitte je Familie: Hier genügt ein Häkchen.',
        ],
    ],
    [
        'img' => 'help/03-eintrag.png', 'icon' => 'list-checks',
        'title' => 'Eintrag im Detail',
        'lead' => 'Tippe einen Eintrag an, um mehr einzustellen.',
        'co' => [
            'Detail-Ansicht des Eintrags; schließt rechts über das X.',
            'Titel, Menge, „pro Tag“ rechnen, „+1 zur Sicherheit“, Unterpunkte zum Abhaken und eine Notiz.',
        ],
    ],
    [
        'img' => 'help/04-tagesplan.png', 'icon' => 'calendar-days',
        'title' => 'Tagesplan',
        'lead' => 'Plant Essen und Programm pro Tag – als Tag oder ganze Woche. Teilnehmer erscheinen überall als runde Icons.',
        'co' => [
            'Bereich Tagesplan.',
            'Tag auswählen – die Punkte zeigen, wo schon etwas geplant ist. Während des Urlaubs öffnet sich der Plan beim aktuellen Tag.',
            'Zwischen Tag- und Wochenansicht wechseln. Termine lassen sich ziehen (verschieben) und an den Rändern länger oder kürzer ziehen – am Handy erst nach Tippen auf „Bearbeiten“.',
            'Essen und Programm: auch zum Essen lassen sich Teilnehmer markieren (Standard: alle), Zutaten landen automatisch auf der Einkaufsliste.',
        ],
    ],
    [
        'img' => 'help/04d-bearbeiten.png', 'icon' => 'pencil',
        'title' => 'Termine am Handy verschieben',
        'lead' => 'Am Handy ist der Zeitplan gesperrt, damit beim Scrollen nichts verrutscht. Antippen öffnet einen Eintrag trotzdem.',
        'co' => [
            '„Bearbeiten“ antippen, um das Verschieben freizugeben. „Fertig“ sperrt wieder – ebenso der Wechsel in einen anderen Bereich.',
            'Eintrag kurz gedrückt halten, dann auf eine andere Uhrzeit oder einen anderen Tag ziehen.',
            'Oberen oder unteren Rand kurz halten und ziehen: ändert die Dauer.',
        ],
    ],
    [
        'img' => 'help/04b-personen.png', 'icon' => 'users',
        'title' => 'Nur bestimmte Personen',
        'lead' => 'In der Tages- und Wochenansicht lässt sich der Plan auf eine oder mehrere Personen eingrenzen.',
        'co' => [
            'Schalter an: Es erscheinen nur Einträge, an denen die ausgewählten Personen teilnehmen. Einträge für alle bleiben immer sichtbar.',
            'Personen antippen – eine oder mehrere. Das Gerät merkt sich die Auswahl für diesen Urlaub.',
        ],
    ],
    [
        'img' => 'help/04c-eintrag.png', 'icon' => 'tag',
        'title' => 'Eintrag & eigene Arten',
        'lead' => 'Beim Planen eines Eintrags wählt ihr die Art per Dropdown – oder legt eine eigene Kategorie mit Symbol und Farbe an.',
        'co' => [
            'Art des Eintrags im Dropdown wählen.',
            'Eigene Kategorie: einfach einen Namen eingeben.',
            'Die App schlägt ein passendes Symbol vor – oder ihr wählt selbst eines aus.',
            'Farbe aus der Palette wählen oder eine eigene mischen. Alle Einträge der Kategorie erscheinen im Tagesplan in dieser Farbe.',
            'Speichern. Später ändern: Kategorie bei „Art“ auswählen und auf den Stift daneben tippen; der Papierkorb löscht sie.',
        ],
    ],
    [
        'img' => 'help/05-einkaufen.png', 'icon' => 'shopping-cart',
        'title' => 'Einkaufen',
        'lead' => 'Aufgeteilt in Untertabs: zwei Einkaufslisten, Angebote, Läden und Archiv. Das Gerät merkt sich, welcher zuletzt offen war.',
        'co' => [
            'Bereich Einkaufen. Am Handy unten über „Erledigen“.',
            'Untertabs: „Vor der Reise“ ist, was vorher besorgt werden muss, „Am Urlaubsort“ der Einkauf vor Ort. Unter „Läden“ legt ihr Geschäfte für alle Listen an.',
            'Liste am Urlaubsort – entsteht u. a. aus dem Essensplan, sortierbar nach Tag, Warengruppe oder Laden.',
            'Abhaken = gekauft, der Eintrag wandert ins Archiv.',
            'Stift – Laden, Angebot, Status und Datum ändern, z. B. „Bestellt für“ bei Lieferungen.',
        ],
    ],
    [
        'img' => 'help/05c-merkliste.png', 'icon' => 'bookmark',
        'title' => 'Angebote merken & übernehmen',
        'lead' => 'Interessante Angebote erst sammeln, später entscheiden. Fahren mehrere Familien mit, sehen und ergänzen alle dieselbe Merkliste.',
        'co' => [
            'Angebot eintragen – Laden, Preis und Gültigkeit sind freiwillig.',
            'Preis und Gültigkeit: Gelb gilt gerade, Grau kommt noch, Rot ist abgelaufen.',
            'Übernehmen: Liste wählen („Vor der Reise besorgen“ oder „Am Urlaubsort einkaufen“), alle Angaben kommen mit. Danach ist das Angebot von der Merkliste weg – außer ihr übernehmt es auf eure eigene Liste vor der Reise: Dann bleibt es für die anderen Familien gemerkt.',
            'Stift – Angebot ändern oder löschen.',
        ],
    ],
    [
        'img' => 'help/05b-ziehen.png', 'icon' => 'history',
        'title' => 'Archiv & Ziehen auf ein Datum',
        'lead' => 'Gekauftes und Bestelltes aus beiden Listen nach Datum. Einträge lassen sich ziehen – mit der Maus direkt, am Handy kurz gedrückt halten.',
        'co' => [
            'Eintrag aus dem Archiv oder aus einer Einkaufsliste greifen. Die Leiste unten erscheint beim Ziehen.',
            '„Gekauft am“ – heute, ein schon genutztes Datum oder ein anderer Tag.',
            '„Bestellt für“ – ebenso. Bei „Anderer Tag“ fragt die App nach dem Datum.',
            'Zurück auf die Einkaufsliste – geht auch, indem ihr das Häkchen entfernt.',
            'Im Archiv könnt ihr Einträge auch direkt auf ein anderes Datum ziehen.',
        ],
    ],
    [
        'img' => 'help/06-aufgaben.png', 'icon' => 'list-todo',
        'title' => 'Aufgaben',
        'lead' => 'Erledigungen vor der Abreise und der Check vor der Rückreise.',
        'co' => [
            'Bereich Aufgaben. Am Handy unten über „Erledigen“.',
            'Vor der Abreise – mit Fälligkeit relativ zum Abreisetag. Abgehaktes rückt nach oben, offene Aufgaben stehen darunter.',
            'Rückreise-Check – damit im Ferienhaus nichts liegen bleibt.',
        ],
    ],
    [
        'img' => 'help/07-budget.png', 'icon' => 'wallet',
        'title' => 'Budget',
        'lead' => 'Alle Ausgaben auf einen Blick – geteilt, sobald eine zweite Familie mitfährt.',
        'co' => [
            'Bereich Budget.',
            'Modus: Kosten teilen oder gemeinsame Haushaltskasse.',
            'Übersicht der ausgegebenen Summe.',
            'Ausgaben eintragen – mit Datum und Person.',
            '„Kassenzettel als PDF“ – der aktuelle Stand zum Ausdrucken oder Weitergeben.',
        ],
    ],
    [
        'img' => 'help/07c-kassenzettel.png', 'icon' => 'receipt',
        'title' => 'Kassenzettel',
        'lead' => 'Der aktuelle Stand des Budgets als PDF im Stil eines Kassenbons. Er erscheint, sobald es Einträge gibt.',
        'co' => [
            'Stand: Datum und Uhrzeit, zu der das PDF geöffnet wurde.',
            'Alle Ausgaben mit Datum und Person, darunter die Summe.',
            'Abrechnung je Familie und was noch offen ist. Bei der Haushaltskasse stehen hier Einzahlungen und Kassenstand.',
            'Zoomen und herunterladen, am Computer auch drucken.',
        ],
    ],
    [
        'img' => 'help/07b-erstattung.png', 'icon' => 'piggy-bank',
        'title' => 'Gerundet erstattet',
        'lead' => 'Wird ausgelegtes Geld nicht auf den Cent genau zurückgezahlt, trägst du den echten Betrag ein. Bei „Kosten teilen“ geht das genauso: Dort fragt „Bezahlt“ in der Abrechnung nach dem genau gezahlten Betrag und ob ihr damit quitt seid.',
        'co' => [
            'Betrag: was der Einkauf gekostet hat. Er zählt als Ausgabe.',
            'Genau erstattet (nur bei der Haushaltskasse): So viel geht aus der Kasse. Leer lassen, wenn der volle Betrag erstattet wurde.',
            'Speichern. Über den Stift am Eintrag lässt sich der Betrag später ändern.',
        ],
    ],
    [
        'img' => 'help/08-unterlagen.png', 'icon' => 'ticket',
        'title' => 'Unterlagen',
        'lead' => 'Beim jeweiligen Urlaub: Buchungen und Tickets – ohne Passwort, für alle mitreisenden Familien.',
        'co' => [
            'Buchungen & Tickets der Reise – antippen, ablegen oder nur als Link speichern.',
            'Dokument öffnen oder bearbeiten.',
            'Ausweise, Krankenkasse & Versicherungen liegen geschützt in der Notfallmappe (ein Klick führt direkt dorthin).',
        ],
    ],
    [
        'img' => 'help/08b-notfallmappe.png', 'icon' => 'folder-lock',
        'title' => 'Notfallmappe',
        'lead' => 'Über die Seitenleiste erreichbar: sensible Dokumente, nur für eure Familie und zusätzlich mit eigenem Passwort geschützt.',
        'co' => [
            'Geschützte Unterlagen – erst nach Eingabe des Passworts sichtbar; danach 15 Minuten offen.',
            '„Immer dabei“ – Pässe, Ausweise und Karten, die für jede Reise gelten.',
            'Pro Urlaub gruppiert – geschützte Dokumente, die nur zu einer bestimmten Reise gehören.',
        ],
    ],
    [
        'img' => 'help/09-anreise.png', 'icon' => 'car-front',
        'title' => 'Anreise',
        'lead' => 'Aus Start- und Unterkunftsadresse berechnet die App Fahrzeit und Ankunft.',
        'co' => [
            'Fahrzeit, Entfernung, Abfahrt/Ankunft und Abgleich mit dem Check-in.',
            'WLAN der Unterkunft, PDF-Export, Kalender-Abo, Kopieren und Bearbeiten.',
        ],
    ],
    [
        'img' => 'help/09b-wlan.png', 'icon' => 'wifi',
        'title' => 'WLAN der Unterkunft',
        'lead' => 'Über das WLAN-Symbol im Urlaubskopf Name und Passwort einmal eintragen. Danach steht der WLAN-Knopf auch neben der eingeklappten Urlaubskarte. Alle mitreisenden Familien sehen das WLAN.',
        'co' => [
            'Auf iPhone, iPad und Mac: Netz hinzufügen und in den Einstellungen bestätigen. Geht schon vor der Abreise, vor Ort verbindet sich das Gerät dann von selbst.',
            'QR-Code mit der Kamera eines anderen Handys scannen – klappt auch mit Android.',
            'Netzwerkname und Passwort einzeln kopieren.',
            'WLAN ändern oder löschen.',
        ],
    ],
    [
        'img' => 'help/12-kalender.png', 'icon' => 'calendar-days',
        'title' => 'Kalender abonnieren',
        'lead' => 'Über das Kalender-Symbol im Urlaubskopf lässt sich der Tagesplan in Google oder Apple Kalender abonnieren – Essen und Programm erscheinen dort und aktualisieren sich automatisch. Kommt eine Familie später oder fährt sie früher, steht das als ganztägiger Eintrag am Tag ihrer An- oder Abreise.',
        'co' => [
            'Abo-Adresse zum Kopieren – für Google Kalender unter „Weitere Kalender“ → „Per URL“ einfügen.',
            'Auf iPhone, iPad oder Mac direkt öffnen und „Abonnieren“ bestätigen.',
            'Anleitung je Gerät; der Link lässt sich bei Bedarf zurücksetzen (der alte wird dann ungültig).',
        ],
    ],
    [
        'img' => 'help/10-neuer-urlaub.png', 'icon' => 'plus',
        'title' => 'Neuen Urlaub anlegen',
        'lead' => 'Name und Zeitraum reichen – alles andere geht auch später.',
        'co' => [
            'Name des Urlaubs.',
            'Reiseziel.',
            'Reisedaten (Abreise und Rückreise).',
            'Art des Urlaubs – bestimmt das Aussehen der Karte.',
            'Mit „Urlaub anlegen“ speichern.',
        ],
    ],
    [
        'img' => 'help/11-mobil.png', 'icon' => 'laptop',
        'title' => 'Am Handy',
        'lead' => 'Alles dabei – als App zum Installieren, mit den Bereichen unten in der Leiste.',
        'co' => [
            'Oben: Menü und aktueller Urlaub.',
            'Unten: die Bereiche zum Wechseln.',
            'Urlaubskarte ein- und ausklappen.',
            'Bereiche mit kleinem Pfeil klappen auf: „Packen“ enthält Packliste und Gemeinsam (bei mehreren Familien), „Erledigen“ enthält Einkaufen und Aufgaben.',
            'WLAN, PDF, Kalender, Kopieren und Bearbeiten.',
        ],
    ],
];

page_head('Hilfe & Anleitung', 'page-help');
?>
<main class="help">
  <header class="help__top">
    <a class="help__back" href="index.php"><?= icon('chevron-left', 'icon icon--sm') ?><span>Zur App</span></a>
    <h1><?= icon('book-open') ?>So funktioniert die Packliste</h1>
    <p class="help__sub">Kurz erklärt – klick dich durch die Bereiche. Die orangen Zahlen im Bild gehören zu den Punkten darunter.</p>
  </header>

  <nav class="help__toc" aria-label="Inhalt">
    <?php foreach ($steps as $i => $s): ?>
      <a href="#h<?= $i + 1 ?>"><span class="help__toc-n"><?= $i + 1 ?></span><?= e($s['title']) ?></a>
    <?php endforeach; ?>
  </nav>

  <?php foreach ($steps as $i => $s): ?>
    <section class="help__card" id="h<?= $i + 1 ?>">
      <div class="help__head">
        <span class="help__ico"><?= icon($s['icon']) ?></span>
        <div>
          <h2><?= e($s['title']) ?></h2>
          <p class="help__lead"><?= e($s['lead']) ?></p>
        </div>
      </div>
      <figure class="help__shot">
        <img src="<?= e(asset($s['img'])) ?>" alt="Screenshot: <?= e($s['title']) ?>" loading="lazy" decoding="async">
      </figure>
      <?php if ($s['co']): ?>
      <ol class="help__legend">
        <?php foreach ($s['co'] as $n => $c): ?>
          <li><span class="help__badge"><?= $n + 1 ?></span><span><?= e($c) ?></span></li>
        <?php endforeach; ?>
      </ol>
      <?php endif; ?>
    </section>
  <?php endforeach; ?>

  <footer class="help__foot">
    <a class="help__back" href="index.php"><?= icon('chevron-left', 'icon icon--sm') ?><span>Zur App</span></a>
    <p class="help__ver">Stand: Version <?= e(APP_VERSION) ?></p>
    <?= legal_foot() ?>
  </footer>
</main>
<?php page_foot(); ?>

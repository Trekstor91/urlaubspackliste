# Urlaubspackliste

Web-App (PHP, HTML/CSS/JS, MySQL/MariaDB) für Urlaubs-Packlisten.

- **Urlaube** links in der Seitenleiste anlegen, bearbeiten, löschen – geplante und vergangene getrennt.
- **Kategorien** pro Urlaub: **Personen** (z. B. Laura, Julian, Felix) und **Sachen für alle** (z. B. Spielzeug, Technik, Lebensmittel).
- **Einträge** mit Häkchen „gepackt“, Menge (`2x Bikini` beim Tippen wird automatisch zu Menge 2) und **Details**:
  Ein Klick auf den Eintrag öffnet ein Seitenpanel mit einer abhakbaren Detail-Liste (z. B. *Medikamente → Ibuprofen 400, Nasenspray*) und einer Notiz.
- **Wischen (Handy)**: Eintrag nach rechts wischen = abhaken bzw. Haken entfernen; nach links wischen = Menge **−/+** und **Löschen** (mit „Rückgängig“).
- **Listen zuklappen**: Ein Tipp auf den Kopf einer Liste klappt sie zu oder auf; das Gerät merkt sich den Zustand je Urlaub.
- Fortschritt pro Urlaub und Kategorie, Suche, Filter (Alle / Offen / Gepackt), Häkchen zurücksetzen.
- **Urlaubs-Looks**: **Meer** und **Winter** (kräftige Looks mit animiertem Hintergrund über die ganze Seite – Wellen bzw. Schneefall), dazu See & Strand, Sommer, Schnee (dezent), Wald & Camping, Städtetrip, Fernreise – jeweils eigene Farbwelt und Illustration (wird beim Anlegen anhand von Ziel/Datum vorgeschlagen).
- **Mitreisende abschließen**: Schalter „Keine weiteren Personen“ blendet die Kachel „Person hinzufügen“ aus.
- **Tage vor Ort** (aus den Reisedaten oder per +/− einstellbar) – Einträge können **pro Tag** rechnen und **+1 zur Sicherheit** bekommen (z. B. 14 Tage → 15 Unterhosen).
- **Anreise**: Startadresse + Adresse der Unterkunft → Fahrzeit und Entfernung, mit Abfahrtszeit auch **Ankunftszeit** (mit Pausenpuffer) und Abgleich mit dem Check-in.
  **Rückwärtsrechnung**: Mit Check-in-Zeit oder optionaler **Wunsch-Ankunft** schlägt die App die Abfahrtszeit vor (Fahrzeit + 15 Min. Pause je 2 Std. + Reserve von 10 % der Fahrzeit, mind. 15 Min., auf 5 Min. abgerundet) – per „Übernehmen“ wird sie zur Abfahrtszeit.
  Quelle: OpenStreetMap (Nominatim + OSRM), Schätzung ohne Verkehr. Die Adressen werden dafür an diese Dienste gesendet; der Server braucht cURL oder `allow_url_fopen`.
- **Schlüssel abholen**: Ort (mit Kartenlink) und Hinweis zur Schlüsselübergabe, sichtbar unter der Anreise und im PDF.
- **WLAN der Unterkunft**: Netzwerkname und Passwort einmal eintragen (WLAN-Symbol in der Urlaubskarte), danach aus jedem Bereich mit einem Tipp erreichbar: **QR-Code** zum Scannen und Kopieren von Name und Passwort.
  Auf iPhone, iPad und Mac legt **„WLAN hinzufügen“** das Netz per Konfigurationsprofil an; das Gerät verbindet sich dann vor Ort von selbst. Der Link zum Profil ist signiert und 10 Minuten gültig. Android und Windows erlauben Webseiten das nicht – dort hilft der QR-Code oder das Kopieren.
  Alle mitreisenden Familien sehen und ändern das WLAN; beim Kopieren eines Urlaubs kommt es nicht mit.
- **Reiseunterlagen & Notfallmappe**: PDFs/Fotos (max. 15 MB) für einen Urlaub oder „immer dabei“ (Pässe, Ausweise, Versicherung) ablegen, mit „Gültig bis“-Warnung, wenn ein Dokument vor Reiseende abläuft. Dateien liegen in `uploads/` und sind nur nach Login über `files.php` abrufbar.
  **Mehrere Dokumente auf einmal**: Dateien auf die Seite ziehen (oder mehrere auswählen), in der Übersicht Titel, Art, Person, „Gültig bis“ und Ablage je Datei einstellen, dann gesammelt ablegen.
  Unter **Buchungen & Tickets** gibt es auch **Gästekarten**, **E-Mails** (als PDF oder Bild), **Sonstige Informationen** und den **Link zum Gästeportal** – dieser braucht kein Dokument. Einen Link kann jeder Eintrag haben.
  **Buchungen, Tickets und die übrigen Einträge dieses Bereichs** sind ohne Passwort zugänglich; sind sie einem gemeinsamen Urlaub zugeordnet, sehen und öffnen sie alle mitreisenden Familien (ändern und löschen kann nur die Familie, die sie abgelegt hat).
  Alles andere (Ausweise, Pässe, Krankenkasse, Versicherungen, Führerschein, Sonstiges) sieht nur die eigene Familie, zusätzlich geschützt mit einem **eigenen Passwort** (eines pro Familie, beim ersten Öffnen festlegen). Nach dem Öffnen bleibt sie 15 Minuten offen; nach 5 Fehlversuchen wird sie gesperrt (5 Min., dann 1 Std., dann 24 Std.).
- **PDF-Export**: zweispaltige Checkliste (alle, nur offene Einträge oder **Einkaufslisten** vor der Reise und am Urlaubsort), Anreise-Infos, optional Tagesplan, Aufgaben/Rückreise-Check und eine Übersicht der Reiseunterlagen.
- **PDF-Anzeige in der App**: PDFs (Unterlagen, Export, Einkaufslisten) öffnen sich in einem eigenen Fenster über der Seite – mit Schließen-Knopf, Zoom, Herunterladen und (am Computer) Drucken. Fotos öffnen weiterhin in einem neuen Tab.
- **Reiter pro Urlaub**: Packliste · Tagesplan · Einkaufen · Aufgaben · Budget · Unterlagen (auch per Link, z. B. `#/trip/1/plan`).
  Beim Öffnen eines Urlaubs ist die Urlaubskarte (Reisedaten, Anreise, Packfortschritt) ausgeklappt. Beim Wechsel in einen Bereich klappt sie zu einer Zusammenfassungszeile ein; Antippen klappt sie wieder auf.
- **Eure Urlaubstage**: eine Karte pro Urlaubstag als Zentrale – **Wetter** (Open-Meteo, ab 16 Tage vor Abreise), geplantes **Essen** und **Unternehmungen** (mit Uhrzeit), Hinweis bei Regen ohne Schlechtwetter-Programm. Antippen öffnet den Tag im Tagesplan. Dazu Packvorschläge aus dem Wetter wie Regenjacke, Sonnencreme oder Mütze – per Klick auf die Liste. Die Vorschläge zum Wetter und zur Jahreszeit lassen sich pro Urlaub ausblenden und wieder einblenden (gilt für das jeweilige Gerät).
- **Vorschläge zur Jahreszeit** (Winter, Frühling, Sommer, Herbst – nach Reisedatum; auf der Südhalbkugel um ein halbes Jahr versetzt, in den Tropen „Sommer“): Kleidung landet per Klick in der Liste **jeder Person**, der Rest in der passenden Kategorie. Einzelne Vorschläge lassen sich ausblenden (pro Gerät).
- **Vergessen-Gedächtnis**: Was im Urlaub gefehlt hat, merkt sich die App und erinnert beim nächsten Urlaub daran.
- **Urlaub kopieren oder als Vorlage speichern** (Kopieren-Symbol im Urlaub): übernimmt Reisedaten, Packliste, Aufgaben und auf Wunsch den Tagesplan samt Einkaufsliste auf neue Zeiten; Häkchen, Angebote, eigene Zeiträume, Budget und Unterlagen kommen nicht mit. Bei gemeinsamen Urlauben wählbar **mit oder ohne die anderen Familien**: Angehakte Familien sind sofort wieder dabei (mit ihrer eigenen Packliste, solange sie beim ursprünglichen Urlaub noch dabei sind), ohne sie werden gemeinsame Listen zu eigenen.
- **Vorlagen für Packlisten**: eine Kategorie als Vorlage speichern („Felix immer“, „Kulturbeutel“) und in anderen Urlauben übernehmen oder ergänzen.
  Jede Familie bekommt fertige **Standardvorlagen**: *Mann*, *Frau*, *Kleinkind* sowie *Reiseapotheke*, *Dokumente & Geld*, *Technik*, *Strand & Baden*, *Autofahrt* und *Ferienwohnung* (definiert in `app/inc/templates_default.php`). Gelöschte Standardvorlagen lassen sich unter „Vorlagen verwalten“ wiederherstellen.
- **Aufgaben vor der Abreise** (mit Fälligkeit relativ zum Abreisetag) und **Rückreise-Check** fürs Ferienhaus – jeweils mit Standardliste. Abgehakte Aufgaben rücken nach oben, die offenen stehen darunter.
- **Einkaufen in Untertabs**: „Vor der Reise“, „Am Urlaubsort“, „Angebote“, „Läden“ und „Archiv“; das Gerät merkt sich den zuletzt geöffneten.
- **Einkaufsliste**: Einträge als „muss noch gekauft werden“ markieren; abgehakt = gekauft.
- **Einkaufs-Archiv**: Abgehaktes aus beiden Einkaufslisten wandert in ein Archiv, gruppiert nach „Gekauft am“. Über den Stift lässt sich ein Eintrag stattdessen als **„Bestellt für“** mit Datum ablegen (z. B. Lieferung, vorbestellte Brötchen). Häkchen entfernen holt ihn zurück auf die Liste. Per **Drag & Drop** lassen sich Einträge auf ein Datum ziehen (am Handy kurz gedrückt halten), im Archiv umdatieren oder zurück auf die Liste ziehen. Das PDF enthält nur Offenes.
- **Läden & Angebote**: Im Reiter „Einkaufen“ beliebig viele Läden pro Urlaub anlegen und Einträge beider Einkaufslisten einem Laden zuordnen. Jeder Eintrag lässt sich als **Angebot** mit Preis und Gültigkeit (ab/bis) kennzeichnen; künftige, heute endende und abgelaufene Angebote sind erkennbar. Bei gemeinsamen Urlauben teilen sich alle Familien die Läden.
- **Angebote-Merkliste**: Im Reiter „Einkaufen“ interessante Angebote mit Laden, Preis und Gültigkeit merken, ohne dass sie auf einer Einkaufsliste stehen. **„Übernehmen“** verschiebt ein Angebot samt Angaben auf „Vor der Reise besorgen“ (mit Kategorie) oder „Am Urlaubsort einkaufen“. Bei gemeinsamen Urlauben ist die Merkliste **für alle Familien gemeinsam**: Jede kann Angebote merken, ändern und übernehmen. Übernimmt eine Familie ein Angebot auf ihre eigene Liste „Vor der Reise besorgen“, bleibt es für die anderen gemerkt. Beim Kopieren eines Urlaubs kommt sie nicht mit.
- **Budget**: festhalten, wer wann was für wie viel Euro gekauft hat (ohne Belege). Zwei Varianten, umschaltbar durch die Familie, die den Urlaub angelegt hat:
  - **Kosten teilen**: Jede Familie trägt ein, was sie bezahlt hat. Die Summe wird gleichmäßig oder nach einem festgelegten **Verhältnis** (z. B. 4 : 2) geteilt; die App zeigt, wer wem wie viel zahlt, und erledigte Zahlungen lassen sich abhaken – mit dem **genau gezahlten Betrag**, falls gerundet wurde. Die Differenz gilt als erledigt oder bleibt auf Wunsch offen.
  - **Haushaltskasse**: Die Familien zahlen in eine gemeinsame Kasse ein. Jede Ausgabe wird sofort daraus erstattet; wurde auf- oder abgerundet, lässt sich der **genau erstattete Betrag** eintragen, und nur dieser geht aus der Kasse. Angezeigt wird, wie viel noch in der Kasse ist.
  - **Kassenzettel als PDF**: der aktuelle Stand im Stil eines Kassenbons (80 mm breit) – alle Einträge, Summe und Abrechnung bzw. Kassenstand.
  - Alle Familien sehen alles, ändern aber nur ihre eigenen Einträge. Steigt eine Familie aus, bleiben ihre Einträge in der Abrechnung; ihr Anteil lässt sich über das Verhältnis auf 0 setzen.
- **Tagesplan**: pro Urlaubstag ein **Essensplan** (morgens, mittags, nachmittags, abends – auch „auswärts essen“, mit optionaler Uhrzeit, bei Bedarf mit **separatem Kindermenü** samt eigenen Zutaten; Gerichte lassen sich auf eine andere Mahlzeit oder einen anderen Tag **verschieben oder tauschen**) und **Unternehmungen mit konkreter Uhrzeit** (von–bis, Bearbeiten per Antippen); dazu eine **Ideen-Sammlung** ohne festen Tag (Schlechtwetter-Ideen werden bei Regenvorhersage vorgeschlagen).
- **Zeitplan (Tag/Woche)**: Im Reiter „Tagesplan“ liegt alles auf einem Stundenraster, umschaltbar zwischen **Tag** und **Woche**. Der Schalter **„Nur bestimmte Personen“** zeigt nur Einträge, an denen eine oder mehrere ausgewählte Personen teilnehmen (Einträge für alle bleiben sichtbar).
  - **Eigene Termine**: Mittagsschlaf, Einkaufen, Shoppen, Unternehmung oder ein eigener Eintrag – per Schaltfläche oder durch Antippen einer freien Stelle (am Handy nur im Bearbeiten-Modus), auf Wunsch gleich für **jeden Urlaubstag**. Gleiche Einträge anderer Tage lassen sich gemeinsam ändern oder löschen. **Eigene Kategorien** mit Name, Symbol und Farbe (Palette oder frei gemischt) lassen sich anlegen, ändern und löschen.
  - **Teilnehmer pro Termin**: „Alle“ (Standard) oder einzelne Mitreisende auswählen; so sind **parallele Termine** möglich, die im Raster nebeneinander stehen. Bei gemeinsamen Urlauben stehen die Personen aller teilnehmenden Familien zur Wahl: alle „Mitreisenden“ aus den Packlisten und alle Familienmitglieder mit Konto (die anderen Familien sehen dafür nur die Namen, nicht die Packlisten).
  - **Essen mit Vorschlagszeiten**: Frühstück 8:00, Mittagessen 12:00, Kaffee & Snack 15:00, Abendessen 18:00 (gestrichelt, solange nichts geplant ist; abschaltbar pro Gerät).
  - **Drag & Drop** im 15-Minuten-Raster, auch auf einen anderen Tag oder in die Zeile „ohne Zeit“: mit der Maus direkt ziehen, mit der Tastatur per Pfeiltasten. Am Handy ist der Zeitplan gegen versehentliches Verschieben gesperrt: erst **„Bearbeiten“** antippen, dann Eintrag (oder Rand für die Dauer) kurz gedrückt halten und ziehen; „Fertig“ sperrt wieder. Jede Verschiebung lässt sich rückgängig machen.
- **Einkauf am Urlaubsort**: Die Zutaten aus dem Essensplan landen automatisch – nach Tag sortiert – auf einer eigenen Einkaufsliste, plus freie Einträge. Umschaltbar auf **Läden** oder **Warengruppen** (Obst & Gemüse, Brot, Kühlregal …): Die App ordnet nach dem Namen zu, die Gruppe ist pro Eintrag änderbar; das PDF folgt der gewählten Ansicht.
- **Eigener Zeitraum je Familie**: Bei gemeinsamen Urlauben kann jede Familie später kommen oder früher fahren. Packmengen, Countdown, Aufgabenfristen, Anreise und PDF richten sich nach ihren Tagen; der Tagesplan läuft über den gemeinsamen Zeitraum und zeigt pro Tag, welche Familie nicht da ist. Im abonnierten Kalender steht am jeweiligen Tag, welche Familie später ankommt oder früher abfährt.
- **Kleidung pro Tag**: Neue Einträge wie Socken, Unterhosen oder T-Shirts (ohne Mengenangabe) rechnen automatisch pro Tag.
- **Live-Abgleich**: Änderungen von anderen Geräten erscheinen nach wenigen Sekunden automatisch.
- **Handy & Desktop**: auf dem Handy im **Liquid-Glass-Stil** (schwebende Glas-Leisten oben und unten, die untere Reiterleiste verkleinert sich beim Scrollen, Glas-Sheets; bei „Transparenz reduzieren“ bzw. „Kontrast erhöhen“ automatisch deckend), große Touch-Flächen, Notch/Home-Indikator berücksichtigt; auf großen Bildschirmen breiteres Raster.
- **Als App auf den Homescreen** (iPhone: Safari → Teilen → „Zum Home-Bildschirm“; Android: „App installieren“): eigenes App-Logo, Vollbild ohne Browserleiste, Offline-Hinweis. Auf den iPhone-**Sperrbildschirm** lassen sich Web-Apps nicht legen – das erlaubt iOS nur App-Store-Apps.
- **Änderungsprotokoll**: Klick auf die Versionsnummer in der Seitenleiste zeigt kurz, was sich je Version geändert hat.
- **Hilfe & Anleitung** (`hilfe.php`): bebilderte Erklärungsseite mit beschrifteten Screenshots, erreichbar über das Konto-Menü und den leeren Startbildschirm.
- **Impressum & Datenschutz** sind im Fuß der Anmeldeseiten und in der Seitenleiste verlinkt (extern auf brand-itc.de), mit Hinweis auf den Betreiber (Brand IT-Consulting · Julian Brand).
- Hell/Dunkel automatisch nach System-Einstellung.
- **Setup beim ersten Aufruf** (Datenbank + erstes Konto). Das erste Konto ist **Betreiber** der App und Admin der ersten Familie.
- **Familien**: Jede Familie hat ihre eigenen Urlaube, Vorlagen, „Vergessen“-Erinnerungen und ihre eigene Notfallmappe (mit eigenem Passwort). Mitglieder einer Familie sehen nur deren Daten.
  - **Neue Familien nur per Einladung**: Der Betreiber erzeugt im *Betreiber-Bereich* einen Einladungscode (30 Tage gültig, einmal nutzbar). Wer ihn unter `join.php` einlöst, legt sein Konto mit PIN an, benennt die Familie und wird deren Admin.
  - **Mitglieder einladen**: Der Familien-Admin erzeugt unter *Familie verwalten* einen Code bzw. Link (14 Tage, bis zu 10 Personen). Für Kinder kann er Konten auch direkt anlegen.
  - Ein Konto kann in **mehreren Familien** sein; gewechselt wird über den Familien-Schalter oben in der Seitenleiste.
  - Familien-Admins können Mitglieder entfernen, zu Admins machen und – nur bei Konten, die ausschließlich in ihrer Familie sind – die PIN neu setzen. Der Betreiber kann alle PINs zurücksetzen sowie Konten und Familien löschen, sieht aber keine Urlaube fremder Familien.
  - Beim Update auf 1.5 werden alle bestehenden Daten und Benutzer automatisch zur ersten Familie; der bisherige Admin wird Betreiber und Familien-Admin.
- **Mit mehreren Familien in den Urlaub**: Im Urlaub oben auf „Mit anderer Familie reisen“ tippen, Einladungslink erzeugen (30 Tage, bis zu 10 Familien) und verschicken. Die andere Familie öffnet den Link, meldet sich an und fährt mit – auf Wunsch mit der Packliste eines früheren Urlaubs.
  - **Gemeinsam packen**: Kategorien lassen sich im Menü (•••) oder beim Anlegen („Nur unsere Familie“ oder „Geteilt“) als gemeinsam markieren (z. B. Grillen, Spiele). Alle Familien sehen sie, ergänzen sie und haken ab; löschen oder wieder privat machen kann sie nur die Familie, die sie angelegt hat. Steigt diese aus, bleiben die Kategorien beim Urlaub. Die gemeinsamen Kategorien stehen in einem eigenen Bereich **Gemeinsam** (nur bei Urlauben mit mehreren Familien).
  - **Ein Häkchen pro Familie**: Gemeinsame Einträge „für alle“ sind erst erledigt, wenn jede mitreisende Familie sie abgehakt hat (Anzeige z. B. 1/2). In den eigenen Packfortschritt zählt das eigene Häkchen. Einträge im Abschnitt einer Familie brauchen nur eines. Abgehakte Einträge rücken in allen Packlisten nach oben, die offenen stehen darunter; die Ansicht bleibt dabei bei den offenen.
  - **Umsortieren per Drag & Drop**: Einträge gemeinsamer Kategorien am Griff ziehen (Maus oder Finger) – innerhalb der Kategorie, in einen anderen Familien-Abschnitt oder eine andere gemeinsame Kategorie.
  - **Abschnitte je Familie**: Eine gemeinsame Kategorie kann neben „Für alle“ einen Abschnitt pro Familie haben (z. B. Schlafsäcke). Alle sehen die Abschnitte; in den eigenen Packfortschritt zählen nur „Für alle“ und der eigene. Steigt eine Familie aus, nimmt sie ihren Abschnitt mit.
  - **Aufgaben**: pro Aufgabe einstellbar, ob sie nur für die eigene Familie oder für alle gilt. Gemeinsame Aufgaben sehen und erledigen alle; löschen oder umstellen kann sie die Familie, die sie angelegt hat.
  - **Gemeinsam**: Budget, Essensplan, Einkauf am Urlaubsort, Unternehmungen und Ideen, Reisedaten, Unterkunft, Schlüsselübergabe, Notizen.
  - **Jede Familie für sich** (für die anderen unsichtbar): Packliste samt „Vor der Reise besorgen“, eigene Aufgaben und Rückreise-Check, Reiseunterlagen (außer „Buchungen & Tickets“), Startadresse, Abfahrt und Fahrzeit.
  - Name, Zeitraum und Unterkunft ändert nur die Familie, die den Urlaub angelegt hat; sie kann auch Familien abmelden. Wer aussteigt oder abgemeldet wird, behält Packliste, Aufgaben und Unterlagen in einem eigenen Urlaub.
  - Löscht die anlegende Familie den Urlaub, verschwinden nur ihre eigenen Listen; der Urlaub geht an die Familie über, die als erste beigetreten ist.
  - Eine Familie, die die App noch nicht nutzt, braucht zuerst einen Einladungscode vom Betreiber für ihr Familienkonto.
- **Anmeldung mit 6-stelliger PIN** statt Passwort. Nach 5 Fehlversuchen wird das Konto 5 Minuten gesperrt, nach 10 eine Stunde, ab 15 einen Tag (der Admin kann per neuer PIN entsperren). Bestehende Konten melden sich einmalig mit dem alten Passwort an („Mit bisherigem Passwort anmelden“) und legen dann ihre PIN fest.
- **Angemeldet bleiben**: auf Wunsch ein Jahr lang per Cookie (nur ein Hash des Tokens liegt in der Datenbank; Abmelden löscht ihn, PIN-Änderung meldet andere Geräte ab).
- **Sicherheit**: Nach einer PIN-Änderung sind alle anderen Geräte sofort abgemeldet; die eigene PIN lässt sich nur mit der aktuellen PIN ändern (Fehlversuche zählen wie beim Anmelden). Ein neues Passwort der Notfallmappe schließt sie auf allen anderen Geräten. Wird ein Mitglied aus der Familie entfernt, verfallen deren offene Einladungscodes. Eine Content-Security-Policy lässt nur Skripte der App selbst zu.

## Voraussetzungen (Webspace)

- PHP **8.1 oder neuer** mit `pdo_mysql`
- MySQL 5.7+ oder MariaDB 10.3+
- Apache empfohlen (die `.htaccess`-Dateien sperren `inc/`, `config/` und `uploads/`). Bei nginx diese Ordner per Konfiguration sperren – sonst wären hochgeladene Pässe mit bekanntem Dateinamen direkt abrufbar.
- Für Fahrzeit und Wetter: ausgehende HTTPS-Verbindungen (cURL oder `allow_url_fopen`)
- Für „Als App installieren“: HTTPS (Service Worker laufen nur über HTTPS)

## Installation

1. Inhalt des Ordners `app/` auf den Webspace laden (oder automatisch per Workflow, siehe unten).
2. Die Seite im Browser öffnen → das Setup startet automatisch.
3. Datenbank-Zugang, Tabellen-Präfix und Admin-Konto eintragen. Das Setup legt die Tabellen an und schreibt `config/config.php`.
   Der Ordner `config/` muss dafür für PHP beschreibbar sein.

Wichtig bei nginx: Neben `inc/`, `config/` und `uploads/` auch `lib/` sperren (die `.htaccess`-Dateien gelten nur für Apache/LiteSpeed).

Neu einrichten: `config/config.php` auf dem Server löschen und die Tabellen entfernen (oder ein anderes Präfix wählen).

## Automatischer Upload per FTP (GitHub Actions)

Workflow: `.github/workflows/release.yml`

| Auslöser | Was passiert |
| --- | --- |
| Push/Merge auf `main` mit **neuer Version** in `app/VERSION` | PHP-Syntaxprüfung → Git-Tag `vX.Y.Z` → GitHub-Release mit automatischen Release-Notes → FTP-Upload von `app/` |
| Push auf `main` ohne neue Version | nur Prüfung, kein Tag, kein Upload |
| *Actions → Release & FTP-Deploy → Run workflow* | aktuellen Stand erneut hochladen (ohne neues Release) |

`config/config.php` und der Ordner `uploads/` auf dem Server werden beim Upload nie überschrieben oder gelöscht.
Datenbank-Änderungen neuer Versionen werden beim ersten Aufruf automatisch eingespielt.

**Einmalig in GitHub einrichten** (*Settings → Secrets and variables → Actions*):

| Name | Art | Inhalt |
| --- | --- | --- |
| `FTP_SERVER` | Secret | Hostname, z. B. `ftp.example.de` |
| `FTP_USERNAME` | Secret | FTP-Benutzer |
| `FTP_PASSWORD` | Secret | FTP-Passwort |
| `FTP_SERVER_DIR` | Variable (optional) | Zielordner, **mit `/` am Ende** (Standard: `./packliste/`, also der Ordner `packliste` eine Ebene unter dem FTP-Startverzeichnis) |
| `FTP_PROTOCOL` | Variable (optional) | `ftps` (Standard), `ftp` oder `ftps-legacy` |
| `FTP_PORT` | Variable (optional) | Standard `21` |

## Release-Ablauf

1. Version in `app/VERSION` erhöhen (SemVer: `1.0.0` → `1.0.1` Fix, `1.1.0` Feature, `2.0.0` größere Änderung).
2. Commit → Pull Request → Merge nach `main`.
3. Der Workflow legt Tag + Release an und lädt per FTP hoch.

## Lokal entwickeln

```bash
php -S 127.0.0.1:8080 -t app
```

## Struktur

```
app/
  index.php        App (Seitenleiste, Board, Detail-Panel)
  api.php          JSON-API (CSRF-geschützt)
  setup.php        Ersteinrichtung
  login.php / logout.php / pin.php
  join.php         Einladungscode einlösen (Konto anlegen, Familie gründen/beitreten)
  inc/             Bootstrap, DB, Auth, Layout, Beispieldaten (per .htaccess gesperrt)
  config/          config.php wird vom Setup erzeugt (gesperrt, nicht im Repo)
  pdf.php          PDF-Export (FPDF)
  files.php        geschützter Up-/Download der Reiseunterlagen
  manifest.webmanifest, sw.php, offline.html   Homescreen-App (PWA)
  assets/          CSS, JS, Schriften (Bricolage Grotesque, Geist – OFL), Icons (Lucide – ISC)
  assets/pdfjs/    PDF.js (Mozilla, Apache-2.0) für die PDF-Anzeige in assets/pdf-viewer.js
  assets/app-icons App-Logo (SVG + PNG für iOS/Android, icon-1024.png als Vorlage)
  uploads/         hochgeladene Dokumente (gesperrt, nicht im Repo, wird beim Deploy nie überschrieben)
  VERSION          aktuelle Version
```

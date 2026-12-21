# Urlaubspackliste

Web-App (PHP, HTML/CSS/JS, MySQL/MariaDB) für Urlaubs-Packlisten.

- **Urlaube** links in der Seitenleiste anlegen, bearbeiten, löschen – geplante und vergangene getrennt.
- **Kategorien** pro Urlaub: **Personen** (z. B. Laura, Julian, Felix) und **Sachen für alle** (z. B. Spielzeug, Technik, Lebensmittel).
- **Einträge** mit Häkchen „gepackt“, Menge (`2x Bikini` beim Tippen wird automatisch zu Menge 2) und **Details**:
  Ein Klick auf den Eintrag öffnet ein Seitenpanel mit einer abhakbaren Detail-Liste (z. B. *Medikamente → Ibuprofen 400, Nasenspray*) und einer Notiz.
- Fortschritt pro Urlaub und Kategorie, Suche, Filter (Alle / Offen / Gepackt), „Liste übernehmen von …“ beim Anlegen eines neuen Urlaubs, Häkchen zurücksetzen.
- Hell/Dunkel automatisch nach System-Einstellung, für Handy optimiert.
- **Setup beim ersten Aufruf** (Datenbank + erster Benutzer = Admin). Nur der Admin kann weitere Benutzer anlegen. Alle Benutzer sehen dieselben Urlaube.

## Voraussetzungen (Webspace)

- PHP **8.1 oder neuer** mit `pdo_mysql`
- MySQL 5.7+ oder MariaDB 10.3+
- Apache empfohlen (die `.htaccess`-Dateien sperren `inc/` und `config/`). Bei nginx diese beiden Ordner per Konfiguration sperren.

## Installation

1. Inhalt des Ordners `app/` auf den Webspace laden (oder automatisch per Workflow, siehe unten).
2. Die Seite im Browser öffnen → das Setup startet automatisch.
3. Datenbank-Zugang, Tabellen-Präfix und Admin-Konto eintragen. Das Setup legt die Tabellen an und schreibt `config/config.php`.
   Der Ordner `config/` muss dafür für PHP beschreibbar sein.

Neu einrichten: `config/config.php` auf dem Server löschen und die Tabellen entfernen (oder ein anderes Präfix wählen).

## Automatischer Upload per FTP (GitHub Actions)

Workflow: `.github/workflows/release.yml`

| Auslöser | Was passiert |
| --- | --- |
| Push/Merge auf `main` mit **neuer Version** in `app/VERSION` | PHP-Syntaxprüfung → Git-Tag `vX.Y.Z` → GitHub-Release mit automatischen Release-Notes → FTP-Upload von `app/` |
| Push auf `main` ohne neue Version | nur Prüfung, kein Tag, kein Upload |
| *Actions → Release & FTP-Deploy → Run workflow* | aktuellen Stand erneut hochladen (ohne neues Release) |

`config/config.php` auf dem Server wird beim Upload nie überschrieben oder gelöscht.

**Einmalig in GitHub einrichten** (*Settings → Secrets and variables → Actions*):

| Name | Art | Inhalt |
| --- | --- | --- |
| `FTP_SERVER` | Secret | Hostname, z. B. `ftp.example.de` |
| `FTP_USERNAME` | Secret | FTP-Benutzer |
| `FTP_PASSWORD` | Secret | FTP-Passwort |
| `FTP_SERVER_DIR` | Variable (optional) | Zielordner, **mit `/` am Ende**, z. B. `/packliste/` (Standard: `./`) |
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
  login.php / logout.php
  inc/             Bootstrap, DB, Auth, Layout, Beispieldaten (per .htaccess gesperrt)
  config/          config.php wird vom Setup erzeugt (gesperrt, nicht im Repo)
  assets/          CSS, JS, Schriften (Bricolage Grotesque, Geist – OFL), Icons (Lucide – ISC)
  VERSION          aktuelle Version
```

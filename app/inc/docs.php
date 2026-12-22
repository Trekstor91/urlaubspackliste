<?php
declare(strict_types=1);

const DOC_KINDS = [
    'booking'   => 'Reisebestätigung',
    'passport'  => 'Reisepass',
    'id'        => 'Personalausweis',
    'insurance' => 'Versicherung',
    'health'    => 'Krankenkasse / Impfpass',
    'ticket'    => 'Ticket',
    'license'   => 'Führerschein',
    'guestcard' => 'Gästekarte',
    'email'     => 'E-Mail',
    'portal'    => 'Gästeportal',
    'info'      => 'Sonstige Informationen',
    'other'     => 'Sonstiges',
];

// Visible without the password of the emergency folder, and to all families of the trip they belong to.
const DOC_OPEN_KINDS = ['booking', 'ticket', 'guestcard', 'email', 'portal', 'info'];

const DOC_MIMES = [
    'application/pdf' => 'pdf',
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'image/heic' => 'heic',
    'image/heif' => 'heif',
];

const DOC_MAX_BYTES = 15 * 1024 * 1024;

function upload_dir(): string
{
    $dir = config()['upload_dir'] ?? (APP_ROOT . '/uploads');
    if (!is_dir($dir)) {
        if (!@mkdir($dir, 0750, true) && !is_dir($dir)) {
            throw new RuntimeException('Der Upload-Ordner konnte nicht angelegt werden. Bitte Schreibrechte für „uploads“ prüfen.');
        }
    }
    // Files are never served directly – only through files.php after login.
    $ht = $dir . '/.htaccess';
    if (!is_file($ht)) {
        @file_put_contents($ht, "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
        @file_put_contents($dir . '/index.html', '');
    }
    return $dir;
}

function doc_shape(array $d): array
{
    return [
        'id' => (int) $d['id'],
        'trip_id' => $d['trip_id'] !== null ? (int) $d['trip_id'] : null,
        'kind' => $d['kind'],
        'title' => $d['title'],
        'person' => $d['person'],
        'valid_until' => $d['valid_until'],
        'notes' => $d['notes'],
        'url' => $d['url'],
        'file_name' => $d['file_name'],
        'mime' => $d['mime'],
        'size' => $d['size'] !== null ? (int) $d['size'] : null,
        'has_file' => !empty($d['stored_name']),
        'created_at' => $d['created_at'],
    ];
}

/** Web address as typed ("portal.example.de/abc" gets https://), null if empty, false if it is none. Only http(s) – it becomes a link. */
function doc_url(string $v): string|null|false
{
    $v = trim($v);
    if ($v === '') return null;
    if (!preg_match('~^[a-z][a-z0-9+.-]*://~i', $v)) $v = 'https://' . $v;
    if (strlen($v) > 500 || preg_match('/[\s"<>\\\\]/', $v) || !preg_match('~^https?://[^/?#@]+\.[^/?#@]+~i', $v)) return false;
    return $v;
}

/** Needs the password of the emergency folder? Bookings and tickets do not. */
function doc_protected(array $d): bool
{
    return !in_array($d['kind'], DOC_OPEN_KINDS, true);
}

/**
 * Documents the family may see right now: its own ones (protected kinds only while the emergency folder is open) and
 * the bookings and tickets that other families stored for a trip they make together. $tripId null = all trips.
 */
function docs_for_trip(int $familyId, ?int $tripId): array
{
    $open = "d.kind IN ('" . implode("','", DOC_OPEN_KINDS) . "')";
    $own = 'd.family_id = ?' . (vault_unlocked() ? '' : " AND $open");
    $select = 'SELECT d.*, f.name AS family_name FROM {documents} d JOIN {families} f ON f.id = d.family_id WHERE';
    if ($tripId === null) {
        $rows = q("$select ($own) OR ($open AND d.trip_id IN (SELECT id FROM {trips} WHERE family_id = ? UNION SELECT trip_id FROM {trip_families} WHERE family_id = ?))
                   ORDER BY (d.trip_id IS NOT NULL), d.trip_id DESC, d.person, d.kind, d.title", [$familyId, $familyId, $familyId])->fetchAll();
    } else { // the caller has checked that the family takes part
        $rows = q("$select ($own AND (d.trip_id = ? OR d.trip_id IS NULL)) OR ($open AND d.trip_id = ?)
                   ORDER BY (d.trip_id IS NULL), d.kind, d.person, d.title", [$familyId, $tripId, $tripId])->fetchAll();
    }
    return array_map(fn($d) => doc_shape($d) + ['family' => (int) $d['family_id'] === $familyId ? null : $d['family_name']], $rows);
}

function delete_doc_file(?string $stored): void
{
    if ($stored && preg_match('/^[a-f0-9]{64}$/', $stored)) {
        @unlink(upload_dir() . '/' . $stored);
    }
}

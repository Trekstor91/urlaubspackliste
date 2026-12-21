<?php
declare(strict_types=1);

const DOC_KINDS = [
    'booking'   => 'Reisebestätigung',
    'passport'  => 'Reisepass',
    'id'        => 'Personalausweis',
    'insurance' => 'Versicherung',
    'health'    => 'Gesundheit / Impfpass',
    'ticket'    => 'Ticket',
    'license'   => 'Führerschein',
    'other'     => 'Sonstiges',
];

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
        'file_name' => $d['file_name'],
        'mime' => $d['mime'],
        'size' => $d['size'] !== null ? (int) $d['size'] : null,
        'has_file' => !empty($d['stored_name']),
        'created_at' => $d['created_at'],
    ];
}

function docs_for_trip(int $familyId, ?int $tripId): array
{
    if ($tripId === null) {
        $rows = q('SELECT * FROM {documents} WHERE family_id = ? ORDER BY (trip_id IS NOT NULL), trip_id DESC, person, kind, title', [$familyId])->fetchAll();
    } else {
        $rows = q('SELECT * FROM {documents} WHERE family_id = ? AND (trip_id = ? OR trip_id IS NULL) ORDER BY (trip_id IS NULL), kind, person, title', [$familyId, $tripId])->fetchAll();
    }
    return array_map('doc_shape', $rows);
}

function delete_doc_file(?string $stored): void
{
    if ($stored && preg_match('/^[a-f0-9]{64}$/', $stored)) {
        @unlink(upload_dir() . '/' . $stored);
    }
}

function delete_trip_doc_files(int $tripId): void
{
    foreach (q('SELECT stored_name FROM {documents} WHERE trip_id = ?', [$tripId])->fetchAll() as $r) {
        delete_doc_file($r['stored_name']);
    }
}

<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/docs.php';

/*
 * Document storage.
 *   GET  files.php?id=5[&download=1]   → stream the file (login required)
 *   POST files.php  (multipart)        → create/replace a document (login + CSRF)
 */

function fail_json(string $msg, int $status = 400): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

require_installed();
$me = current_user();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (!$me) {
        redirect('login.php');
    }
    $id = (int) ($_GET['id'] ?? 0);
    $fid = (int) current_family_id();
    $d = q('SELECT * FROM {documents} WHERE id = ?', [$id])->fetch();
    // Other families: only bookings and tickets of a trip they take part in.
    if ($d && (int) $d['family_id'] !== $fid && (doc_protected($d) || !$d['trip_id'] || !$fid || !family_trip((int) $d['trip_id'], $fid))) {
        $d = null;
    }
    if ($d && doc_protected($d) && !vault_unlocked()) {
        http_response_code(423);
        header('Content-Type: text/plain; charset=utf-8');
        exit('Die Notfallmappe ist gesperrt. Bitte in der App mit dem Passwort öffnen und die Datei erneut aufrufen.');
    }
    if (!$d || !$d['stored_name'] || !preg_match('/^[a-f0-9]{64}$/', $d['stored_name'])) {
        http_response_code(404);
        exit('Datei nicht gefunden.');
    }
    $path = upload_dir() . '/' . $d['stored_name'];
    if (!is_file($path)) {
        http_response_code(404);
        exit('Die Datei fehlt auf dem Server.');
    }
    session_write_close();
    $name = $d['file_name'] ?: ('dokument.' . (DOC_MIMES[$d['mime']] ?? 'bin'));
    $ascii = preg_replace('/[^A-Za-z0-9._-]+/', '_', $name);
    $disp = isset($_GET['download']) ? 'attachment' : 'inline';
    header('Content-Type: ' . (isset(DOC_MIMES[$d['mime']]) ? $d['mime'] : 'application/octet-stream'));
    header('Content-Length: ' . filesize($path));
    header("Content-Disposition: $disp; filename=\"$ascii\"; filename*=UTF-8''" . rawurlencode($name));
    header('Cache-Control: private, no-store');
    header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    readfile($path);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail_json('Methode nicht erlaubt.', 405);
}
if (!$me) {
    fail_json('Bitte melde dich erneut an.', 401);
}
if (!check_csrf($_POST['csrf'] ?? null)) {
    fail_json('Sicherheits-Token ungültig. Bitte lade die Seite neu.', 419);
}
$unlocked = vault_unlocked();
$fid = (int) current_family_id();
session_write_close();

try {
    $id = (int) ($_POST['id'] ?? 0);
    $existing = $id ? q('SELECT * FROM {documents} WHERE id = ? AND family_id = ?', [$id, $fid])->fetch() : null;
    if ($id && !$existing) {
        fail_json('Dieses Dokument gibt es nicht (mehr).', 404);
    }

    $title = trim((string) ($_POST['title'] ?? ''));
    if ($title === '' || mb_strlen($title) > 150) {
        fail_json('Bitte einen Titel angeben (max. 150 Zeichen).');
    }
    $kind = array_key_exists($_POST['kind'] ?? '', DOC_KINDS) ? $_POST['kind'] : 'other';
    if (!$unlocked && (doc_protected(['kind' => $kind]) || ($existing && doc_protected($existing)))) {
        fail_json('Die Notfallmappe ist gesperrt. Bitte zuerst mit dem Passwort öffnen.', 423);
    }
    $person = trim((string) ($_POST['person'] ?? ''));
    $person = $person === '' ? null : mb_substr($person, 0, 100);
    $notes = trim((string) ($_POST['notes'] ?? ''));
    $notes = $notes === '' ? null : mb_substr($notes, 0, 5000);
    $url = doc_url((string) ($_POST['url'] ?? ''));
    if ($url === false) fail_json('Bitte einen gültigen Link eingeben, z. B. https://www.beispiel.de/gast');
    if ($kind === 'portal' && !$url) fail_json('Bitte den Link zum Gästeportal eingeben.');
    $valid = trim((string) ($_POST['valid_until'] ?? ''));
    if ($valid !== '') {
        $dt = DateTimeImmutable::createFromFormat('!Y-m-d', $valid);
        if (!$dt || $dt->format('Y-m-d') !== $valid) fail_json('Ungültiges Datum bei „Gültig bis“.');
    } else {
        $valid = null;
    }
    $tripId = null;
    if (($_POST['scope'] ?? '') === 'trip') {
        $tripId = (int) ($_POST['trip_id'] ?? 0);
        if (!family_trip($tripId, $fid)) fail_json('Der Urlaub existiert nicht (mehr).');
    }

    $file = $_FILES['file'] ?? null;
    $newFile = null;
    if ($file && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE || $file['size'] > DOC_MAX_BYTES) {
            fail_json('Die Datei ist zu groß (max. ' . (int) (DOC_MAX_BYTES / 1048576) . ' MB, Server-Limit: ' . ini_get('upload_max_filesize') . ').');
        }
        if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
            fail_json('Der Upload ist fehlgeschlagen. Bitte erneut versuchen.');
        }
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']) ?: '';
        if (!isset(DOC_MIMES[$mime])) {
            fail_json('Erlaubt sind PDF, JPG, PNG, WEBP und HEIC.');
        }
        $stored = bin2hex(random_bytes(32));
        if (!move_uploaded_file($file['tmp_name'], upload_dir() . '/' . $stored)) {
            fail_json('Die Datei konnte nicht gespeichert werden. Schreibrechte für „uploads“ prüfen.', 500);
        }
        @chmod(upload_dir() . '/' . $stored, 0640);
        $orig = mb_substr(basename(str_replace('\\', '/', (string) $file['name'])), 0, 255);
        $newFile = ['name' => $orig, 'stored' => $stored, 'mime' => $mime, 'size' => (int) $file['size']];
    }
    $removeFile = !empty($_POST['remove_file']);

    if ($existing) {
        q('UPDATE {documents} SET trip_id=?, kind=?, title=?, person=?, valid_until=?, notes=?, url=? WHERE id=?', [$tripId, $kind, $title, $person, $valid, $notes, $url, $id]);
        if ($newFile || $removeFile) {
            q('UPDATE {documents} SET file_name=?, stored_name=?, mime=?, size=? WHERE id=?', [$newFile['name'] ?? null, $newFile['stored'] ?? null, $newFile['mime'] ?? null, $newFile['size'] ?? null, $id]);
            delete_doc_file($existing['stored_name']); // only once the new state is stored
        }
    } else {
        q('INSERT INTO {documents} (family_id, trip_id, kind, title, person, valid_until, notes, url, file_name, stored_name, mime, size, uploaded_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', [
            $fid, $tripId, $kind, $title, $person, $valid, $notes, $url, $newFile['name'] ?? null, $newFile['stored'] ?? null, $newFile['mime'] ?? null, $newFile['size'] ?? null, $me['id'],
        ]);
        $id = (int) db()->lastInsertId();
    }
    $newFile = null; // belongs to the document from here on
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['document' => doc_shape(q('SELECT * FROM {documents} WHERE id = ?', [$id])->fetch())], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[packliste] ' . $e);
    if (!empty($newFile)) {
        delete_doc_file($newFile['stored']); // not referenced by any document
    }
    fail_json(($e instanceof RuntimeException && !$e instanceof PDOException) ? $e->getMessage() : 'Da ist etwas schiefgelaufen. Bitte erneut versuchen.', 500);
}

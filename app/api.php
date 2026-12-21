<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/route.php';
require __DIR__ . '/inc/docs.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

final class ApiError extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

function out(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function str_in(array $in, string $key, int $max, bool $required = false, string $label = 'Feld'): ?string
{
    $v = isset($in[$key]) ? trim((string) $in[$key]) : '';
    if ($v === '') {
        if ($required) {
            throw new ApiError($label . ' darf nicht leer sein.');
        }
        return null;
    }
    if (mb_strlen($v) > $max) {
        throw new ApiError($label . ' ist zu lang (max. ' . $max . ' Zeichen).');
    }
    return $v;
}

function date_in(array $in, string $key): ?string
{
    $v = trim((string) ($in[$key] ?? ''));
    if ($v === '') {
        return null;
    }
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $v);
    if (!$d || $d->format('Y-m-d') !== $v) {
        throw new ApiError('Ungültiges Datum.');
    }
    return $v;
}

function time_in(array $in, string $key): ?string
{
    $v = trim((string) ($in[$key] ?? ''));
    if ($v === '') {
        return null;
    }
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d)(:00)?$/', $v)) {
        throw new ApiError('Ungültige Uhrzeit.');
    }
    return substr($v, 0, 5) . ':00';
}

function id_in(array $in, string $key = 'id'): int
{
    $id = filter_var($in[$key] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($id === false) {
        throw new ApiError('Ungültige ID.');
    }
    return (int) $id;
}

const THEMES = ['sea', 'sun', 'forest', 'snow', 'city', 'dusk'];
const CAT_ICONS = ['user', 'baby', 'dog', 'gamepad-2', 'laptop', 'apple', 'utensils', 'shirt', 'pill', 'bath', 'book-open', 'camera', 'umbrella', 'sun', 'tent', 'car', 'key-round', 'package', 'heart', 'house', 'mountain-snow', 'palmtree', 'tag', 'sparkles'];

// ---------- Loaders ----------

function trips_list(): array
{
    $rows = q('SELECT t.id, t.name, t.destination, t.start_date, t.end_date, t.theme, t.home_address,
                      COUNT(i.id) AS total, COALESCE(SUM(i.packed),0) AS packed
               FROM {trips} t
               LEFT JOIN {categories} c ON c.trip_id = t.id
               LEFT JOIN {items} i ON i.category_id = c.id
               GROUP BY t.id
               ORDER BY (t.start_date IS NULL), t.start_date DESC, t.id DESC')->fetchAll();
    return array_map(fn($r) => [
        'id' => (int) $r['id'],
        'name' => $r['name'],
        'destination' => $r['destination'],
        'start_date' => $r['start_date'],
        'end_date' => $r['end_date'],
        'theme' => $r['theme'],
        'home_address' => $r['home_address'],
        'total' => (int) $r['total'],
        'packed' => (int) $r['packed'],
    ], $rows);
}

function trip_row(int $id): array
{
    $t = q('SELECT id, name, destination, start_date, end_date, stay_days, notes, theme, home_address, house_address, departure_time, checkin_time,
                   route_distance_m, route_duration_s, route_from, route_to, route_error FROM {trips} WHERE id = ?', [$id])->fetch();
    if (!$t) {
        throw new ApiError('Diesen Urlaub gibt es nicht (mehr).', 404);
    }
    $t['id'] = (int) $t['id'];
    $t['stay_days'] = $t['stay_days'] !== null ? (int) $t['stay_days'] : null;
    $t['departure_time'] = $t['departure_time'] ? substr($t['departure_time'], 0, 5) : null;
    $t['checkin_time'] = $t['checkin_time'] ? substr($t['checkin_time'], 0, 5) : null;
    $t['route_distance_m'] = $t['route_distance_m'] !== null ? (int) $t['route_distance_m'] : null;
    $t['route_duration_s'] = $t['route_duration_s'] !== null ? (int) $t['route_duration_s'] : null;
    return $t;
}

function item_shape(array $i, array $details = []): array
{
    return [
        'id' => (int) $i['id'],
        'category_id' => (int) $i['category_id'],
        'name' => $i['name'],
        'quantity' => $i['quantity'],
        'per_day' => (bool) ($i['per_day'] ?? false),
        'extra' => (int) ($i['extra'] ?? 0),
        'notes' => $i['notes'],
        'packed' => (bool) $i['packed'],
        'details' => $details,
    ];
}

function detail_shape(array $d): array
{
    return ['id' => (int) $d['id'], 'item_id' => (int) $d['item_id'], 'text' => $d['text'], 'done' => (bool) $d['done']];
}

function category_shape(array $c): array
{
    return ['id' => (int) $c['id'], 'trip_id' => (int) $c['trip_id'], 'name' => $c['name'], 'kind' => $c['kind'], 'icon' => $c['icon'], 'items' => []];
}

function trip_full(int $id): array
{
    $trip = trip_row($id);
    $cats = q('SELECT * FROM {categories} WHERE trip_id = ? ORDER BY sort, id', [$id])->fetchAll();
    $items = q('SELECT i.* FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = ? ORDER BY i.sort, i.id', [$id])->fetchAll();
    $details = q('SELECT d.* FROM {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id
                  WHERE c.trip_id = ? ORDER BY d.sort, d.id', [$id])->fetchAll();
    $byItem = [];
    foreach ($details as $d) {
        $byItem[(int) $d['item_id']][] = detail_shape($d);
    }
    $byCat = [];
    foreach ($items as $i) {
        $byCat[(int) $i['category_id']][] = item_shape($i, $byItem[(int) $i['id']] ?? []);
    }
    $trip['categories'] = array_map(function ($c) use ($byCat) {
        $s = category_shape($c);
        $s['items'] = $byCat[(int) $c['id']] ?? [];
        return $s;
    }, $cats);
    $trip['documents'] = docs_for_trip($id);
    return $trip;
}

function item_full(int $id): array
{
    $i = q('SELECT * FROM {items} WHERE id = ?', [$id])->fetch();
    if (!$i) {
        throw new ApiError('Diesen Eintrag gibt es nicht (mehr).', 404);
    }
    $details = array_map('detail_shape', q('SELECT * FROM {item_details} WHERE item_id = ? ORDER BY sort, id', [$id])->fetchAll());
    return item_shape($i, $details);
}

function next_sort(string $table, string $col, int $parent): int
{
    return (int) q("SELECT COALESCE(MAX(sort), -1) + 1 FROM {{$table}} WHERE {$col} = ?", [$parent])->fetchColumn();
}

function copy_trip_contents(int $from, int $to, bool $resetPacked): void
{
    $cats = q('SELECT * FROM {categories} WHERE trip_id = ? ORDER BY sort, id', [$from])->fetchAll();
    foreach ($cats as $c) {
        q('INSERT INTO {categories} (trip_id, name, kind, icon, sort) VALUES (?,?,?,?,?)', [$to, $c['name'], $c['kind'], $c['icon'], $c['sort']]);
        $newCat = (int) db()->lastInsertId();
        foreach (q('SELECT * FROM {items} WHERE category_id = ? ORDER BY sort, id', [$c['id']])->fetchAll() as $i) {
            q('INSERT INTO {items} (category_id, name, quantity, per_day, extra, notes, packed, sort) VALUES (?,?,?,?,?,?,?,?)',
                [$newCat, $i['name'], $i['quantity'], $i['per_day'], $i['extra'], $i['notes'], $resetPacked ? 0 : $i['packed'], $i['sort']]);
            $newItem = (int) db()->lastInsertId();
            foreach (q('SELECT * FROM {item_details} WHERE item_id = ? ORDER BY sort, id', [$i['id']])->fetchAll() as $d) {
                q('INSERT INTO {item_details} (item_id, text, done, sort) VALUES (?,?,?,?)', [$newItem, $d['text'], $resetPacked ? 0 : $d['done'], $d['sort']]);
            }
        }
    }
}

function users_list(): array
{
    return array_map(fn($u) => [
        'id' => (int) $u['id'],
        'username' => $u['username'],
        'display_name' => $u['display_name'],
        'is_admin' => (bool) $u['is_admin'],
        'created_at' => $u['created_at'],
    ], q('SELECT id, username, display_name, is_admin, created_at FROM {users} ORDER BY is_admin DESC, display_name')->fetchAll());
}

function require_admin(array $me): void
{
    if (empty($me['is_admin'])) {
        throw new ApiError('Nur der Admin darf Benutzer verwalten.', 403);
    }
}

// ---------- Dispatcher ----------

try {
    if (!is_installed()) {
        throw new ApiError('Die App ist noch nicht eingerichtet.', 503);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        throw new ApiError('Nur POST erlaubt.', 405);
    }
    $me = current_user();
    if (!$me) {
        throw new ApiError('Bitte melde dich erneut an.', 401);
    }
    if (!check_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        throw new ApiError('Sicherheits-Token ungültig. Bitte lade die Seite neu.', 419);
    }
    session_write_close();

    $in = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($in)) {
        throw new ApiError('Ungültige Anfrage.');
    }
    $action = (string) ($in['action'] ?? '');

    switch ($action) {
        case 'bootstrap':
            out(['me' => ['id' => (int) $me['id'], 'username' => $me['username'], 'display_name' => $me['display_name'], 'is_admin' => (bool) $me['is_admin']],
                 'trips' => trips_list(), 'themes' => THEMES, 'icons' => CAT_ICONS, 'doc_kinds' => DOC_KINDS, 'version' => APP_VERSION]);

        case 'trips.list':
            out(['trips' => trips_list()]);

        case 'trip.get':
            out(['trip' => trip_full(id_in($in))]);

        case 'trip.create': {
            $name = str_in($in, 'name', 150, true, 'Der Name');
            $theme = in_array($in['theme'] ?? '', THEMES, true) ? $in['theme'] : 'sea';
            $start = date_in($in, 'start_date');
            $end = date_in($in, 'end_date');
            if ($start && $end && $end < $start) {
                throw new ApiError('Das Rückreisedatum liegt vor der Abreise.');
            }
            db()->beginTransaction();
            q('INSERT INTO {trips} (name, destination, start_date, end_date, notes, theme, home_address, house_address, departure_time, checkin_time, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                [$name, str_in($in, 'destination', 150, false, 'Das Reiseziel'), $start, $end, str_in($in, 'notes', 5000, false, 'Die Notiz'), $theme,
                 str_in($in, 'home_address', 255, false, 'Die Startadresse'), str_in($in, 'house_address', 255, false, 'Die Adresse der Unterkunft'),
                 time_in($in, 'departure_time'), time_in($in, 'checkin_time'), $me['id']]);
            $id = (int) db()->lastInsertId();
            if (!empty($in['copy_from'])) {
                trip_row(id_in($in, 'copy_from'));
                copy_trip_contents(id_in($in, 'copy_from'), $id, true);
            }
            db()->commit();
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        case 'trip.update': {
            $id = id_in($in);
            trip_row($id);
            $name = str_in($in, 'name', 150, true, 'Der Name');
            $theme = in_array($in['theme'] ?? '', THEMES, true) ? $in['theme'] : 'sea';
            $start = date_in($in, 'start_date');
            $end = date_in($in, 'end_date');
            if ($start && $end && $end < $start) {
                throw new ApiError('Das Rückreisedatum liegt vor der Abreise.');
            }
            q('UPDATE {trips} SET name=?, destination=?, start_date=?, end_date=?, notes=?, theme=?, home_address=?, house_address=?, departure_time=?, checkin_time=? WHERE id=?',
                [$name, str_in($in, 'destination', 150, false, 'Das Reiseziel'), $start, $end, str_in($in, 'notes', 5000, false, 'Die Notiz'), $theme,
                 str_in($in, 'home_address', 255, false, 'Die Startadresse'), str_in($in, 'house_address', 255, false, 'Die Adresse der Unterkunft'),
                 time_in($in, 'departure_time'), time_in($in, 'checkin_time'), $id]);
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        case 'trip.delete':
            delete_trip_doc_files(id_in($in));
            q('DELETE FROM {trips} WHERE id = ?', [id_in($in)]);
            out(['trips' => trips_list()]);

        case 'trip.days': {
            $id = id_in($in);
            trip_row($id);
            $d = $in['stay_days'] ?? null;
            $d = ($d === null || $d === '') ? null : max(1, min(365, (int) $d));
            q('UPDATE {trips} SET stay_days = ? WHERE id = ?', [$d, $id]);
            out(['stay_days' => $d]);
        }

        case 'route.calc': {
            $id = id_in($in);
            trip_row($id);
            session_write_close();
            $err = update_trip_route($id, !empty($in['force']));
            $t = trip_row($id);
            out(['route' => array_intersect_key($t, array_flip(['route_distance_m', 'route_duration_s', 'route_from', 'route_to', 'route_error'])), 'error_text' => $err]);
        }

        case 'docs.list':
            out(['documents' => docs_for_trip(isset($in['trip_id']) && $in['trip_id'] ? id_in($in, 'trip_id') : null),
                 'trips' => array_map(fn($t) => ['id' => $t['id'], 'name' => $t['name']], trips_list())]);

        case 'doc.delete': {
            $id = id_in($in);
            $d = q('SELECT stored_name FROM {documents} WHERE id = ?', [$id])->fetch();
            if ($d) {
                delete_doc_file($d['stored_name']);
                q('DELETE FROM {documents} WHERE id = ?', [$id]);
            }
            out(['ok' => true]);
        }

        case 'trip.reset': {
            $id = id_in($in);
            q('UPDATE {items} i JOIN {categories} c ON c.id = i.category_id SET i.packed = 0 WHERE c.trip_id = ?', [$id]);
            q('UPDATE {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id SET d.done = 0 WHERE c.trip_id = ?', [$id]);
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        case 'category.create': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $kind = ($in['kind'] ?? '') === 'person' ? 'person' : 'thing';
            $icon = in_array($in['icon'] ?? '', CAT_ICONS, true) ? $in['icon'] : ($kind === 'person' ? 'user' : 'package');
            q('INSERT INTO {categories} (trip_id, name, kind, icon, sort) VALUES (?,?,?,?,?)',
                [$tripId, str_in($in, 'name', 100, true, 'Der Name'), $kind, $icon, next_sort('categories', 'trip_id', $tripId)]);
            $c = q('SELECT * FROM {categories} WHERE id = ?', [(int) db()->lastInsertId()])->fetch();
            out(['category' => category_shape($c)]);
        }

        case 'category.update': {
            $id = id_in($in);
            $kind = ($in['kind'] ?? '') === 'person' ? 'person' : 'thing';
            $icon = in_array($in['icon'] ?? '', CAT_ICONS, true) ? $in['icon'] : ($kind === 'person' ? 'user' : 'package');
            q('UPDATE {categories} SET name=?, kind=?, icon=? WHERE id=?', [str_in($in, 'name', 100, true, 'Der Name'), $kind, $icon, $id]);
            $c = q('SELECT * FROM {categories} WHERE id = ?', [$id])->fetch();
            if (!$c) throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
            out(['category' => category_shape($c)]);
        }

        case 'category.delete':
            q('DELETE FROM {categories} WHERE id = ?', [id_in($in)]);
            out(['ok' => true]);

        case 'category.reorder': {
            $ids = array_values(array_filter(array_map('intval', (array) ($in['ids'] ?? []))));
            foreach ($ids as $pos => $cid) {
                q('UPDATE {categories} SET sort = ? WHERE id = ?', [$pos, $cid]);
            }
            out(['ok' => true]);
        }

        case 'item.create': {
            $catId = id_in($in, 'category_id');
            if (!q('SELECT 1 FROM {categories} WHERE id = ?', [$catId])->fetchColumn()) {
                throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
            }
            q('INSERT INTO {items} (category_id, name, quantity, sort) VALUES (?,?,?,?)',
                [$catId, str_in($in, 'name', 150, true, 'Der Name'), str_in($in, 'quantity', 30, false, 'Die Menge'), next_sort('items', 'category_id', $catId)]);
            out(['item' => item_full((int) db()->lastInsertId())]);
        }

        case 'item.update': {
            $id = id_in($in);
            $cur = item_full($id);
            $fields = [];
            $params = [];
            if (array_key_exists('name', $in)) { $fields[] = 'name=?'; $params[] = str_in($in, 'name', 150, true, 'Der Name'); }
            if (array_key_exists('quantity', $in)) { $fields[] = 'quantity=?'; $params[] = str_in($in, 'quantity', 30, false, 'Die Menge'); }
            if (array_key_exists('notes', $in)) { $fields[] = 'notes=?'; $params[] = str_in($in, 'notes', 5000, false, 'Die Notiz'); }
            if (array_key_exists('per_day', $in)) { $fields[] = 'per_day=?'; $params[] = !empty($in['per_day']) ? 1 : 0; }
            if (array_key_exists('extra', $in)) { $fields[] = 'extra=?'; $params[] = max(0, min(9, (int) $in['extra'])); }
            if (array_key_exists('packed', $in)) { $fields[] = 'packed=?'; $params[] = !empty($in['packed']) ? 1 : 0; }
            if (array_key_exists('category_id', $in)) {
                $newCat = id_in($in, 'category_id');
                $same = q('SELECT 1 FROM {categories} a JOIN {categories} b ON a.trip_id = b.trip_id WHERE a.id = ? AND b.id = ?', [$cur['category_id'], $newCat])->fetchColumn();
                if (!$same) throw new ApiError('Die Kategorie gehört zu einem anderen Urlaub.');
                $fields[] = 'category_id=?'; $params[] = $newCat;
            }
            if ($fields) {
                $params[] = $id;
                q('UPDATE {items} SET ' . implode(',', $fields) . ' WHERE id=?', $params);
            }
            out(['item' => item_full($id)]);
        }

        case 'item.delete':
            q('DELETE FROM {items} WHERE id = ?', [id_in($in)]);
            out(['ok' => true]);

        case 'detail.create': {
            $itemId = id_in($in, 'item_id');
            item_full($itemId);
            q('INSERT INTO {item_details} (item_id, text, sort) VALUES (?,?,?)',
                [$itemId, str_in($in, 'text', 200, true, 'Das Detail'), next_sort('item_details', 'item_id', $itemId)]);
            out(['item' => item_full($itemId)]);
        }

        case 'detail.update': {
            $id = id_in($in);
            $d = q('SELECT * FROM {item_details} WHERE id = ?', [$id])->fetch();
            if (!$d) throw new ApiError('Dieses Detail gibt es nicht (mehr).', 404);
            if (array_key_exists('text', $in)) q('UPDATE {item_details} SET text=? WHERE id=?', [str_in($in, 'text', 200, true, 'Das Detail'), $id]);
            if (array_key_exists('done', $in)) q('UPDATE {item_details} SET done=? WHERE id=?', [!empty($in['done']) ? 1 : 0, $id]);
            out(['item' => item_full((int) $d['item_id'])]);
        }

        case 'detail.delete': {
            $id = id_in($in);
            $itemId = (int) q('SELECT item_id FROM {item_details} WHERE id = ?', [$id])->fetchColumn();
            q('DELETE FROM {item_details} WHERE id = ?', [$id]);
            out(['item' => $itemId ? item_full($itemId) : null]);
        }

        case 'me.password': {
            $row = q('SELECT password_hash FROM {users} WHERE id = ?', [$me['id']])->fetch();
            if (!password_verify((string) ($in['current'] ?? ''), $row['password_hash'])) {
                throw new ApiError('Das aktuelle Passwort stimmt nicht.');
            }
            $new = (string) ($in['new'] ?? '');
            if (mb_strlen($new) < 8) throw new ApiError('Das neue Passwort braucht mindestens 8 Zeichen.');
            q('UPDATE {users} SET password_hash = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $me['id']]);
            out(['ok' => true]);
        }

        case 'users.list':
            require_admin($me);
            out(['users' => users_list()]);

        case 'users.create': {
            require_admin($me);
            $username = str_in($in, 'username', 60, true, 'Der Benutzername');
            if (!preg_match('/^[A-Za-z0-9._\-]{3,60}$/', $username)) throw new ApiError('Benutzername: 3–60 Zeichen, nur Buchstaben, Ziffern, . _ -');
            $name = str_in($in, 'display_name', 100, true, 'Der Anzeigename');
            $pw = (string) ($in['password'] ?? '');
            if (mb_strlen($pw) < 8) throw new ApiError('Das Passwort braucht mindestens 8 Zeichen.');
            if (q('SELECT 1 FROM {users} WHERE username = ?', [$username])->fetchColumn()) throw new ApiError('Diesen Benutzernamen gibt es schon.');
            q('INSERT INTO {users} (username, display_name, password_hash, is_admin) VALUES (?,?,?,0)', [$username, $name, password_hash($pw, PASSWORD_DEFAULT)]);
            out(['users' => users_list()]);
        }

        case 'users.update': {
            require_admin($me);
            $id = id_in($in);
            if (array_key_exists('display_name', $in)) q('UPDATE {users} SET display_name=? WHERE id=?', [str_in($in, 'display_name', 100, true, 'Der Anzeigename'), $id]);
            if (!empty($in['password'])) {
                if (mb_strlen((string) $in['password']) < 8) throw new ApiError('Das Passwort braucht mindestens 8 Zeichen.');
                q('UPDATE {users} SET password_hash=? WHERE id=?', [password_hash((string) $in['password'], PASSWORD_DEFAULT), $id]);
            }
            out(['users' => users_list()]);
        }

        case 'users.delete': {
            require_admin($me);
            $id = id_in($in);
            if ($id === (int) $me['id']) throw new ApiError('Du kannst dein eigenes Admin-Konto nicht löschen.');
            q('DELETE FROM {users} WHERE id = ? AND is_admin = 0', [$id]);
            out(['users' => users_list()]);
        }

        default:
            throw new ApiError('Unbekannte Aktion.', 404);
    }
} catch (ApiError $e) {
    if (db_in_tx()) db()->rollBack();
    out(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    if (db_in_tx()) db()->rollBack();
    error_log('[packliste] ' . $e);
    out(['error' => 'Da ist etwas schiefgelaufen. Bitte versuche es gleich noch einmal.'], 500);
}

function db_in_tx(): bool
{
    try {
        return is_installed() && db()->inTransaction();
    } catch (Throwable) {
        return false;
    }
}

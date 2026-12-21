<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/route.php';
require __DIR__ . '/inc/docs.php';
require __DIR__ . '/inc/weather.php';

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

const THEMES = ['ocean', 'winter', 'sea', 'sun', 'forest', 'snow', 'city', 'dusk'];
const CAT_ICONS = ['user', 'baby', 'dog', 'gamepad-2', 'laptop', 'apple', 'utensils', 'shirt', 'pill', 'bath', 'book-open', 'camera', 'umbrella', 'sun', 'tent', 'car', 'key-round', 'package', 'heart', 'house', 'mountain-snow', 'palmtree', 'tag', 'sparkles'];

/** Parses German or plain money input: "1.500", "1.500,50", "23,5", "61", "12.99". */
function money_in($v): float
{
    $s = preg_replace('/[\s€]/u', '', (string) $v);
    if (str_contains($s, ',')) $s = str_replace(['.', ','], ['', '.'], $s);
    elseif (preg_match('/^\d{1,3}(\.\d{3})+$/', $s)) $s = str_replace('.', '', $s);
    return is_numeric($s) ? (float) $s : 0.0;
}

/** Clothing that is usually changed every day (socks, underwear, shirts …). */
function is_daily_clothing(string $name): bool
{
    return (bool) preg_match('/(?<!\p{L})(socke[n]?|strümpfe|strumpf|strumpfhose[n]?|kniestrümpfe|unterhose[n]?|unterhemd(en)?|unterwäsche|slips?|boxershorts|panties|t-?shirts?|shirts?|tops?|tanktops?|bodys?|bhs?)(?!\p{L})/iu', $name);
}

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
                   key_pickup, key_pickup_note, persons_closed, route_distance_m, route_duration_s, route_from, route_to, route_error FROM {trips} WHERE id = ?', [$id])->fetch();
    if (!$t) {
        throw new ApiError('Diesen Urlaub gibt es nicht (mehr).', 404);
    }
    $t['id'] = (int) $t['id'];
    $t['persons_closed'] = (bool) $t['persons_closed'];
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
        'to_buy' => (bool) ($i['to_buy'] ?? false),
        'forgotten' => (bool) ($i['forgotten'] ?? false),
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
    $trip['docs_locked'] = !vault_unlocked();
    $trip['documents'] = $trip['docs_locked'] ? [] : docs_for_trip($id);
    $trip['todos'] = todos_for($id);
    $trip['expenses'] = expenses_for($id);
    $trip['plan'] = plan_for($id);
    $trip['memory'] = memory_list();
    $trip['fp'] = trip_fingerprint($id);
    return $trip;
}

const MEAL_SLOTS = ['morning', 'noon', 'afternoon', 'evening'];
const ACT_SLOTS = ['day', 'morning', 'noon', 'afternoon', 'evening'];

/** Meal plan, shopping at the destination and activities of a trip. */
function plan_for(int $tripId): array
{
    return [
        'meals' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'day_no' => (int) $r['day_no'], 'slot' => $r['slot'], 'title' => $r['title'],
            'notes' => $r['notes'], 'eat_out' => (bool) $r['eat_out'], 'time' => hm($r['meal_time']),
        ], q('SELECT * FROM {meals} WHERE trip_id = ? ORDER BY day_no, FIELD(slot, \'morning\', \'noon\', \'afternoon\', \'evening\')', [$tripId])->fetchAll()),
        'shop' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'meal_id' => $r['meal_id'] !== null ? (int) $r['meal_id'] : null, 'text' => $r['text'], 'bought' => (bool) $r['bought'],
        ], q('SELECT * FROM {local_shop} WHERE trip_id = ? ORDER BY sort, id', [$tripId])->fetchAll()),
        'activities' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'day_no' => $r['day_no'] !== null ? (int) $r['day_no'] : null, 'slot' => $r['slot'], 'title' => $r['title'],
            'notes' => $r['notes'], 'bad_weather' => (bool) $r['bad_weather'], 'done' => (bool) $r['done'],
            'start_time' => hm($r['start_time']), 'end_time' => hm($r['end_time']),
        ], q('SELECT * FROM {activities} WHERE trip_id = ? ORDER BY (day_no IS NULL), day_no, (start_time IS NULL), start_time, FIELD(slot, \'day\', \'morning\', \'noon\', \'afternoon\', \'evening\'), sort, id', [$tripId])->fetchAll()),
    ];
}

/** Part of the day for a clock time (keeps the PDF and older views meaningful). */
function act_slot_for(string $time): string
{
    $h = (int) substr($time, 0, 2);
    return $h < 11 ? 'morning' : ($h < 14 ? 'noon' : ($h < 18 ? 'afternoon' : 'evening'));
}

function hm(?string $t): ?string
{
    return $t ? substr($t, 0, 5) : null;
}

function plan_trip_of(string $table, int $id): int
{
    $tripId = q("SELECT trip_id FROM {{$table}} WHERE id = ?", [$id])->fetchColumn();
    if (!$tripId) {
        throw new ApiError('Diesen Eintrag gibt es nicht (mehr).', 404);
    }
    return (int) $tripId;
}

function day_in(array $in, bool $nullable): ?int
{
    $d = $in['day_no'] ?? null;
    if ($d === null || $d === '') {
        if ($nullable) return null;
        throw new ApiError('Bitte einen Tag wählen.');
    }
    return max(1, min(365, (int) $d));
}

function todos_for(int $tripId): array
{
    return array_map(fn($r) => [
        'id' => (int) $r['id'], 'phase' => $r['phase'], 'text' => $r['text'],
        'days_before' => $r['days_before'] !== null ? (int) $r['days_before'] : null, 'done' => (bool) $r['done'],
    ], q('SELECT * FROM {todos} WHERE trip_id = ? ORDER BY phase, (days_before IS NULL), days_before DESC, sort, id', [$tripId])->fetchAll());
}

function expenses_for(int $tripId): array
{
    return array_map(fn($r) => [
        'id' => (int) $r['id'], 'spent_on' => $r['spent_on'], 'amount' => (float) $r['amount'],
        'category' => $r['category'], 'text' => $r['text'], 'paid_by' => $r['paid_by'],
    ], q('SELECT * FROM {expenses} WHERE trip_id = ? ORDER BY spent_on DESC, id DESC', [$tripId])->fetchAll());
}

function memory_list(): array
{
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'key' => $r['name_key'], 'category' => $r['category'], 'times' => (int) $r['times'], 'last_trip' => $r['last_trip']],
        q('SELECT * FROM {forgot_memory} ORDER BY times DESC, updated_at DESC')->fetchAll());
}

function name_key(string $s): string
{
    return mb_substr(mb_strtolower(trim(preg_replace('/\s+/', ' ', $s))), 0, 150);
}

function memory_add(string $name, ?string $category, ?string $tripName): void
{
    q('INSERT INTO {forgot_memory} (name, name_key, category, last_trip) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE times = times + 1, last_trip = VALUES(last_trip), category = COALESCE(VALUES(category), category)',
        [mb_substr($name, 0, 150), name_key($name), $category, $tripName]);
}

function trip_fingerprint(int $id): string
{
    $row = q("SELECT CONCAT_WS('|', t.updated_at, t.stay_days, t.persons_closed,
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(i.updated_at),''),':',COALESCE(SUM(i.packed),0),':',COALESCE(SUM(i.to_buy),0)) FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(SUM(c.sort),0),':',COALESCE(SUM(CRC32(CONCAT(c.name,c.icon,c.kind))),0)) FROM {categories} c WHERE c.trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(SUM(d.done),0),':',COALESCE(SUM(CRC32(d.text)),0)) FROM {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),''),':',COALESCE(SUM(done),0)) FROM {todos} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(SUM(amount),0)) FROM {expenses} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),'')) FROM {meals} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),''),':',COALESCE(SUM(bought),0)) FROM {local_shop} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),''),':',COALESCE(SUM(done),0)) FROM {activities} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(id),0)) FROM {documents} WHERE trip_id = t.id OR trip_id IS NULL),
        " . (vault_unlocked() ? "'v1'" : "'v0'") . ",
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),'')) FROM {forgot_memory})
    ) FROM {trips} t WHERE t.id = ?", [$id])->fetchColumn();
    return sha1((string) $row);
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
    foreach (q('SELECT * FROM {todos} WHERE trip_id = ? ORDER BY sort, id', [$from])->fetchAll() as $td) {
        q('INSERT INTO {todos} (trip_id, phase, text, days_before, sort) VALUES (?,?,?,?,?)', [$to, $td['phase'], $td['text'], $td['days_before'], $td['sort']]);
    }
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

function vault_state(): array
{
    return ['set' => vault_is_set(), 'unlocked' => vault_unlocked(), 'until' => vault_unlocked() ? (int) $_SESSION['vault_until'] : null, 'locked_for' => vault_lock_seconds()];
}

function require_vault(): void
{
    if (!vault_unlocked()) {
        throw new ApiError('Die Notfallmappe ist gesperrt. Bitte zuerst mit dem Passwort öffnen.', 423);
    }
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
    $in = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($in)) {
        throw new ApiError('Ungültige Anfrage.');
    }
    $action = (string) ($in['action'] ?? '');
    if (!str_starts_with($action, 'vault.')) {
        session_write_close(); // only vault actions write to the session
    }

    switch ($action) {
        case 'bootstrap':
            out(['me' => ['id' => (int) $me['id'], 'username' => $me['username'], 'display_name' => $me['display_name'], 'is_admin' => (bool) $me['is_admin']],
                 'trips' => trips_list(), 'themes' => THEMES, 'icons' => CAT_ICONS, 'doc_kinds' => DOC_KINDS, 'version' => APP_VERSION, 'vault' => vault_state()]);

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
            q('INSERT INTO {trips} (name, destination, start_date, end_date, notes, theme, home_address, house_address, departure_time, checkin_time, key_pickup, key_pickup_note, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$name, str_in($in, 'destination', 150, false, 'Das Reiseziel'), $start, $end, str_in($in, 'notes', 5000, false, 'Die Notiz'), $theme,
                 str_in($in, 'home_address', 255, false, 'Die Startadresse'), str_in($in, 'house_address', 255, false, 'Die Adresse der Unterkunft'),
                 time_in($in, 'departure_time'), time_in($in, 'checkin_time'),
                 str_in($in, 'key_pickup', 255, false, 'Der Ort der Schlüsselabholung'), str_in($in, 'key_pickup_note', 255, false, 'Der Hinweis zur Schlüsselabholung'), $me['id']]);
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
            q('UPDATE {trips} SET name=?, destination=?, start_date=?, end_date=?, notes=?, theme=?, home_address=?, house_address=?, departure_time=?, checkin_time=?, key_pickup=?, key_pickup_note=? WHERE id=?',
                [$name, str_in($in, 'destination', 150, false, 'Das Reiseziel'), $start, $end, str_in($in, 'notes', 5000, false, 'Die Notiz'), $theme,
                 str_in($in, 'home_address', 255, false, 'Die Startadresse'), str_in($in, 'house_address', 255, false, 'Die Adresse der Unterkunft'),
                 time_in($in, 'departure_time'), time_in($in, 'checkin_time'),
                 str_in($in, 'key_pickup', 255, false, 'Der Ort der Schlüsselabholung'), str_in($in, 'key_pickup_note', 255, false, 'Der Hinweis zur Schlüsselabholung'), $id]);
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
            require_vault();
            out(['documents' => docs_for_trip(isset($in['trip_id']) && $in['trip_id'] ? id_in($in, 'trip_id') : null),
                 'trips' => array_map(fn($t) => ['id' => $t['id'], 'name' => $t['name']], trips_list())]);

        case 'doc.delete': {
            require_vault();
            $id = id_in($in);
            $d = q('SELECT stored_name FROM {documents} WHERE id = ?', [$id])->fetch();
            if ($d) {
                delete_doc_file($d['stored_name']);
                q('DELETE FROM {documents} WHERE id = ?', [$id]);
            }
            out(['ok' => true]);
        }

        case 'trip.sync':
            out(['fp' => trip_fingerprint(id_in($in))]);

        case 'trip.persons_closed': {
            $id = id_in($in);
            trip_row($id);
            q('UPDATE {trips} SET persons_closed = ? WHERE id = ?', [!empty($in['closed']) ? 1 : 0, $id]);
            out(['persons_closed' => !empty($in['closed'])]);
        }

        case 'weather.get': {
            $id = id_in($in);
            trip_row($id);
            session_write_close();
            $t = q('SELECT * FROM {trips} WHERE id = ?', [$id])->fetch();
            out(['weather' => trip_weather($t)]);
        }

        // ----- templates
        case 'template.list':
            out(['templates' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'kind' => $r['kind'], 'icon' => $r['icon'], 'count' => count(json_decode($r['items_json'], true) ?: [])],
                q('SELECT * FROM {templates} ORDER BY kind, name')->fetchAll())]);

        case 'template.save': {
            $catId = id_in($in, 'category_id');
            $c = q('SELECT * FROM {categories} WHERE id = ?', [$catId])->fetch();
            if (!$c) throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
            $name = str_in($in, 'name', 100, false, 'Der Name') ?? $c['name'];
            $items = [];
            foreach (q('SELECT * FROM {items} WHERE category_id = ? ORDER BY sort, id', [$catId])->fetchAll() as $i) {
                $items[] = [
                    'name' => $i['name'], 'quantity' => $i['quantity'], 'per_day' => (int) $i['per_day'], 'extra' => (int) $i['extra'], 'notes' => $i['notes'],
                    'details' => array_column(q('SELECT text FROM {item_details} WHERE item_id = ? ORDER BY sort, id', [$i['id']])->fetchAll(), 'text'),
                ];
            }
            $existing = q('SELECT id FROM {templates} WHERE name = ?', [$name])->fetchColumn();
            if ($existing && empty($in['overwrite'])) {
                out(['exists' => true, 'name' => $name]);
            }
            if ($existing) {
                q('UPDATE {templates} SET kind=?, icon=?, items_json=? WHERE id=?', [$c['kind'], $c['icon'], json_encode($items, JSON_UNESCAPED_UNICODE), $existing]);
            } else {
                q('INSERT INTO {templates} (name, kind, icon, items_json) VALUES (?,?,?,?)', [$name, $c['kind'], $c['icon'], json_encode($items, JSON_UNESCAPED_UNICODE)]);
            }
            out(['ok' => true, 'name' => $name, 'count' => count($items)]);
        }

        case 'template.delete':
            q('DELETE FROM {templates} WHERE id = ?', [id_in($in)]);
            out(['ok' => true]);

        case 'template.apply': {
            // Creates a new category from a template, or adds missing items to an existing category.
            $tpl = q('SELECT * FROM {templates} WHERE id = ?', [id_in($in, 'template_id')])->fetch();
            if (!$tpl) throw new ApiError('Diese Vorlage gibt es nicht (mehr).', 404);
            $items = json_decode($tpl['items_json'], true) ?: [];
            db()->beginTransaction();
            if (!empty($in['category_id'])) {
                $catId = id_in($in, 'category_id');
                if (!q('SELECT 1 FROM {categories} WHERE id = ?', [$catId])->fetchColumn()) throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
            } else {
                $tripId = id_in($in, 'trip_id');
                trip_row($tripId);
                $name = str_in($in, 'name', 100, false, 'Der Name') ?? $tpl['name'];
                q('INSERT INTO {categories} (trip_id, name, kind, icon, sort) VALUES (?,?,?,?,?)', [$tripId, $name, $tpl['kind'], $tpl['icon'], next_sort('categories', 'trip_id', $tripId)]);
                $catId = (int) db()->lastInsertId();
            }
            $have = array_map('name_key', array_column(q('SELECT name FROM {items} WHERE category_id = ?', [$catId])->fetchAll(), 'name'));
            $added = 0;
            foreach ($items as $it) {
                if (in_array(name_key($it['name']), $have, true)) continue;
                q('INSERT INTO {items} (category_id, name, quantity, per_day, extra, notes, sort) VALUES (?,?,?,?,?,?,?)',
                    [$catId, $it['name'], $it['quantity'] ?? null, (int) ($it['per_day'] ?? 0), (int) ($it['extra'] ?? 0), $it['notes'] ?? null, next_sort('items', 'category_id', $catId)]);
                $iid = (int) db()->lastInsertId();
                foreach (($it['details'] ?? []) as $n => $text) {
                    q('INSERT INTO {item_details} (item_id, text, sort) VALUES (?,?,?)', [$iid, $text, $n]);
                }
                $added++;
            }
            db()->commit();
            $tripId = (int) q('SELECT trip_id FROM {categories} WHERE id = ?', [$catId])->fetchColumn();
            out(['trip' => trip_full($tripId), 'added' => $added, 'category_id' => $catId]);
        }

        // ----- forgotten-things memory
        case 'memory.add': {
            $name = str_in($in, 'name', 150, true, 'Der Name');
            memory_add($name, str_in($in, 'category', 100, false, 'Die Kategorie'), str_in($in, 'trip', 150, false, 'Der Urlaub'));
            out(['memory' => memory_list()]);
        }

        case 'memory.delete':
            q('DELETE FROM {forgot_memory} WHERE id = ?', [id_in($in)]);
            out(['memory' => memory_list()]);

        // ----- to-dos (before departure / return check)
        case 'todo.create': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $phase = ($in['phase'] ?? '') === 'return' ? 'return' : 'before';
            $db = isset($in['days_before']) && $in['days_before'] !== '' && $in['days_before'] !== null ? max(0, min(365, (int) $in['days_before'])) : null;
            q('INSERT INTO {todos} (trip_id, phase, text, days_before, sort) VALUES (?,?,?,?,?)',
                [$tripId, $phase, str_in($in, 'text', 200, true, 'Die Aufgabe'), $phase === 'before' ? $db : null, next_sort('todos', 'trip_id', $tripId)]);
            out(['todos' => todos_for($tripId)]);
        }

        case 'todo.defaults': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $phase = ($in['phase'] ?? '') === 'return' ? 'return' : 'before';
            $defaults = $phase === 'before' ? [
                ['Haustiere / Pflanzen: Betreuung organisieren', 14], ['Auslandskrankenversicherung prüfen', 14], ['Ausweise & Pässe auf Gültigkeit prüfen', 14],
                ['Zeitung / Post pausieren oder Nachbarn fragen', 7], ['Rezepte & Medikamente besorgen', 7], ['Auto checken (Reifen, Öl, Wischwasser)', 5],
                ['Wäsche waschen', 3], ['Kühlschrank leer essen, Verderbliches entsorgen', 1], ['Geräte & Powerbanks laden', 1], ['Navi / Offline-Karten laden', 1],
                ['Mülltonnen rausstellen / Müll entsorgen', 0], ['Heizung runter, Fenster zu, Wasser ab', 0], ['Stecker ziehen (Herd, Kaffeemaschine, TV)', 0], ['Schlüssel beim Nachbarn abgeben', 0],
            ] : [
                ['Ladekabel aus allen Steckdosen', null], ['Kühlschrank & Gefrierfach leeren', null], ['Schränke, Schubladen, unter den Betten prüfen', null],
                ['Bad: Zahnbürsten, Duschzeug, Handtücher', null], ['Kuscheltiere & Spielzeug eingesammelt?', null], ['Müll trennen & entsorgen', null],
                ['Geschirr spülen / Spülmaschine ausräumen', null], ['Fenster schließen, Heizung/Klima aus', null], ['Zählerstände / Endreinigung laut Vermieter', null],
                ['Fotos vom Zustand der Wohnung machen', null], ['Schlüssel abgeben', null], ['Tresor leer? Pässe & Wertsachen eingepackt', null],
            ];
            $have = array_map('name_key', array_column(q('SELECT text FROM {todos} WHERE trip_id = ? AND phase = ?', [$tripId, $phase])->fetchAll(), 'text'));
            foreach ($defaults as $n => [$text, $days]) {
                if (in_array(name_key($text), $have, true)) continue;
                q('INSERT INTO {todos} (trip_id, phase, text, days_before, sort) VALUES (?,?,?,?,?)', [$tripId, $phase, $text, $days, next_sort('todos', 'trip_id', $tripId)]);
            }
            out(['todos' => todos_for($tripId)]);
        }

        case 'todo.update': {
            $id = id_in($in);
            $td = q('SELECT * FROM {todos} WHERE id = ?', [$id])->fetch();
            if (!$td) throw new ApiError('Diese Aufgabe gibt es nicht (mehr).', 404);
            if (array_key_exists('text', $in)) q('UPDATE {todos} SET text = ? WHERE id = ?', [str_in($in, 'text', 200, true, 'Die Aufgabe'), $id]);
            if (array_key_exists('done', $in)) q('UPDATE {todos} SET done = ? WHERE id = ?', [!empty($in['done']) ? 1 : 0, $id]);
            if (array_key_exists('days_before', $in)) q('UPDATE {todos} SET days_before = ? WHERE id = ?', [$in['days_before'] === null || $in['days_before'] === '' ? null : max(0, min(365, (int) $in['days_before'])), $id]);
            out(['todos' => todos_for((int) $td['trip_id'])]);
        }

        case 'todo.delete': {
            $id = id_in($in);
            $tripId = (int) q('SELECT trip_id FROM {todos} WHERE id = ?', [$id])->fetchColumn();
            q('DELETE FROM {todos} WHERE id = ?', [$id]);
            out(['todos' => $tripId ? todos_for($tripId) : []]);
        }

        // ----- holiday cash
        case 'expense.create': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $amount = round(money_in($in['amount'] ?? ''), 2);
            if ($amount <= 0 || $amount > 1000000) throw new ApiError('Bitte einen Betrag größer als 0 eingeben.');
            $cat = in_array($in['category'] ?? '', ['food', 'groceries', 'trip', 'fuel', 'stay', 'shopping', 'other'], true) ? $in['category'] : 'other';
            q('INSERT INTO {expenses} (trip_id, spent_on, amount, category, text, paid_by) VALUES (?,?,?,?,?,?)',
                [$tripId, date_in($in, 'spent_on') ?? date('Y-m-d'), $amount, $cat, str_in($in, 'text', 150, false, 'Die Beschreibung'), str_in($in, 'paid_by', 100, false, 'Bezahlt von')]);
            out(['expenses' => expenses_for($tripId)]);
        }

        case 'expense.delete': {
            $id = id_in($in);
            $tripId = (int) q('SELECT trip_id FROM {expenses} WHERE id = ?', [$id])->fetchColumn();
            q('DELETE FROM {expenses} WHERE id = ?', [$id]);
            out(['expenses' => $tripId ? expenses_for($tripId) : []]);
        }

        // ----- day plan: meals, shopping at the destination, activities
        case 'meal.save': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $day = day_in($in, false);
            $slot = in_array($in['slot'] ?? '', MEAL_SLOTS, true) ? $in['slot'] : throw new ApiError('Unbekannte Mahlzeit.');
            $title = str_in($in, 'title', 150, false, 'Das Gericht') ?? '';
            $notes = str_in($in, 'notes', 2000, false, 'Die Notiz');
            $eatOut = !empty($in['eat_out']) ? 1 : 0;
            $mealTime = time_in($in, 'time');
            $lines = [];
            foreach (preg_split('/\R/u', (string) ($in['ingredients'] ?? '')) as $l) {
                $l = trim(preg_replace('/^[-•*\s]+/u', '', $l));
                if ($l !== '') $lines[] = mb_substr($l, 0, 150);
            }
            $lines = array_slice(array_values(array_unique($lines)), 0, 60);
            $meal = q('SELECT * FROM {meals} WHERE trip_id = ? AND day_no = ? AND slot = ?', [$tripId, $day, $slot])->fetch();
            if ($title === '' && !$lines && !$eatOut && ($notes ?? '') === '' && $mealTime === null) {
                if ($meal) q('DELETE FROM {meals} WHERE id = ?', [$meal['id']]);
                out(['plan' => plan_for($tripId)]);
            }
            if ($meal) {
                q('UPDATE {meals} SET title = ?, notes = ?, eat_out = ?, meal_time = ? WHERE id = ?', [$title, $notes, $eatOut, $mealTime, $meal['id']]);
                $mealId = (int) $meal['id'];
            } else {
                q('INSERT INTO {meals} (trip_id, day_no, slot, meal_time, title, notes, eat_out) VALUES (?,?,?,?,?,?,?)', [$tripId, $day, $slot, $mealTime, $title, $notes, $eatOut]);
                $mealId = (int) db()->lastInsertId();
            }
            // Sync ingredients into the shopping list; keep "bought" for lines that stay.
            $old = q('SELECT id, text FROM {local_shop} WHERE meal_id = ?', [$mealId])->fetchAll();
            $keep = [];
            foreach ($old as $o) {
                if (in_array($o['text'], $lines, true)) $keep[] = $o['text'];
                else q('DELETE FROM {local_shop} WHERE id = ?', [$o['id']]);
            }
            $sort = (int) q('SELECT COALESCE(MAX(sort), -1) + 1 FROM {local_shop} WHERE trip_id = ?', [$tripId])->fetchColumn();
            foreach ($lines as $l) {
                if (in_array($l, $keep, true)) continue;
                q('INSERT INTO {local_shop} (trip_id, meal_id, text, sort) VALUES (?,?,?,?)', [$tripId, $mealId, $l, $sort++]);
            }
            out(['plan' => plan_for($tripId)]);
        }

        case 'meal.delete': {
            $tripId = plan_trip_of('meals', id_in($in));
            q('DELETE FROM {meals} WHERE id = ?', [id_in($in)]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'lshop.add': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $sort = (int) q('SELECT COALESCE(MAX(sort), -1) + 1 FROM {local_shop} WHERE trip_id = ?', [$tripId])->fetchColumn();
            q('INSERT INTO {local_shop} (trip_id, text, sort) VALUES (?,?,?)', [$tripId, str_in($in, 'text', 150, true, 'Der Eintrag'), $sort]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'lshop.update': {
            $tripId = plan_trip_of('local_shop', id_in($in));
            q('UPDATE {local_shop} SET bought = ? WHERE id = ?', [!empty($in['bought']) ? 1 : 0, id_in($in)]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'lshop.delete': {
            $tripId = plan_trip_of('local_shop', id_in($in));
            q('DELETE FROM {local_shop} WHERE id = ? AND meal_id IS NULL', [id_in($in)]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'lshop.reset': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            q('UPDATE {local_shop} SET bought = 0 WHERE trip_id = ?', [$tripId]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'activity.save': {
            $id = isset($in['id']) && $in['id'] !== '' && $in['id'] !== null ? id_in($in) : null;
            $tripId = $id ? plan_trip_of('activities', $id) : id_in($in, 'trip_id');
            trip_row($tripId);
            $slot = in_array($in['slot'] ?? 'day', ACT_SLOTS, true) ? ($in['slot'] ?? 'day') : 'day';
            $start = time_in($in, 'start_time');
            $end = $start ? time_in($in, 'end_time') : null;
            if ($start && $end && $end <= $start) throw new ApiError('Das Ende liegt vor dem Beginn.');
            if ($start) $slot = act_slot_for($start);
            $vals = [day_in($in, true), $slot, $start, $end, str_in($in, 'title', 150, true, 'Die Unternehmung'), str_in($in, 'notes', 2000, false, 'Die Notiz'), !empty($in['bad_weather']) ? 1 : 0];
            if ($id) {
                q('UPDATE {activities} SET day_no = ?, slot = ?, start_time = ?, end_time = ?, title = ?, notes = ?, bad_weather = ? WHERE id = ?', [...$vals, $id]);
            } else {
                $sort = (int) q('SELECT COALESCE(MAX(sort), -1) + 1 FROM {activities} WHERE trip_id = ?', [$tripId])->fetchColumn();
                q('INSERT INTO {activities} (trip_id, day_no, slot, start_time, end_time, title, notes, bad_weather, sort) VALUES (?,?,?,?,?,?,?,?,?)', [$tripId, ...$vals, $sort]);
            }
            out(['plan' => plan_for($tripId)]);
        }

        case 'activity.update': {
            $id = id_in($in);
            $tripId = plan_trip_of('activities', $id);
            if (array_key_exists('done', $in)) q('UPDATE {activities} SET done = ? WHERE id = ?', [!empty($in['done']) ? 1 : 0, $id]);
            if (array_key_exists('day_no', $in)) q('UPDATE {activities} SET day_no = ? WHERE id = ?', [day_in($in, true), $id]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'activity.delete': {
            $tripId = plan_trip_of('activities', id_in($in));
            q('DELETE FROM {activities} WHERE id = ?', [id_in($in)]);
            out(['plan' => plan_for($tripId)]);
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
            $name = str_in($in, 'name', 150, true, 'Der Name');
            $qty = str_in($in, 'quantity', 30, false, 'Die Menge');
            // Daily-worn clothing counts per day automatically, unless a total was typed ("14 Socken") or per_day was given.
            $perDay = array_key_exists('per_day', $in) ? (!empty($in['per_day']) ? 1 : 0) : (($qty === null || $qty === '') && is_daily_clothing($name) ? 1 : 0);
            q('INSERT INTO {items} (category_id, name, quantity, per_day, sort) VALUES (?,?,?,?,?)',
                [$catId, $name, $qty, $perDay, next_sort('items', 'category_id', $catId)]);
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
            if (array_key_exists('to_buy', $in)) { $fields[] = 'to_buy=?'; $params[] = !empty($in['to_buy']) ? 1 : 0; }
            if (array_key_exists('forgotten', $in)) {
                $fields[] = 'forgotten=?'; $params[] = !empty($in['forgotten']) ? 1 : 0;
                if (!empty($in['forgotten']) && !$cur['forgotten']) {
                    $meta = q('SELECT c.name AS cat, t.name AS trip FROM {categories} c JOIN {trips} t ON t.id = c.trip_id WHERE c.id = ?', [$cur['category_id']])->fetch();
                    memory_add($cur['name'], $meta['cat'] ?? null, $meta['trip'] ?? null);
                } elseif (empty($in['forgotten']) && $cur['forgotten']) {
                    q('UPDATE {forgot_memory} SET times = times - 1 WHERE name_key = ?', [name_key($cur['name'])]);
                    q('DELETE FROM {forgot_memory} WHERE times <= 0');
                }
            }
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

        case 'me.pin': {
            $row = q('SELECT pin_hash FROM {users} WHERE id = ?', [$me['id']])->fetch();
            if (!$row['pin_hash'] || !password_verify((string) ($in['current'] ?? ''), $row['pin_hash'])) {
                throw new ApiError('Die aktuelle PIN stimmt nicht.');
            }
            $new = (string) ($in['new'] ?? '');
            if ($p = pin_problem($new)) throw new ApiError($p);
            q('UPDATE {users} SET pin_hash = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $me['id']]);
            remember_revoke_others((int) $me['id']);
            out(['ok' => true]);
        }

        // ----- emergency folder password (vault)
        case 'vault.status':
            out(['vault' => vault_state()]);

        case 'vault.unlock': {
            $err = vault_unlock((string) ($in['password'] ?? ''));
            if ($err) throw new ApiError($err, 403);
            out(['vault' => vault_state()]);
        }

        case 'vault.lock':
            unset($_SESSION['vault_until']);
            out(['vault' => vault_state()]);

        case 'vault.set': {
            $new = (string) ($in['new'] ?? '');
            if (mb_strlen($new) < 6) throw new ApiError('Das Passwort der Notfallmappe braucht mindestens 6 Zeichen.');
            if (mb_strlen($new) > 200) throw new ApiError('Das Passwort ist zu lang.');
            if (vault_is_set()) {
                // Changing needs the current password (counts as an unlock attempt).
                $err = vault_unlock((string) ($in['current'] ?? ''));
                if ($err) throw new ApiError($err, 403);
            }
            set_setting('vault_hash', password_hash($new, PASSWORD_DEFAULT));
            set_setting('vault_fails', '0');
            $_SESSION['vault_until'] = time() + VAULT_MINUTES * 60;
            out(['vault' => vault_state()]);
        }

        case 'users.list':
            require_admin($me);
            out(['users' => users_list()]);

        case 'users.create': {
            require_admin($me);
            $username = str_in($in, 'username', 60, true, 'Der Benutzername');
            if (!preg_match('/^[A-Za-z0-9._\-]{3,60}$/', $username)) throw new ApiError('Benutzername: 3–60 Zeichen, nur Buchstaben, Ziffern, . _ -');
            $name = str_in($in, 'display_name', 100, true, 'Der Anzeigename');
            $pin = (string) ($in['pin'] ?? '');
            if ($p = pin_problem($pin)) throw new ApiError('Start-PIN: ' . $p);
            if (q('SELECT 1 FROM {users} WHERE username = ?', [$username])->fetchColumn()) throw new ApiError('Diesen Benutzernamen gibt es schon.');
            q('INSERT INTO {users} (username, display_name, password_hash, pin_hash, is_admin) VALUES (?,?,?,?,0)',
                [$username, $name, password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), password_hash($pin, PASSWORD_DEFAULT)]);
            out(['users' => users_list()]);
        }

        case 'users.update': {
            require_admin($me);
            $id = id_in($in);
            if (array_key_exists('display_name', $in)) q('UPDATE {users} SET display_name=? WHERE id=?', [str_in($in, 'display_name', 100, true, 'Der Anzeigename'), $id]);
            if (!empty($in['pin'])) {
                if ($p = pin_problem((string) $in['pin'])) throw new ApiError($p);
                // A new PIN also unlocks the account and signs out all of that user's devices.
                q('UPDATE {users} SET pin_hash=?, login_fails=0, locked_until=NULL WHERE id=?', [password_hash((string) $in['pin'], PASSWORD_DEFAULT), $id]);
                if ($id !== (int) $me['id']) q('DELETE FROM {auth_tokens} WHERE user_id = ?', [$id]);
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

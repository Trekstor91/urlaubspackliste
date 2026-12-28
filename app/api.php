<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/route.php';
require __DIR__ . '/inc/docs.php';
require __DIR__ . '/inc/templates_default.php';
require __DIR__ . '/inc/calc.php';
require __DIR__ . '/inc/copy.php';
require __DIR__ . '/inc/budget.php';
require __DIR__ . '/inc/weather.php';
require __DIR__ . '/inc/wifi.php';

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
    if (isset($in[$key]) && !is_scalar($in[$key])) {
        throw new ApiError($label . ' ist ungültig.');
    }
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

/** Clothing that is usually changed every day (socks, underwear, shirts …). */
function is_daily_clothing(string $name): bool
{
    return (bool) preg_match('/(?<!\p{L})(socke[n]?|strümpfe|strumpf|strumpfhose[n]?|kniestrümpfe|unterhose[n]?|unterhemd(en)?|unterwäsche|slips?|boxershorts|panties|t-?shirts?|shirts?|tops?|tanktops?|bodys?|bhs?)(?!\p{L})/iu', $name);
}

/** Price such as "1,99", "1.99 €" or "2". */
function price_in(array $in, string $key): ?string
{
    $v = preg_replace('/\s|€/u', '', (string) ($in[$key] ?? ''));
    if ($v === '') {
        return null;
    }
    if (!preg_match('/^\d{1,5}([.,]\d{1,2})?$/', $v)) {
        throw new ApiError('Bitte den Preis so eingeben: 1,99');
    }
    return str_replace(',', '.', $v);
}

/**
 * Columns for store and offer of a shopping list entry; only what was sent is changed.
 *   store_id    store of the trip or null
 *   store_name  instead: store by name, created if the trip does not have it yet
 *   offer       null = no offer, or {price, from, until} (each optional)
 */
function purchase_in(array $in, int $tripId): array
{
    $cols = [];
    if (array_key_exists('offer', $in)) {
        $o = is_array($in['offer']) ? $in['offer'] : null;
        $cols = ['offer' => $o === null ? 0 : 1, 'offer_price' => $o ? price_in($o, 'price') : null, 'offer_from' => $o ? date_in($o, 'from') : null, 'offer_until' => $o ? date_in($o, 'until') : null];
        if ($cols['offer_from'] && $cols['offer_until'] && $cols['offer_until'] < $cols['offer_from']) {
            throw new ApiError('Das Angebot endet vor seinem Beginn.');
        }
    }
    $name = str_in($in, 'store_name', 60, false, 'Der Laden');
    if ($name !== null) {
        $cols['store_id'] = store_id_for($tripId, $name) ?? add_store($tripId, $name);
    } elseif (array_key_exists('store_id', $in)) {
        $cols['store_id'] = $in['store_id'] ? id_in($in, 'store_id') : null;
        if ($cols['store_id'] && !q('SELECT 1 FROM {stores} WHERE id = ? AND trip_id = ?', [$cols['store_id'], $tripId])->fetchColumn()) {
            throw new ApiError('Diesen Laden gibt es nicht (mehr).', 404);
        }
    }
    return $cols;
}

/**
 * Moves an entry of a shopping list into the archive or back; null = nothing sent.
 *   status       open | bought | ordered
 *   status_date  day of the purchase (default today) or the day it is ordered for
 * Returns [open?, columns].
 */
function archive_in(array $in): ?array
{
    if (!array_key_exists('status', $in)) {
        return null;
    }
    $date = date_in($in, 'status_date');
    return match ($in['status']) {
        'open' => [true, ['bought_on' => null, 'ordered_for' => null]],
        'bought' => [false, ['bought_on' => $date ?? date('Y-m-d'), 'ordered_for' => null]],
        'ordered' => [false, ['bought_on' => null, 'ordered_for' => $date ?? throw new ApiError('Bitte angeben, für welchen Tag bestellt wurde.')]],
        default => throw new ApiError('Unbekannter Status.'),
    };
}

/** Purchases stay in the archive when their meal goes: called before a meal is deleted. */
function keep_bought(int $mealId): void
{
    q('UPDATE {local_shop} SET meal_id = NULL WHERE meal_id = ? AND bought = 1', [$mealId]);
}

function store_id_for(int $tripId, string $name): ?int
{
    return ((int) q('SELECT id FROM {stores} WHERE trip_id = ? AND name = ?', [$tripId, $name])->fetchColumn()) ?: null;
}

function add_store(int $tripId, string $name): int
{
    q('INSERT INTO {stores} (trip_id, name) VALUES (?,?)', [$tripId, $name]);
    return (int) db()->lastInsertId();
}

// ---------- Family guards ----------
// Packing categories and to-dos (unless marked as common), documents, templates and memory belong to exactly one family.
// Meals, shopping at the destination and activities belong to the trip and all families taking part (see inc/trips.php).

function fid(): int
{
    $f = current_family_id();
    if ($f === null) {
        throw new ApiError('Du gehörst noch keiner Familie an. Löse zuerst einen Einladungscode ein.', 409);
    }
    return $f;
}

/** Trip id of a category the current family may use: its own, or a common one of a shared trip (404 otherwise). */
function cat_trip(int $catId): int
{
    $c = q('SELECT trip_id, family_id, shared FROM {categories} WHERE id = ?', [$catId])->fetch();
    if (!$c || ((int) $c['family_id'] !== fid() && !($c['shared'] && family_trip((int) $c['trip_id'], fid())))) {
        throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
    }
    return (int) $c['trip_id'];
}

function item_trip(int $itemId): int
{
    $c = q('SELECT category_id FROM {items} WHERE id = ?', [$itemId])->fetchColumn();
    if (!$c) throw new ApiError('Diesen Eintrag gibt es nicht (mehr).', 404);
    return cat_trip((int) $c);
}

function detail_item(int $detailId): int
{
    $i = q('SELECT item_id FROM {item_details} WHERE id = ?', [$detailId])->fetchColumn();
    if (!$i) throw new ApiError('Dieses Detail gibt es nicht (mehr).', 404);
    item_trip((int) $i);
    return (int) $i;
}

/** Only the family that owns a category may unmark or delete it. */
function owns_category(int $catId): bool
{
    return (int) q('SELECT family_id FROM {categories} WHERE id = ?', [$catId])->fetchColumn() === fid();
}

/** Section of an item: a family taking part in the trip, or null (for everyone / category without sections). */
function item_section(array $in, int $catId): ?int
{
    $c = q('SELECT trip_id, shared, by_family FROM {categories} WHERE id = ?', [$catId])->fetch();
    $f = (int) ($in['family_id'] ?? 0);
    if (!$f || !$c['shared'] || !$c['by_family']) return null;
    if (!in_array($f, array_column(trip_families((int) $c['trip_id']), 'id'), true)) throw new ApiError('Diese Familie ist bei dem Urlaub nicht dabei.');
    return $f;
}

/** Value for categories.shared / todos.shared: only things, and only while other families take part. */
function common_flag(array $in, int $tripId, string $kind): int
{
    return !empty($in['shared']) && $kind === 'thing' && count(trip_families($tripId)) > 1 ? 1 : 0;
}

/** Trip id of a to-do of the current family. */
function todo_trip(int $id): int
{
    $td = q('SELECT trip_id, family_id, shared FROM {todos} WHERE id = ?', [$id])->fetch();
    if (!$td || ((int) $td['family_id'] !== fid() && !($td['shared'] && family_trip((int) $td['trip_id'], fid())))) throw new ApiError('Diese Aufgabe gibt es nicht (mehr).', 404);
    return (int) $td['trip_id'];
}

/** Trip id of an offer noted by the current family. */
function offer_trip(int $id): int
{
    $t = q('SELECT trip_id FROM {offers} WHERE id = ? AND family_id = ?', [$id, fid()])->fetchColumn();
    if (!$t || !family_trip((int) $t, fid())) throw new ApiError('Dieses Angebot gibt es nicht (mehr).', 404);
    return (int) $t;
}

/** Trip id of a row of the shared plan (meals, local_shop, stores, activities) – any family of the trip may use it. */
function plan_trip_of(string $table, int $id): int
{
    $t = q("SELECT trip_id FROM {{$table}} WHERE id = ?", [$id])->fetchColumn();
    if (!$t || !family_trip((int) $t, fid())) throw new ApiError('Diesen Eintrag gibt es nicht (mehr).', 404);
    return (int) $t;
}

function require_family_admin(): void
{
    fid();
    if (family_role() !== 'admin') {
        throw new ApiError('Das darf nur der Admin dieser Familie.', 403);
    }
}

function require_operator(array $me): void
{
    if (empty($me['is_admin'])) {
        throw new ApiError('Das darf nur der Betreiber der App.', 403);
    }
}

// ---------- Loaders ----------

function trips_list(): array
{
    $f = fid();
    $rows = q('SELECT t.id, t.name, t.destination, t.start_date, t.end_date, t.theme, t.stay_days,
                      IF(t.family_id = ?, t.own_start, tf.own_start) AS own_start, IF(t.family_id = ?, t.own_end, tf.own_end) AS own_end,
                      IF(t.family_id = ?, t.home_address, tf.home_address) AS home_address, t.family_id = ? AS organizer,
                      EXISTS (SELECT 1 FROM {trip_families} x WHERE x.trip_id = t.id) AS shared,
                      COALESCE(n.total, 0) AS total, COALESCE(n.packed, 0) AS packed
               FROM {trips} t
               LEFT JOIN {trip_families} tf ON tf.trip_id = t.id AND tf.family_id = ?
               LEFT JOIN (SELECT c.trip_id, COUNT(*) AS total, SUM(' . packed_sql($f) . ') AS packed
                          FROM {categories} c JOIN {items} i ON i.category_id = c.id
                          WHERE (c.family_id = ? OR c.shared = 1) AND ' . own_section_sql($f) . ' GROUP BY c.trip_id) n ON n.trip_id = t.id
               WHERE t.family_id = ? OR tf.family_id IS NOT NULL
               ORDER BY (t.start_date IS NULL), t.start_date DESC, t.id DESC', [$f, $f, $f, $f, $f, $f, $f])->fetchAll();
    return array_map(fn($r) => [
        'id' => (int) $r['id'],
        'name' => $r['name'],
        'destination' => $r['destination'],
        'start_date' => $r['start_date'],
        'end_date' => $r['end_date'],
        'theme' => $r['theme'],
        'home_address' => $r['home_address'],
        'organizer' => (bool) $r['organizer'],
        'shared' => (bool) $r['shared'],
        'total' => (int) $r['total'],
        'packed' => (int) $r['packed'],
    ], array_map('family_view', $rows));
}

function trip_row(int $id): array
{
    $t = family_trip($id, fid());
    if (!$t) {
        throw new ApiError('Diesen Urlaub gibt es nicht (mehr).', 404);
    }
    [$t['own_start'], $t['own_end']] = own_dates($t);
    $t = array_intersect_key($t, array_flip(['id', 'organizer', 'own_start', 'own_end', 'name', 'destination', 'start_date', 'end_date', 'stay_days', 'notes', 'theme', 'home_address', 'house_address',
        'departure_time', 'checkin_time', 'arrive_by', 'key_pickup', 'key_pickup_note', 'persons_closed', 'route_distance_m', 'route_duration_s', 'route_from', 'route_to', 'route_error', 'cal_token', 'wifi_ssid', 'wifi_password', 'wifi_hidden']));
    $t['id'] = (int) $t['id'];
    $t['persons_closed'] = (bool) $t['persons_closed'];
    $t['wifi_hidden'] = (bool) $t['wifi_hidden'];
    $t['stay_days'] = $t['stay_days'] !== null ? (int) $t['stay_days'] : null;
    $t['departure_time'] = $t['departure_time'] ? substr($t['departure_time'], 0, 5) : null;
    $t['checkin_time'] = $t['checkin_time'] ? substr($t['checkin_time'], 0, 5) : null;
    $t['arrive_by'] = $t['arrive_by'] ? substr($t['arrive_by'], 0, 5) : null;
    $t['route_distance_m'] = $t['route_distance_m'] !== null ? (int) $t['route_distance_m'] : null;
    $t['route_duration_s'] = $t['route_duration_s'] !== null ? (int) $t['route_duration_s'] : null;
    return $t;
}

/** $i needs the column for_all (FOR_ALL_SQL); $checks = families that have ticked it, only used for entries for everyone. */
function item_shape(array $i, array $details = [], array $checks = []): array
{
    return [
        'id' => (int) $i['id'],
        'category_id' => (int) $i['category_id'],
        'family_id' => $i['family_id'] === null ? null : (int) $i['family_id'],
        'name' => $i['name'],
        'quantity' => $i['quantity'],
        'per_day' => (bool) ($i['per_day'] ?? false),
        'extra' => (int) ($i['extra'] ?? 0),
        'notes' => $i['notes'],
        'packed' => $i['for_all'] ? in_array(fid(), $checks, true) : (bool) $i['packed'],
        'packed_by' => $i['for_all'] ? $checks : null, // null: one tick is enough
        'to_buy' => (bool) ($i['to_buy'] ?? false),
        'forgotten' => (bool) ($i['forgotten'] ?? false),
        'details' => $details,
    ] + purchase_shape($i);
}

function detail_shape(array $d): array
{
    return ['id' => (int) $d['id'], 'item_id' => (int) $d['item_id'], 'text' => $d['text'], 'done' => (bool) $d['done']];
}

function category_shape(array $c): array
{
    return ['id' => (int) $c['id'], 'trip_id' => (int) $c['trip_id'], 'name' => $c['name'], 'kind' => $c['kind'], 'icon' => $c['icon'],
        'shared' => (bool) $c['shared'], 'by_family' => $c['shared'] && $c['by_family'], 'own' => (int) $c['family_id'] === fid(), 'items' => []];
}

/** Trip details that apply to all families are changed by the organizing family only. */
function require_organizer(int $tripId): void
{
    if (!trip_row($tripId)['organizer']) {
        throw new ApiError('Das kann nur die Familie ändern, die den gemeinsamen Urlaub angelegt hat.', 403);
    }
}

function trip_invites(int $tripId): array
{
    return array_map(fn($r) => ['code' => $r['code'], 'uses' => (int) $r['uses'], 'max_uses' => (int) $r['max_uses'], 'expires_at' => $r['expires_at']],
        q('SELECT * FROM {trip_invites} WHERE trip_id = ? AND expires_at > NOW() AND uses < max_uses ORDER BY created_at DESC, code', [$tripId])->fetchAll());
}

function trip_full(int $id): array
{
    $trip = trip_row($id);
    $cats = q('SELECT * FROM {categories} WHERE trip_id = ? AND (family_id = ? OR shared = 1) ORDER BY sort, id', [$id, fid()])->fetchAll();
    $items = q('SELECT i.*, ' . FOR_ALL_SQL . ' AS for_all FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = ? AND (c.family_id = ? OR c.shared = 1) ORDER BY i.sort, i.id', [$id, fid()])->fetchAll();
    $details = q('SELECT d.* FROM {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id
                  WHERE c.trip_id = ? AND (c.family_id = ? OR c.shared = 1) ORDER BY d.sort, d.id', [$id, fid()])->fetchAll();
    $byItem = [];
    foreach ($details as $d) {
        $byItem[(int) $d['item_id']][] = detail_shape($d);
    }
    $checks = trip_checks($id);
    $byCat = [];
    foreach ($items as $i) {
        $byCat[(int) $i['category_id']][] = item_shape($i, $byItem[(int) $i['id']] ?? [], $checks[(int) $i['id']] ?? []);
    }
    $trip['categories'] = array_map(function ($c) use ($byCat) {
        $s = category_shape($c);
        $s['items'] = $byCat[(int) $c['id']] ?? [];
        return $s;
    }, $cats);
    $trip['docs_locked'] = !vault_unlocked();
    $trip['documents'] = docs_for_trip(fid(), $id);
    $trip['todos'] = todos_for($id);
    $trip['plan'] = plan_for($id);
    $trip['stores'] = stores_for($id);
    $trip['offers'] = offers_for($id, fid());
    $trip['families'] = trip_families($id);
    $trip['budget'] = budget_for($id, fid());
    // Names only, for planning schedule entries: people of the other families and members without a packing list.
    $trip['other_people'] = array_values(array_filter(trip_people($id), fn($p) => $p['id'] < 0 || $p['family_id'] !== fid()));
    $trip['memory'] = memory_list();
    $trip['fp'] = trip_fingerprint($id);
    return $trip;
}

const MEAL_SLOTS = ['morning', 'noon', 'afternoon', 'evening'];
const ACT_SLOTS = ['day', 'morning', 'noon', 'afternoon', 'evening'];
const ACT_KINDS = ['trip', 'nap', 'groceries', 'shopping', 'other'];

/** Ingredients typed one per line, without bullets and duplicates. */
function ingredient_lines(mixed $text): array
{
    $lines = [];
    foreach (preg_split('/\R/u', (string) $text) as $l) {
        $l = trim(preg_replace('/^[-•*\s]+/u', '', $l));
        if ($l !== '') $lines[] = mb_substr($l, 0, 150);
    }
    return array_slice(array_values(array_unique($lines)), 0, 60);
}

/** Meal plan, shopping at the destination and activities of a trip. */
function plan_for(int $tripId): array
{
    $people = activity_people($tripId);
    $mealPeople = meal_people($tripId);
    return [
        'meals' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'day_no' => (int) $r['day_no'], 'slot' => $r['slot'], 'title' => $r['title'],
            'kids_title' => $r['kids_title'], 'notes' => $r['notes'], 'eat_out' => (bool) $r['eat_out'], 'time' => hm($r['meal_time']),
            'duration' => $r['duration'] !== null ? (int) $r['duration'] : null,
            'people' => $mealPeople[(int) $r['id']] ?? [],
        ], q('SELECT * FROM {meals} WHERE trip_id = ? ORDER BY day_no, FIELD(slot, \'morning\', \'noon\', \'afternoon\', \'evening\')', [$tripId])->fetchAll()),
        'shop' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'meal_id' => $r['meal_id'] !== null ? (int) $r['meal_id'] : null, 'kids' => (bool) $r['kids'], 'text' => $r['text'], 'bought' => (bool) $r['bought'],
            'dept' => $r['dept'] ?? shop_dept($r['text']), 'dept_set' => $r['dept'] !== null,
        ] + purchase_shape($r), q('SELECT * FROM {local_shop} WHERE trip_id = ? ORDER BY sort, id', [$tripId])->fetchAll()),
        'activities' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'day_no' => $r['day_no'] !== null ? (int) $r['day_no'] : null, 'slot' => $r['slot'], 'kind' => $r['kind'], 'title' => $r['title'],
            'notes' => $r['notes'], 'bad_weather' => (bool) $r['bad_weather'], 'done' => (bool) $r['done'],
            'start_time' => hm($r['start_time']), 'end_time' => hm($r['end_time']),
            'people' => $people[(int) $r['id']] ?? [],
        ], q('SELECT * FROM {activities} WHERE trip_id = ? ORDER BY (day_no IS NULL), day_no, (start_time IS NULL), start_time, FIELD(slot, \'day\', \'morning\', \'noon\', \'afternoon\', \'evening\'), sort, id', [$tripId])->fetchAll()),
        'kinds' => trip_kinds($tripId),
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

/** People chosen for a schedule entry, sorted by id; [] = everyone (also when all are ticked one by one). */
function people_in(array $in, int $tripId): array
{
    $ids = array_values(array_unique(array_map('intval', (array) $in['people'])));
    $all = array_column(trip_people($tripId), 'id');
    if (array_diff($ids, $all)) throw new ApiError('Eine der gewählten Personen ist nicht mehr dabei. Bitte die Seite neu laden.');
    sort($ids);
    return count($ids) === count($all) ? [] : $ids;
}

/** Planned entries with the same title, type and people (e.g. the daily nap of one child). */
function same_activities(int $tripId, string $title, string $kind, array $people): array
{
    $by = activity_people($tripId);
    return array_values(array_filter(q('SELECT id, day_no FROM {activities} WHERE trip_id = ? AND title = ? AND kind = ? AND day_no IS NOT NULL', [$tripId, $title, $kind])->fetchAll(),
        fn($r) => ($by[(int) $r['id']] ?? []) === $people));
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
        'shared' => (bool) $r['shared'], 'own' => (int) $r['family_id'] === fid(),
    ], q('SELECT * FROM {todos} WHERE trip_id = ? AND (family_id = ? OR shared = 1) ORDER BY phase, (days_before IS NULL), days_before DESC, sort, id', [$tripId, fid()])->fetchAll());
}

function memory_list(): array
{
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'key' => $r['name_key'], 'category' => $r['category'], 'times' => (int) $r['times'], 'last_trip' => $r['last_trip']],
        q('SELECT * FROM {forgot_memory} WHERE family_id = ? ORDER BY times DESC, updated_at DESC', [fid()])->fetchAll());
}

function name_key(string $s): string
{
    return mb_substr(mb_strtolower(trim(preg_replace('/\s+/', ' ', $s))), 0, 150);
}

function memory_add(string $name, ?string $category, ?string $tripName): void
{
    q('INSERT INTO {forgot_memory} (family_id, name, name_key, category, last_trip) VALUES (?,?,?,?,?)
       ON DUPLICATE KEY UPDATE times = times + 1, last_trip = VALUES(last_trip), category = COALESCE(VALUES(category), category)',
        [fid(), mb_substr($name, 0, 150), name_key($name), $category, $tripName]);
}

function trip_fingerprint(int $id): string
{
    $f = fid();
    $row = q("SELECT CONCAT_WS('|', t.updated_at, t.stay_days, t.persons_closed,
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(i.updated_at),''),':',COALESCE(SUM(i.packed),0),':',COALESCE(SUM(i.to_buy),0),':',COALESCE(SUM(CRC32(CONCAT(i.id,'-',COALESCE(i.family_id,0),'-',i.category_id,'-',i.sort,'-',COALESCE(i.store_id,0),i.offer,COALESCE(i.offer_price,''),COALESCE(i.offer_from,''),COALESCE(i.offer_until,''),'-',COALESCE(i.bought_on,''),'-',COALESCE(i.ordered_for,'')))),0)) FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = t.id AND (c.family_id = $f OR c.shared = 1)),
        (SELECT CONCAT(COUNT(*),':',COALESCE(SUM(c.sort),0),':',COALESCE(SUM(CRC32(CONCAT(c.name,c.icon,c.kind,c.shared,c.by_family,c.family_id))),0)) FROM {categories} c WHERE c.trip_id = t.id AND (c.family_id = $f OR c.shared = 1)),
        (SELECT CONCAT(COUNT(*),':',COALESCE(SUM(d.done),0),':',COALESCE(SUM(CRC32(d.text)),0)) FROM {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = t.id AND (c.family_id = $f OR c.shared = 1)),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),''),':',COALESCE(SUM(done),0),':',COALESCE(SUM(id*(1+shared)),0)) FROM {todos} WHERE trip_id = t.id AND (family_id = $f OR shared = 1)),
        COALESCE(t.departure_time, ''),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),''),':',COALESCE(SUM(CRC32(CONCAT(id,'-',day_no,slot,title,COALESCE(kids_title,''),COALESCE(meal_time,'')))),0)) FROM {meals} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),''),':',COALESCE(SUM(bought),0),':',COALESCE(SUM(CRC32(CONCAT_WS('-',id,COALESCE(dept,''),COALESCE(store_id,0),offer,COALESCE(offer_price,''),COALESCE(offer_from,''),COALESCE(offer_until,''),COALESCE(bought_on,''),COALESCE(ordered_for,'')))),0)) FROM {local_shop} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(SUM(CRC32(CONCAT(id,name))),0)) FROM {stores} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),''),':',COALESCE(SUM(done),0),':',COALESCE(SUM(CRC32(CONCAT_WS('-',id,COALESCE(day_no,0),kind,COALESCE(start_time,''),COALESCE(end_time,''),title))),0)) FROM {activities} WHERE trip_id = t.id),
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(id),0)) FROM {documents} WHERE family_id = $f AND (trip_id = t.id OR trip_id IS NULL)),
        (SELECT CONCAT(COUNT(*),':',COALESCE(SUM(CRC32(CONCAT(fa.id,fa.name))),0),':',COALESCE(MAX(IF(tf.family_id = $f, tf.updated_at, NULL)),'')) FROM {trip_families} tf JOIN {families} fa ON fa.id = tf.family_id WHERE tf.trip_id = t.id),
        t.family_id,
        " . (vault_unlocked() ? "'v1'" : "'v0'") . ",
        (SELECT CONCAT(COUNT(*),':',COALESCE(MAX(updated_at),'')) FROM {forgot_memory} WHERE family_id = $f)
    ) FROM {trips} t WHERE t.id = ?", [$id])->fetchColumn();
    return sha1($row . json_encode([trip_people($id), activity_people($id), trip_families($id), trip_checks($id), docs_for_trip($f, $id), budget_for($id, $f), offers_for($id, $f)]));
}

function item_full(int $id): array
{
    item_trip($id);
    $i = q('SELECT i.*, ' . FOR_ALL_SQL . ' AS for_all FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE i.id = ?', [$id])->fetch();
    if (!$i) {
        throw new ApiError('Diesen Eintrag gibt es nicht (mehr).', 404);
    }
    $details = array_map('detail_shape', q('SELECT * FROM {item_details} WHERE item_id = ? ORDER BY sort, id', [$id])->fetchAll());
    $checks = array_map('intval', array_column(q('SELECT family_id FROM {item_checks} WHERE item_id = ? ORDER BY family_id', [$id])->fetchAll(), 'family_id'));
    return item_shape($i, $details, $checks);
}

function next_sort(string $table, string $col, int $parent): int
{
    return (int) q("SELECT COALESCE(MAX(sort), -1) + 1 FROM {{$table}} WHERE {$col} = ?", [$parent])->fetchColumn();
}

/** Copies the packing list and to-dos the current family has in one trip to another. */
function copy_trip_contents(int $from, int $to, bool $resetPacked): void
{
    $f = fid();
    foreach (q('SELECT * FROM {todos} WHERE trip_id = ? AND (family_id = ? OR shared = 1) ORDER BY sort, id', [$from, $f])->fetchAll() as $td) {
        q('INSERT INTO {todos} (trip_id, family_id, phase, text, days_before, sort) VALUES (?,?,?,?,?,?)', [$to, $f, $td['phase'], $td['text'], $td['days_before'], $td['sort']]);
    }
    $cats = q('SELECT * FROM {categories} WHERE trip_id = ? AND (family_id = ? OR shared = 1) ORDER BY sort, id', [$from, $f])->fetchAll();
    foreach ($cats as $c) {
        q('INSERT INTO {categories} (trip_id, family_id, name, kind, icon, sort) VALUES (?,?,?,?,?,?)', [$to, $f, $c['name'], $c['kind'], $c['icon'], $c['sort']]);
        $newCat = (int) db()->lastInsertId();
        foreach (q('SELECT i.* FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE c.id = ? AND ' . own_section_sql($f) . ' ORDER BY i.sort, i.id', [$c['id']])->fetchAll() as $i) {
            q('INSERT INTO {items} (category_id, name, quantity, per_day, extra, notes, packed, sort) VALUES (?,?,?,?,?,?,?,?)',
                [$newCat, $i['name'], $i['quantity'], $i['per_day'], $i['extra'], $i['notes'], $resetPacked ? 0 : $i['packed'], $i['sort']]);
            $newItem = (int) db()->lastInsertId();
            foreach (q('SELECT * FROM {item_details} WHERE item_id = ? ORDER BY sort, id', [$i['id']])->fetchAll() as $d) {
                q('INSERT INTO {item_details} (item_id, text, done, sort) VALUES (?,?,?,?)', [$newItem, $d['text'], $resetPacked ? 0 : $d['done'], $d['sort']]);
            }
        }
    }
}

/** Deletes a family with all its trips (shared ones pass to the next family), documents (incl. files), templates and invitations. */
function delete_family(int $fid): void
{
    $files = array_column(q('SELECT stored_name FROM {documents} WHERE family_id = ?', [$fid])->fetchAll(), 'stored_name');
    db()->beginTransaction();
    foreach (q('SELECT id FROM {trips} WHERE family_id = ?', [$fid])->fetchAll() as $r) {
        drop_organized_trip((int) $r['id'], $fid);
    }
    foreach (q('SELECT t.id, t.family_id FROM {trip_families} tf JOIN {trips} t ON t.id = tf.trip_id WHERE tf.family_id = ?', [$fid])->fetchAll() as $r) {
        take_sections((int) $r['id'], $fid, null);
        pass_on_common((int) $r['id'], $fid, (int) $r['family_id']);
        q('DELETE FROM {trip_families} WHERE trip_id = ? AND family_id = ?', [$r['id'], $fid]);
        unmark_common_if_alone((int) $r['id']);
    }
    q('DELETE FROM {families} WHERE id = ?', [$fid]);
    db()->commit();
    array_map('delete_doc_file', $files);
    q('UPDATE {users} SET last_family_id = NULL WHERE last_family_id = ?', [$fid]);
    foreach (['vault_hash', 'vault_fails', 'vault_locked_until', 'tpl_defaults'] as $k) {
        q('DELETE FROM {meta} WHERE k = ?', [$k . ':' . $fid]);
    }
}

function vault_state(): array
{
    return ['set' => vault_is_set(), 'unlocked' => vault_unlocked(), 'until' => vault_until(), 'locked_for' => vault_lock_seconds()];
}

function require_vault(): void
{
    if (!vault_unlocked()) {
        throw new ApiError('Die Notfallmappe ist gesperrt. Bitte zuerst mit dem Passwort öffnen.', 423);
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
    if (!str_starts_with($action, 'vault.') && !in_array($action, ['family.switch', 'family.redeem', 'family.leave', 'family.delete', 'me.pin'], true)) {
        session_write_close(); // only these actions write to the session
    }

    switch ($action) {
        case 'bootstrap': {
            $fid = current_family_id();
            $fams = user_families((int) $me['id']);
            $cur = null;
            foreach ($fams as $f) if ($f['id'] === $fid) $cur = $f;
            out(['me' => ['id' => (int) $me['id'], 'username' => $me['username'], 'display_name' => $me['display_name'], 'is_admin' => (bool) $me['is_admin']],
                 'families' => $fams, 'family' => $cur,
                 'trips' => $fid ? trips_list() : [], 'themes' => THEMES, 'icons' => CAT_ICONS, 'doc_kinds' => DOC_KINDS, 'doc_open_kinds' => DOC_OPEN_KINDS, 'shop_depts' => SHOP_DEPTS, 'version' => APP_VERSION, 'vault' => vault_state()]);
        }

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
            if ($snap = reuse_source($in, fid())) {
                $wanted = array_map('intval', is_array($in['family_ids'] ?? null) ? $in['family_ids'] : []);
                $snap = limit_snapshot($snap, fid(), array_values(array_intersect(array_column(snapshot_families($snap), 'id'), $wanted)), !empty($in['with_plan']));
            }
            db()->beginTransaction();
            q('INSERT INTO {trips} (family_id, name, destination, start_date, end_date, notes, theme, home_address, house_address, departure_time, checkin_time, arrive_by, key_pickup, key_pickup_note, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [fid(), $name, str_in($in, 'destination', 150, false, 'Das Reiseziel'), $start, $end, str_in($in, 'notes', 5000, false, 'Die Notiz'), $theme,
                 str_in($in, 'home_address', 255, false, 'Die Startadresse'), str_in($in, 'house_address', 255, false, 'Die Adresse der Unterkunft'),
                 time_in($in, 'departure_time'), time_in($in, 'checkin_time'), time_in($in, 'arrive_by'),
                 str_in($in, 'key_pickup', 255, false, 'Der Ort der Schlüsselabholung'), str_in($in, 'key_pickup_note', 255, false, 'Der Hinweis zur Schlüsselabholung'), $me['id']]);
            $id = (int) db()->lastInsertId();
            if ($snap) {
                fill_trip($snap, $id, fid());
            } elseif (!empty($in['copy_from'])) { // app versions before 1.16.0
                trip_row(id_in($in, 'copy_from'));
                copy_trip_contents(id_in($in, 'copy_from'), $id, true);
            }
            db()->commit();
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        // ----- reusing a trip: copy to new dates, templates of whole trips (see inc/copy.php)
        case 'trip.source': {
            // What the form for a new trip needs to know about the original.
            $snap = reuse_source($in, fid()) ?? throw new ApiError('Bitte wähle einen Urlaub oder eine Vorlage.');
            $f = $snap['fields'];
            foreach (['checkin_time', 'departure_time', 'arrive_by'] as $k) $f[$k] = $f[$k] ? substr($f[$k], 0, 5) : null;
            $p = $snap['plan'];
            out(['fields' => $f, 'days' => $snap['days'], 'families' => snapshot_families($snap),
                 'has_plan' => $p && ($p['meals'] || $p['activities'] || $p['shop'])]);
        }

        case 'trip_template.list':
            out(['trip_templates' => trip_templates(fid())]);

        case 'trip_template.save': {
            $tripId = id_in($in, 'trip_id');
            $name = str_in($in, 'name', 150, true, 'Der Name');
            $snap = trip_snapshot($tripId, fid());
            $snap = limit_snapshot($snap, fid(), empty($in['with_families']) ? [] : array_column($snap['families'], 'id'), !empty($in['with_plan']));
            $exists = q('SELECT id FROM {trip_templates} WHERE family_id = ? AND name = ?', [fid(), $name])->fetchColumn();
            if ($exists && empty($in['overwrite'])) out(['exists' => true, 'name' => $name]);
            q('INSERT INTO {trip_templates} (family_id, name, data_json) VALUES (?,?,?) ON DUPLICATE KEY UPDATE data_json = VALUES(data_json)',
                [fid(), $name, json_encode($snap, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
            out(['ok' => true, 'name' => $name]);
        }

        case 'trip_template.delete':
            q('DELETE FROM {trip_templates} WHERE id = ? AND family_id = ?', [id_in($in), fid()]);
            out(['trip_templates' => trip_templates(fid())]);

        case 'trip.update': {
            $id = id_in($in);
            $cur = trip_row($id);
            $own = ['home_address' => str_in($in, 'home_address', 255, false, 'Die Startadresse'), 'departure_time' => time_in($in, 'departure_time'), 'arrive_by' => time_in($in, 'arrive_by')];
            if (!$cur['organizer']) {
                // Families taking part only change their own journey.
                set_family_trip_fields($id, fid(), $own + own_dates_in($in, $cur['start_date'], $cur['end_date']));
                out(['trip' => trip_full($id), 'trips' => trips_list()]);
            }
            $name = str_in($in, 'name', 150, true, 'Der Name');
            $theme = in_array($in['theme'] ?? '', THEMES, true) ? $in['theme'] : 'sea';
            $start = date_in($in, 'start_date');
            $end = date_in($in, 'end_date');
            if ($start && $end && $end < $start) {
                throw new ApiError('Das Rückreisedatum liegt vor der Abreise.');
            }
            $ownDates = own_dates_in($in, $start, $end);
            $house = str_in($in, 'house_address', 255, false, 'Die Adresse der Unterkunft');
            q('UPDATE {trips} SET name=?, destination=?, start_date=?, end_date=?, notes=?, theme=?, home_address=?, house_address=?, departure_time=?, checkin_time=?, arrive_by=?, key_pickup=?, key_pickup_note=? WHERE id=?',
                [$name, str_in($in, 'destination', 150, false, 'Das Reiseziel'), $start, $end, str_in($in, 'notes', 5000, false, 'Die Notiz'), $theme,
                 $own['home_address'], $house, $own['departure_time'], time_in($in, 'checkin_time'), $own['arrive_by'],
                 str_in($in, 'key_pickup', 255, false, 'Der Ort der Schlüsselabholung'), str_in($in, 'key_pickup_note', 255, false, 'Der Hinweis zur Schlüsselabholung'), $id]);
            set_family_trip_fields($id, fid(), $ownDates);
            if ($house !== $cur['house_address']) {
                // The routes of the other families lead to the old address: they recalculate them.
                q('UPDATE {trip_families} SET route_distance_m = NULL, route_duration_s = NULL, route_from = NULL, route_to = NULL, route_error = NULL, route_key = NULL WHERE trip_id = ?', [$id]);
            }
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        case 'trip.delete': {
            $id = id_in($in);
            require_organizer($id);
            db()->beginTransaction();
            $files = drop_organized_trip($id, fid());
            db()->commit();
            array_map('delete_doc_file', $files);
            out(['trips' => trips_list()]);
        }

        // ----- trips shared by several families
        case 'share.invites':
            require_organizer(id_in($in, 'trip_id'));
            out(['invites' => trip_invites(id_in($in, 'trip_id'))]);

        case 'share.invite': {
            $id = id_in($in, 'trip_id');
            require_organizer($id);
            $code = invite_code();
            q('INSERT INTO {trip_invites} (code, trip_id, created_by, max_uses, expires_at) VALUES (?,?,?,10, NOW() + INTERVAL 30 DAY)', [$code, $id, $me['id']]);
            out(['code' => $code, 'invites' => trip_invites($id)]);
        }

        case 'share.invite_delete': {
            $id = id_in($in, 'trip_id');
            require_organizer($id);
            q('DELETE FROM {trip_invites} WHERE code = ? AND trip_id = ?', [normalize_code((string) ($in['code'] ?? '')), $id]);
            out(['invites' => trip_invites($id)]);
        }

        case 'share.check':
        case 'share.join': {
            $fid = fid();
            $inv = find_trip_invite((string) ($in['code'] ?? ''));
            if (!$inv) throw new ApiError('Diese Einladung ist ungültig, abgelaufen oder schon verbraucht.', 404);
            $id = (int) $inv['trip_id'];
            $joined = family_trip($id, $fid) !== null;
            if ($action === 'share.check') {
                out(['trip' => ['id' => $id, 'name' => $inv['name'], 'destination' => $inv['destination'], 'start_date' => $inv['start_date'], 'end_date' => $inv['end_date']],
                     'families' => trip_families($id), 'joined' => $joined]);
            }
            if ($joined) throw new ApiError('Eure Familie ist bei diesem Urlaub schon dabei.');
            $home = str_in($in, 'home_address', 255, false, 'Die Startadresse');
            $ownDates = own_dates_in($in, $inv['start_date'], $inv['end_date']);
            $copy = !empty($in['copy_from']) ? id_in($in, 'copy_from') : null;
            if ($copy) trip_row($copy);
            db()->beginTransaction();
            if (!q('UPDATE {trip_invites} SET uses = uses + 1 WHERE code = ? AND uses < max_uses AND expires_at > NOW()', [$inv['code']])->rowCount()) {
                throw new ApiError('Diese Einladung ist nicht mehr gültig.');
            }
            q('INSERT INTO {trip_families} (trip_id, family_id, home_address) VALUES (?,?,?)', [$id, $fid, $home]);
            set_family_trip_fields($id, $fid, $ownDates);
            if ($copy) copy_trip_contents($copy, $id, true);
            db()->commit();
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        case 'share.remove': {
            $id = id_in($in, 'trip_id');
            require_organizer($id);
            $other = id_in($in, 'family_id');
            $t = family_trip($id, $other);
            if (!$t || $t['organizer']) throw new ApiError('Diese Familie ist nicht (mehr) dabei.', 404);
            db()->beginTransaction();
            detach_family_trip($id, $other);
            q('DELETE FROM {trip_invites} WHERE trip_id = ?', [$id]); // the removed family may still know a code
            db()->commit();
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        case 'share.leave': {
            $id = id_in($in, 'trip_id');
            if (trip_row($id)['organizer']) throw new ApiError('Eure Familie hat diesen Urlaub angelegt. Zum Aussteigen löscht ihr ihn in „Urlaub bearbeiten“ – die anderen behalten ihn.');
            db()->beginTransaction();
            $new = detach_family_trip($id, fid());
            db()->commit();
            out(['trip_id' => $new, 'trips' => trips_list()]);
        }

        case 'trip.departure': {
            // Takes over the suggested departure time (calculated backwards from the desired arrival).
            $id = id_in($in);
            trip_row($id);
            set_family_trip_fields($id, fid(), ['departure_time' => time_in($in, 'departure_time')]);
            out(['trip' => trip_row($id)]);
        }

        case 'trip.days': {
            $id = id_in($in);
            require_organizer($id);
            $d = $in['stay_days'] ?? null;
            $d = ($d === null || $d === '') ? null : max(1, min(365, (int) $d));
            q('UPDATE {trips} SET stay_days = ? WHERE id = ?', [$d, $id]);
            out(['stay_days' => $d]);
        }

        case 'route.calc': {
            $id = id_in($in);
            trip_row($id);
            session_write_close();
            $err = update_trip_route($id, fid(), !empty($in['force']));
            $t = trip_row($id);
            out(['route' => array_intersect_key($t, array_flip(['route_distance_m', 'route_duration_s', 'route_from', 'route_to', 'route_error'])), 'error_text' => $err]);
        }

        case 'docs.list':
            $docTrip = isset($in['trip_id']) && $in['trip_id'] ? id_in($in, 'trip_id') : null;
            if ($docTrip) trip_row($docTrip);
            out(['documents' => docs_for_trip(fid(), $docTrip),
                 'trips' => array_map(fn($t) => ['id' => $t['id'], 'name' => $t['name']], trips_list())]);

        case 'doc.delete': {
            $id = id_in($in);
            $d = q('SELECT stored_name, kind FROM {documents} WHERE id = ? AND family_id = ?', [$id, fid()])->fetch();
            if ($d && doc_protected($d)) require_vault();
            if ($d) {
                delete_doc_file($d['stored_name']);
                q('DELETE FROM {documents} WHERE id = ?', [$id]);
            }
            out(['ok' => true]);
        }

        case 'trip.sync':
            trip_row(id_in($in));
            out(['fp' => trip_fingerprint(id_in($in))]);

        case 'trip.persons_closed': {
            $id = id_in($in);
            trip_row($id);
            set_family_trip_fields($id, fid(), ['persons_closed' => !empty($in['closed']) ? 1 : 0]);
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
            ensure_default_templates(fid());
            out(['templates' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'kind' => $r['kind'], 'icon' => $r['icon'], 'count' => count(json_decode($r['items_json'], true) ?: [])],
                q('SELECT * FROM {templates} WHERE family_id = ? ORDER BY kind, name', [fid()])->fetchAll())]);

        case 'template.save': {
            $catId = id_in($in, 'category_id');
            cat_trip($catId);
            $c = q('SELECT * FROM {categories} WHERE id = ?', [$catId])->fetch();
            $name = str_in($in, 'name', 100, false, 'Der Name') ?? $c['name'];
            $items = [];
            foreach (q('SELECT i.* FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE c.id = ? AND ' . own_section_sql(fid()) . ' ORDER BY i.sort, i.id', [$catId])->fetchAll() as $i) {
                $items[] = [
                    'name' => $i['name'], 'quantity' => $i['quantity'], 'per_day' => (int) $i['per_day'], 'extra' => (int) $i['extra'], 'notes' => $i['notes'],
                    'details' => array_column(q('SELECT text FROM {item_details} WHERE item_id = ? ORDER BY sort, id', [$i['id']])->fetchAll(), 'text'),
                ];
            }
            $existing = q('SELECT id FROM {templates} WHERE name = ? AND family_id = ?', [$name, fid()])->fetchColumn();
            if ($existing && empty($in['overwrite'])) {
                out(['exists' => true, 'name' => $name]);
            }
            if ($existing) {
                q('UPDATE {templates} SET kind=?, icon=?, items_json=? WHERE id=?', [$c['kind'], $c['icon'], json_encode($items, JSON_UNESCAPED_UNICODE), $existing]);
            } else {
                q('INSERT INTO {templates} (family_id, name, kind, icon, items_json) VALUES (?,?,?,?,?)', [fid(), $name, $c['kind'], $c['icon'], json_encode($items, JSON_UNESCAPED_UNICODE)]);
            }
            out(['ok' => true, 'name' => $name, 'count' => count($items)]);
        }

        case 'template.defaults':
            out(['added' => install_default_templates(fid())]);

        case 'template.delete':
            q('DELETE FROM {templates} WHERE id = ? AND family_id = ?', [id_in($in), fid()]);
            out(['ok' => true]);

        case 'template.apply': {
            // Creates a new category from a template, or adds missing items to an existing category.
            $tpl = q('SELECT * FROM {templates} WHERE id = ? AND family_id = ?', [id_in($in, 'template_id'), fid()])->fetch();
            if (!$tpl) throw new ApiError('Diese Vorlage gibt es nicht (mehr).', 404);
            $items = json_decode($tpl['items_json'], true) ?: [];
            db()->beginTransaction();
            if (!empty($in['category_id'])) {
                $catId = id_in($in, 'category_id');
                cat_trip($catId);
            } else {
                $tripId = id_in($in, 'trip_id');
                trip_row($tripId);
                $name = str_in($in, 'name', 100, false, 'Der Name') ?? $tpl['name'];
                q('INSERT INTO {categories} (trip_id, family_id, name, kind, icon, shared, by_family, sort) VALUES (?,?,?,?,?,?,?,?)', [$tripId, fid(), $name, $tpl['kind'], $tpl['icon'], common_flag($in, $tripId, $tpl['kind']), empty($in['by_family']) ? 0 : 1, next_sort('categories', 'trip_id', $tripId)]);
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
            q('DELETE FROM {forgot_memory} WHERE id = ? AND family_id = ?', [id_in($in), fid()]);
            out(['memory' => memory_list()]);

        // ----- to-dos (before departure / return check)
        case 'todo.create': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $phase = ($in['phase'] ?? '') === 'return' ? 'return' : 'before';
            $db = isset($in['days_before']) && $in['days_before'] !== '' && $in['days_before'] !== null ? max(0, min(365, (int) $in['days_before'])) : null;
            q('INSERT INTO {todos} (trip_id, family_id, shared, phase, text, days_before, sort) VALUES (?,?,?,?,?,?,?)',
                [$tripId, fid(), common_flag($in, $tripId, 'thing'), $phase, str_in($in, 'text', 200, true, 'Die Aufgabe'), $phase === 'before' ? $db : null, next_sort('todos', 'trip_id', $tripId)]);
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
            $have = array_map('name_key', array_column(q('SELECT text FROM {todos} WHERE trip_id = ? AND (family_id = ? OR shared = 1) AND phase = ?', [$tripId, fid(), $phase])->fetchAll(), 'text'));
            foreach ($defaults as $n => [$text, $days]) {
                if (in_array(name_key($text), $have, true)) continue;
                q('INSERT INTO {todos} (trip_id, family_id, phase, text, days_before, sort) VALUES (?,?,?,?,?,?)', [$tripId, fid(), $phase, $text, $days, next_sort('todos', 'trip_id', $tripId)]);
            }
            out(['todos' => todos_for($tripId)]);
        }

        case 'todo.update': {
            $id = id_in($in);
            todo_trip($id);
            $td = q('SELECT * FROM {todos} WHERE id = ?', [$id])->fetch();
            if (!$td) throw new ApiError('Diese Aufgabe gibt es nicht (mehr).', 404);
            if (array_key_exists('text', $in)) q('UPDATE {todos} SET text = ? WHERE id = ?', [str_in($in, 'text', 200, true, 'Die Aufgabe'), $id]);
            if (array_key_exists('shared', $in)) {
                if ((int) $td['family_id'] !== fid()) throw new ApiError('Das kann nur die Familie ändern, die die Aufgabe angelegt hat.', 403);
                q('UPDATE {todos} SET shared = ? WHERE id = ?', [common_flag($in, (int) $td['trip_id'], 'thing'), $id]);
            }
            if (array_key_exists('done', $in)) q('UPDATE {todos} SET done = ? WHERE id = ?', [!empty($in['done']) ? 1 : 0, $id]);
            if (array_key_exists('days_before', $in)) q('UPDATE {todos} SET days_before = ? WHERE id = ?', [$in['days_before'] === null || $in['days_before'] === '' ? null : max(0, min(365, (int) $in['days_before'])), $id]);
            out(['todos' => todos_for((int) $td['trip_id'])]);
        }

        case 'todo.delete': {
            $id = id_in($in);
            $tripId = todo_trip($id);
            if (!q('SELECT 1 FROM {todos} WHERE id = ? AND family_id = ?', [$id, fid()])->fetchColumn()) throw new ApiError('Diese gemeinsame Aufgabe kann nur die Familie löschen, die sie angelegt hat.', 403);
            q('DELETE FROM {todos} WHERE id = ?', [$id]);
            out(['todos' => $tripId ? todos_for($tripId) : []]);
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
            $meal = q('SELECT * FROM {meals} WHERE trip_id = ? AND day_no = ? AND slot = ?', [$tripId, $day, $slot])->fetch();
            // kids_title null = no separate children's menu; not sent at all (page still open from before the update) = keep it.
            $keepKids = !array_key_exists('kids_title', $in);
            $lists = [0 => ingredient_lines($in['ingredients'] ?? '')];
            if ($keepKids) {
                $kids = $meal ? $meal['kids_title'] : null;
            } else {
                $lists[1] = $in['kids_title'] === null ? [] : ingredient_lines($in['kids_ingredients'] ?? '');
                $kids = $in['kids_title'] === null ? null : (str_in($in, 'kids_title', 150, false, 'Das Kindermenü') ?? '');
                if ($kids === '' && !$lists[1]) $kids = null;
            }
            if ($title === '' && !$lists[0] && !$eatOut && ($notes ?? '') === '' && $mealTime === null && $kids === null) {
                if ($meal) {
                    keep_bought((int) $meal['id']);
                    q('DELETE FROM {meals} WHERE id = ?', [$meal['id']]);
                }
                out(['plan' => plan_for($tripId)]);
            }
            if ($meal) {
                q('UPDATE {meals} SET title = ?, kids_title = ?, notes = ?, eat_out = ?, meal_time = ? WHERE id = ?', [$title, $kids, $notes, $eatOut, $mealTime, $meal['id']]);
                $mealId = (int) $meal['id'];
            } else {
                q('INSERT INTO {meals} (trip_id, day_no, slot, meal_time, title, kids_title, notes, eat_out) VALUES (?,?,?,?,?,?,?,?)', [$tripId, $day, $slot, $mealTime, $title, $kids, $notes, $eatOut]);
                $mealId = (int) db()->lastInsertId();
            }
            // Participants (categories/users of kind person); no entry = everyone. Not sent (old page) = keep.
            if (array_key_exists('people', $in)) set_meal_people($mealId, people_in($in, $tripId));
            // Sync ingredients into the shopping list; keep "bought" for lines that stay. Removed lines already bought stay in the archive.
            $sort = (int) q('SELECT COALESCE(MAX(sort), -1) + 1 FROM {local_shop} WHERE trip_id = ?', [$tripId])->fetchColumn();
            foreach ($lists as $forKids => $lines) {
                $keep = [];
                foreach (q('SELECT id, text, bought FROM {local_shop} WHERE meal_id = ? AND kids = ?', [$mealId, $forKids])->fetchAll() as $o) {
                    if (in_array($o['text'], $lines, true)) $keep[] = $o['text'];
                    elseif ($o['bought']) q('UPDATE {local_shop} SET meal_id = NULL WHERE id = ?', [$o['id']]);
                    else q('DELETE FROM {local_shop} WHERE id = ?', [$o['id']]);
                }
                foreach (array_diff($lines, $keep) as $l) {
                    q('INSERT INTO {local_shop} (trip_id, meal_id, kids, text, sort) VALUES (?,?,?,?,?)', [$tripId, $mealId, $forKids, $l, $sort++]);
                }
            }
            out(['plan' => plan_for($tripId)]);
        }

        // Moves a meal (with its ingredients) to another day or time of day; a meal already planned there takes its place.
        case 'meal.move': {
            $id = id_in($in);
            $tripId = plan_trip_of('meals', $id);
            $day = day_in($in, false);
            $slot = in_array($in['slot'] ?? '', MEAL_SLOTS, true) ? $in['slot'] : throw new ApiError('Unbekannte Mahlzeit.');
            db()->beginTransaction();
            $m = q('SELECT * FROM {meals} WHERE id = ? FOR UPDATE', [$id])->fetch();
            $other = q('SELECT * FROM {meals} WHERE trip_id = ? AND day_no = ? AND slot = ? AND id <> ? FOR UPDATE', [$tripId, $day, $slot, $id])->fetch();
            // Clock times belong to the time of day: they are exchanged, or dropped when nothing was planned there.
            $sameSlot = $m['slot'] === $slot;
            $time = $sameSlot ? $m['meal_time'] : ($other['meal_time'] ?? null);
            if (array_key_exists('time', $in)) $time = time_in($in, 'time');
            if ($other) q('UPDATE {meals} SET day_no = 0 WHERE id = ?', [$other['id']]); // frees the unique slot for a moment
            q('UPDATE {meals} SET day_no = ?, slot = ?, meal_time = ? WHERE id = ?', [$day, $slot, $time, $id]);
            if ($other) {
                q('UPDATE {meals} SET day_no = ?, slot = ?, meal_time = ? WHERE id = ?', [$m['day_no'], $m['slot'], $sameSlot ? $other['meal_time'] : $m['meal_time'], $other['id']]);
            }
            db()->commit();
            out(['plan' => plan_for($tripId)]);
        }

        // Sets only the clock time of a meal (schedule); a meal without a dish yet is created for it and removed again without time.
        case 'meal.time': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $day = day_in($in, false);
            $slot = in_array($in['slot'] ?? '', MEAL_SLOTS, true) ? $in['slot'] : throw new ApiError('Unbekannte Mahlzeit.');
            $time = time_in($in, 'time');
            $hasDur = array_key_exists('duration', $in);
            $dur = $hasDur && $in['duration'] !== null ? max(15, min(600, (int) $in['duration'])) : null; // own meal length, 15 min … 10 h; null = back to default
            if ($time !== null) {
                if ($hasDur) {
                    q('INSERT INTO {meals} (trip_id, day_no, slot, meal_time, duration) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE meal_time = VALUES(meal_time), duration = VALUES(duration)', [$tripId, $day, $slot, $time, $dur]);
                } else {
                    q('INSERT INTO {meals} (trip_id, day_no, slot, meal_time) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE meal_time = VALUES(meal_time)', [$tripId, $day, $slot, $time]);
                }
            } else {
                q('UPDATE {meals} SET meal_time = NULL WHERE trip_id = ? AND day_no = ? AND slot = ?', [$tripId, $day, $slot]);
                q("DELETE FROM {meals} WHERE trip_id = ? AND day_no = ? AND slot = ? AND title = '' AND kids_title IS NULL AND COALESCE(notes, '') = '' AND eat_out = 0
                    AND NOT EXISTS (SELECT 1 FROM {local_shop} s WHERE s.meal_id = {meals}.id)", [$tripId, $day, $slot]);
            }
            out(['plan' => plan_for($tripId)]);
        }

        case 'meal.delete': {
            $tripId = plan_trip_of('meals', id_in($in));
            keep_bought(id_in($in));
            q('DELETE FROM {meals} WHERE id = ?', [id_in($in)]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'lshop.add': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $row = ['trip_id' => $tripId, 'text' => str_in($in, 'text', 150, true, 'Der Eintrag'), 'sort' => next_sort('local_shop', 'trip_id', $tripId)] + purchase_in($in, $tripId);
            q('INSERT INTO {local_shop} (' . implode(', ', array_keys($row)) . ') VALUES (?' . str_repeat(',?', count($row) - 1) . ')', array_values($row));
            out(['plan' => plan_for($tripId), 'stores' => stores_for($tripId)]);
        }

        case 'lshop.update': {
            $tripId = plan_trip_of('local_shop', id_in($in));
            if (array_key_exists('bought', $in)) $in['status'] = !empty($in['bought']) ? 'bought' : 'open'; // page still open from before the update
            $arch = archive_in($in);
            if ($arch && $in['status'] === 'bought' && ($in['status_date'] ?? null) === '') $arch[1]['bought_on'] = null; // undo for an entry without a date
            if ($arch) q('UPDATE {local_shop} SET bought = ?, bought_on = ?, ordered_for = ? WHERE id = ?', [$arch[0] ? 0 : 1, ...array_values($arch[1]), id_in($in)]);
            if (array_key_exists('dept', $in)) q('UPDATE {local_shop} SET dept = ? WHERE id = ?', [isset(SHOP_DEPTS[(string) $in['dept']]) ? $in['dept'] : null, id_in($in)]);
            if ($cols = purchase_in($in, $tripId)) q('UPDATE {local_shop} SET ' . implode(' = ?, ', array_keys($cols)) . ' = ? WHERE id = ?', [...array_values($cols), id_in($in)]);
            out(['plan' => plan_for($tripId), 'stores' => stores_for($tripId)]);
        }

        case 'lshop.delete': {
            $tripId = plan_trip_of('local_shop', id_in($in));
            q('DELETE FROM {local_shop} WHERE id = ? AND meal_id IS NULL', [id_in($in)]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'lshop.reset': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            q('UPDATE {local_shop} SET bought = 0, bought_on = NULL, ordered_for = NULL WHERE trip_id = ?', [$tripId]);
            out(['plan' => plan_for($tripId)]);
        }

        // ----- offers noted by the family, to be taken over into one of the shopping lists
        case 'offer.save': { // without id = new offer
            $id = !empty($in['id']) ? id_in($in) : null;
            $tripId = $id ? offer_trip($id) : id_in($in, 'trip_id');
            trip_row($tripId);
            $row = ['text' => str_in($in, 'text', 150, true, 'Das Angebot')] + purchase_in(['offer' => (array) ($in['offer'] ?? [])] + $in, $tripId);
            unset($row['offer']); // every row is one
            if ($id) q('UPDATE {offers} SET ' . implode(' = ?, ', array_keys($row)) . ' = ? WHERE id = ?', [...array_values($row), $id]);
            else {
                $row += ['trip_id' => $tripId, 'family_id' => fid()];
                q('INSERT INTO {offers} (' . implode(', ', array_keys($row)) . ') VALUES (?' . str_repeat(',?', count($row) - 1) . ')', array_values($row));
            }
            out(['offers' => offers_for($tripId, fid()), 'stores' => stores_for($tripId)]);
        }

        case 'offer.delete': {
            $tripId = offer_trip(id_in($in));
            q('DELETE FROM {offers} WHERE id = ?', [id_in($in)]);
            out(['offers' => offers_for($tripId, fid())]);
        }

        case 'offer.take': { // moves it to the list before the trip (category_id) or, without category, to the one at the destination
            $id = id_in($in);
            $tripId = offer_trip($id);
            $catId = !empty($in['category_id']) ? id_in($in, 'category_id') : null;
            if ($catId && cat_trip($catId) !== $tripId) throw new ApiError('Die Kategorie gehört zu einem anderen Urlaub.');
            db()->beginTransaction();
            $o = q('SELECT * FROM {offers} WHERE id = ? FOR UPDATE', [$id])->fetch();
            if (!$o) throw new ApiError('Dieses Angebot gibt es nicht (mehr).', 404); // taken over on another device just now
            $row = ['store_id' => $o['store_id'], 'offer' => 1, 'offer_price' => $o['offer_price'], 'offer_from' => $o['offer_from'], 'offer_until' => $o['offer_until']];
            $row += $catId
                ? ['category_id' => $catId, 'name' => $o['text'], 'to_buy' => 1, 'per_day' => is_daily_clothing($o['text']) ? 1 : 0, 'sort' => next_sort('items', 'category_id', $catId)]
                : ['trip_id' => $tripId, 'text' => $o['text'], 'sort' => next_sort('local_shop', 'trip_id', $tripId)];
            q('INSERT INTO ' . ($catId ? '{items}' : '{local_shop}') . ' (' . implode(', ', array_keys($row)) . ') VALUES (?' . str_repeat(',?', count($row) - 1) . ')', array_values($row));
            $new = (int) db()->lastInsertId();
            q('DELETE FROM {offers} WHERE id = ?', [$id]);
            db()->commit();
            out(['id' => $new, 'trip' => trip_full($tripId)]);
        }

        case 'store.save': { // without id = new store
            $id = !empty($in['id']) ? id_in($in) : null;
            $tripId = $id ? plan_trip_of('stores', $id) : id_in($in, 'trip_id');
            trip_row($tripId);
            $name = str_in($in, 'name', 60, true, 'Der Laden');
            $same = store_id_for($tripId, $name);
            if ($same && $same !== $id) throw new ApiError("„{$name}“ steht schon in der Liste der Läden.");
            if ($id) q('UPDATE {stores} SET name = ? WHERE id = ?', [$name, $id]);
            else add_store($tripId, $name);
            out(['stores' => stores_for($tripId)]);
        }

        case 'store.delete': { // its entries stay, without a store
            $tripId = plan_trip_of('stores', id_in($in));
            q('DELETE FROM {stores} WHERE id = ?', [id_in($in)]);
            out(['trip' => trip_full($tripId)]);
        }

        // ----- budget: expenses, common kitty and settling up (see inc/budget.php)
        case 'budget.save': { // expense or deposit of the own family; without id = new entry
            $old = !empty($in['id']) ? budget_entry(id_in($in), fid()) : null;
            if ($old && $old['kind'] === 'settlement') throw new ApiError('Eine Ausgleichszahlung lässt sich nur löschen.');
            $tripId = $old ? (int) $old['trip_id'] : id_in($in, 'trip_id');
            trip_row($tripId);
            $kind = $old['kind'] ?? (($in['kind'] ?? '') === 'deposit' ? 'deposit' : 'expense');
            $on = date_in($in, 'spent_on') ?? throw new ApiError('Bitte ein Datum angeben.');
            $row = [str_in($in, 'person', 100, false, 'Der Name'), $on, str_in($in, 'text', 150, $kind === 'expense', $kind === 'expense' ? '„Was?“' : 'Die Notiz'), budget_amount_in($in, 'amount')];
            // Only sent for the kitty; without it, a rounding stays as long as the amount does.
            $row[] = $kind !== 'expense' ? null : (array_key_exists('refunded', $in) ? budget_refund_in($in, 'refunded', $row[3])
                : ($old && budget_cents($old['amount']) === budget_cents($row[3]) ? $old['refunded'] : null));
            if ($old) {
                q('UPDATE {budget_entries} SET person = ?, spent_on = ?, text = ?, amount = ?, refunded = ? WHERE id = ?', [...$row, $old['id']]);
            } else {
                $name = array_column(trip_families($tripId), 'name', 'id')[fid()];
                q('INSERT INTO {budget_entries} (trip_id, kind, family_id, family_name, person, spent_on, text, amount, refunded) VALUES (?,?,?,?,?,?,?,?,?)', [$tripId, $kind, fid(), $name, ...$row]);
            }
            out(['budget' => budget_for($tripId, fid())]);
        }

        case 'budget.delete': {
            $row = budget_entry(id_in($in), fid());
            q('DELETE FROM {budget_entries} WHERE id = ?', [$row['id']]);
            out(['budget' => budget_for((int) $row['trip_id'], fid())]);
        }

        case 'budget.settle': { // one of the proposed payments between two families was made
            $tripId = id_in($in, 'trip_id');
            $organizer = trip_row($tripId)['organizer'];
            $from = id_in($in, 'from');
            $to = id_in($in, 'to');
            $on = date_in($in, 'spent_on') ?? throw new ApiError('Bitte ein Datum angeben.');
            db()->beginTransaction();
            q('SELECT id FROM {trips} WHERE id = ? FOR UPDATE', [$tripId]); // both families may confirm it at the same time
            $b = budget_for($tripId, fid());
            $fams = array_column($b['families'], null, 'id');
            $open = array_values(array_filter($b['transfers'], fn($x) => $x['from'] === $from && $x['to'] === $to))[0] ?? null;
            if (!$open || budget_cents((string) $open['amount']) !== budget_cents((string) ($in['amount'] ?? ''))) {
                throw new ApiError('Der Stand hat sich inzwischen geändert. Bitte prüfe die Abrechnung noch einmal.', 409);
            }
            if ($from !== fid() && $to !== fid() && !($organizer && $fams[$from]['gone'] && $fams[$to]['gone'])) {
                throw new ApiError('Das kann nur eine der beiden Familien bestätigen.', 403);
            }
            // Paid a rounded amount: the debt is cleared nevertheless, unless the rest is to stay open.
            $amount = number_format($open['amount'], 2, '.', '');
            $paid = budget_refund_in($in, 'paid', $amount);
            if ($paid !== null && budget_cents($paid) === 0) throw new ApiError('Der Betrag muss größer als 0 sein.');
            if ($paid !== null && !empty($in['keep_rest'])) [$amount, $paid] = [$paid, null];
            q("INSERT INTO {budget_entries} (trip_id, kind, family_id, family_name, to_family_id, to_family_name, spent_on, amount, refunded) VALUES (?,'settlement',?,?,?,?,?,?,?)",
                [$tripId, $from, $fams[$from]['name'], $to, $fams[$to]['name'], $on, $amount, $paid]);
            db()->commit();
            out(['budget' => budget_for($tripId, fid())]);
        }

        case 'budget.mode': {
            $tripId = id_in($in, 'trip_id');
            require_organizer($tripId);
            if (!in_array($in['mode'] ?? '', BUDGET_MODES, true)) throw new ApiError('Diese Art der Abrechnung gibt es nicht.');
            q('UPDATE {trips} SET budget_mode = ? WHERE id = ?', [$in['mode'], $tripId]);
            out(['budget' => budget_for($tripId, fid())]);
        }

        case 'budget.shares': {
            $tripId = id_in($in, 'trip_id');
            require_organizer($tripId);
            $shares = [];
            foreach (array_column(budget_for($tripId, fid())['families'], 'id') as $f) {
                $v = str_replace(',', '.', trim((string) ($in['shares'][$f] ?? '')));
                if (!preg_match('/^\d{1,4}(\.\d{1,2})?$/', $v)) throw new ApiError('Bitte für jede Familie einen Anteil eingeben, z. B. 2 oder 1,5.');
                $shares[$f] = (float) $v;
            }
            if (array_sum($shares) <= 0) throw new ApiError('Mindestens ein Anteil muss größer als 0 sein.');
            q('UPDATE {trips} SET budget_shares = ? WHERE id = ?', [json_encode($shares, JSON_FORCE_OBJECT), $tripId]);
            out(['budget' => budget_for($tripId, fid())]);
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
            $old = $id ? q('SELECT * FROM {activities} WHERE id = ?', [$id])->fetch() : null;
            // Not sent by pages still open from before the update = keep it.
            $kind = in_array($in['kind'] ?? '', valid_kinds($tripId, ACT_KINDS), true) ? $in['kind'] : ($old['kind'] ?? 'trip');
            $oldPeople = $id ? (activity_people($tripId)[$id] ?? []) : [];
            $people = array_key_exists('people', $in) ? people_in($in, $tripId) : $oldPeople;
            $vals = [day_in($in, true), $slot, $kind, $start, $end, str_in($in, 'title', 150, true, 'Der Titel'), str_in($in, 'notes', 2000, false, 'Die Notiz'), !empty($in['bad_weather']) ? 1 : 0];
            if ($id) {
                $twins = !empty($in['same']) ? same_activities($tripId, $old['title'], $old['kind'], $oldPeople) : [];
                q('UPDATE {activities} SET day_no = ?, slot = ?, kind = ?, start_time = ?, end_time = ?, title = ?, notes = ?, bad_weather = ? WHERE id = ?', [...$vals, $id]);
                // The same entry on the other days (e.g. the daily nap) follows; day and note stay individual.
                foreach ($twins as $tw) {
                    q('UPDATE {activities} SET slot = ?, kind = ?, start_time = ?, end_time = ?, title = ?, bad_weather = ? WHERE id = ?', [$slot, $kind, $start, $end, $vals[5], $vals[7], $tw['id']]);
                    set_activity_people((int) $tw['id'], $people);
                }
                set_activity_people($id, $people);
            } else {
                $sort = (int) q('SELECT COALESCE(MAX(sort), -1) + 1 FROM {activities} WHERE trip_id = ?', [$tripId])->fetchColumn();
                // days = plan the entry on several days at once; days that already have it are skipped.
                $days = is_array($in['days'] ?? null) ? array_slice(array_values(array_unique(array_map(fn($d) => day_in(['day_no' => $d], false), $in['days']))), 0, 365) : null;
                if ($days) {
                    $days = array_diff($days, array_map(fn($r) => (int) $r['day_no'], same_activities($tripId, $vals[5], $kind, $people)));
                }
                foreach ($days ?? [$vals[0]] as $d) {
                    $vals[0] = $d;
                    q('INSERT INTO {activities} (trip_id, day_no, slot, kind, start_time, end_time, title, notes, bad_weather, sort) VALUES (?,?,?,?,?,?,?,?,?,?)', [$tripId, ...$vals, $sort++]);
                    set_activity_people((int) db()->lastInsertId(), $people);
                }
            }
            out(['plan' => plan_for($tripId)]);
        }

        case 'activity.update': {
            $id = id_in($in);
            $tripId = plan_trip_of('activities', $id);
            if (array_key_exists('done', $in)) q('UPDATE {activities} SET done = ? WHERE id = ?', [!empty($in['done']) ? 1 : 0, $id]);
            if (array_key_exists('day_no', $in)) q('UPDATE {activities} SET day_no = ? WHERE id = ?', [day_in($in, true), $id]);
            if (array_key_exists('start_time', $in)) {
                $start = time_in($in, 'start_time');
                $end = $start ? time_in($in, 'end_time') : null;
                if ($start && $end && $end <= $start) throw new ApiError('Das Ende liegt vor dem Beginn.');
                q('UPDATE {activities} SET start_time = ?, end_time = ?, slot = ? WHERE id = ?', [$start, $end, $start ? act_slot_for($start) : 'day', $id]);
            }
            out(['plan' => plan_for($tripId)]);
        }

        case 'activity.delete': {
            $tripId = plan_trip_of('activities', id_in($in));
            if (!empty($in['same'])) {
                $a = q('SELECT title, kind FROM {activities} WHERE id = ?', [id_in($in)])->fetch();
                foreach (same_activities($tripId, $a['title'], $a['kind'], activity_people($tripId)[id_in($in)] ?? []) as $tw) q('DELETE FROM {activities} WHERE id = ?', [$tw['id']]);
            }
            q('DELETE FROM {activities} WHERE id = ?', [id_in($in)]);
            out(['plan' => plan_for($tripId)]);
        }

        case 'kind.save': {
            $id = isset($in['id']) && $in['id'] !== '' && $in['id'] !== null ? id_in($in) : null;
            $tripId = $id ? (int) q('SELECT trip_id FROM {activity_kinds} WHERE id = ?', [$id])->fetchColumn() : id_in($in, 'trip_id');
            if (!$tripId) throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
            trip_row($tripId);
            $name = str_in($in, 'name', 40, true, 'Der Name');
            $icon = preg_match('/^[a-z0-9-]{1,40}$/', (string) ($in['icon'] ?? '')) ? $in['icon'] : 'tag';
            $color = preg_match('/^#[0-9a-f]{6}$/i', (string) ($in['color'] ?? '')) ? strtolower($in['color']) : null;
            if ($id) {
                if (array_key_exists('color', $in)) q('UPDATE {activity_kinds} SET color = ? WHERE id = ? AND trip_id = ?', [$color, $id, $tripId]);
                q('UPDATE {activity_kinds} SET name = ?, icon = ? WHERE id = ? AND trip_id = ?', [$name, $icon, $id, $tripId]);
            } else {
                if ((int) q('SELECT COUNT(*) FROM {activity_kinds} WHERE trip_id = ?', [$tripId])->fetchColumn() >= 40) throw new ApiError('Es sind schon sehr viele eigene Kategorien angelegt.');
                $sort = (int) q('SELECT COALESCE(MAX(sort), -1) + 1 FROM {activity_kinds} WHERE trip_id = ?', [$tripId])->fetchColumn();
                q('INSERT INTO {activity_kinds} (trip_id, name, icon, color, sort) VALUES (?,?,?,?,?)', [$tripId, $name, $icon, $color, $sort]);
                $id = (int) db()->lastInsertId();
            }
            out(['plan' => plan_for($tripId), 'kind_id' => $id]);
        }

        case 'kind.delete': {
            $id = id_in($in);
            $tripId = (int) q('SELECT trip_id FROM {activity_kinds} WHERE id = ?', [$id])->fetchColumn();
            if (!$tripId) throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
            trip_row($tripId);
            q("UPDATE {activities} SET kind = 'other' WHERE trip_id = ? AND kind = ?", [$tripId, 'cat:' . $id]);
            q('DELETE FROM {activity_kinds} WHERE id = ?', [$id]);
            out(['plan' => plan_for($tripId)]);
        }

        // Read-only calendar subscription (.ics): creates the secret token on first use.
        case 'cal.link': {
            $id = id_in($in, 'trip_id');
            trip_row($id);
            $tok = q('SELECT cal_token FROM {trips} WHERE id = ?', [$id])->fetchColumn();
            if (!$tok) q('UPDATE {trips} SET cal_token = ? WHERE id = ?', [bin2hex(random_bytes(16)), $id]);
            out(['trip' => trip_full($id)]);
        }

        case 'cal.reset': {
            $id = id_in($in, 'trip_id');
            trip_row($id);
            q('UPDATE {trips} SET cal_token = ? WHERE id = ?', [bin2hex(random_bytes(16)), $id]);
            out(['trip' => trip_full($id)]);
        }

        // Wi-Fi of the accommodation: any family of the trip may enter it, whoever finds the note first.
        case 'wifi.save': {
            $id = id_in($in, 'trip_id');
            trip_row($id);
            $ssid = str_in($in, 'ssid', 32, true, 'Der Netzwerkname');
            $password = str_in($in, 'password', 64, false, 'Das Passwort');
            if ($p = wifi_problem($ssid, (string) $password)) throw new ApiError($p);
            q('UPDATE {trips} SET wifi_ssid = ?, wifi_password = ?, wifi_hidden = ? WHERE id = ?', [$ssid, $password, empty($in['hidden']) ? 0 : 1, $id]);
            out(['trip' => trip_full($id)]);
        }

        case 'wifi.delete': {
            $id = id_in($in, 'trip_id');
            trip_row($id);
            q('UPDATE {trips} SET wifi_ssid = NULL, wifi_password = NULL, wifi_hidden = 0 WHERE id = ?', [$id]);
            out(['trip' => trip_full($id)]);
        }

        case 'wifi.link': {
            $id = id_in($in, 'trip_id');
            if (!trip_row($id)['wifi_ssid']) throw new ApiError('Für diesen Urlaub ist kein WLAN (mehr) eingetragen.', 404);
            out(['url' => wifi_link($id)]);
        }

        case 'trip.reset': {
            $id = id_in($in);
            trip_row($id);
            q('DELETE k FROM {item_checks} k JOIN {items} i ON i.id = k.item_id JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = ? AND c.family_id = ? AND c.shared = 0', [$id, fid()]);
            sync_packed($id);
            q('UPDATE {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id SET d.done = 0 WHERE c.trip_id = ? AND c.family_id = ? AND c.shared = 0', [$id, fid()]);
            out(['trip' => trip_full($id), 'trips' => trips_list()]);
        }

        case 'category.create': {
            $tripId = id_in($in, 'trip_id');
            trip_row($tripId);
            $kind = ($in['kind'] ?? '') === 'person' ? 'person' : 'thing';
            $icon = in_array($in['icon'] ?? '', CAT_ICONS, true) ? $in['icon'] : ($kind === 'person' ? 'user' : 'package');
            q('INSERT INTO {categories} (trip_id, family_id, name, kind, icon, shared, by_family, sort) VALUES (?,?,?,?,?,?,?,?)',
                [$tripId, fid(), str_in($in, 'name', 100, true, 'Der Name'), $kind, $icon, common_flag($in, $tripId, $kind), empty($in['by_family']) ? 0 : 1, next_sort('categories', 'trip_id', $tripId)]);
            $c = q('SELECT * FROM {categories} WHERE id = ?', [(int) db()->lastInsertId()])->fetch();
            out(['category' => category_shape($c)]);
        }

        case 'category.update': {
            $id = id_in($in);
            $tripId = cat_trip($id);
            $own = owns_category($id);
            // Another family may rename a common category, but not take it away.
            $kind = $own && ($in['kind'] ?? '') === 'person' ? 'person' : 'thing';
            $icon = in_array($in['icon'] ?? '', CAT_ICONS, true) ? $in['icon'] : ($kind === 'person' ? 'user' : 'package');
            q('UPDATE {categories} SET name=?, kind=?, icon=? WHERE id=?', [str_in($in, 'name', 100, true, 'Der Name'), $kind, $icon, $id]);
            if ($own && ($kind === 'person' || array_key_exists('shared', $in))) q('UPDATE {categories} SET shared = ? WHERE id = ?', [common_flag($in, $tripId, $kind), $id]);
            if (array_key_exists('by_family', $in)) q('UPDATE {categories} SET by_family = ? WHERE id = ?', [empty($in['by_family']) ? 0 : 1, $id]);
            $c = q('SELECT * FROM {categories} WHERE id = ?', [$id])->fetch();
            if (!$c) throw new ApiError('Diese Kategorie gibt es nicht (mehr).', 404);
            sync_packed($tripId);
            // With "shared" or the sections, the ticks an entry needs change, too.
            $items = array_map(fn($r) => item_full((int) $r['id']), q('SELECT id FROM {items} WHERE category_id = ? ORDER BY sort, id', [$id])->fetchAll());
            out(['category' => ['items' => $items] + category_shape($c)]);
        }

        case 'category.delete':
            cat_trip(id_in($in));
            if (!owns_category(id_in($in))) throw new ApiError('Diese gemeinsame Kategorie kann nur die Familie löschen, die sie angelegt hat.', 403);
            q('DELETE FROM {categories} WHERE id = ?', [id_in($in)]);
            out(['ok' => true]);

        case 'category.reorder': {
            $ids = array_values(array_filter(array_map('intval', (array) ($in['ids'] ?? []))));
            foreach ($ids as $pos => $cid) {
                q('UPDATE {categories} SET sort = ? WHERE id = ? AND family_id = ?', [$pos, $cid, fid()]);
            }
            out(['ok' => true]);
        }

        case 'item.create': {
            $catId = id_in($in, 'category_id');
            $tripId = cat_trip($catId);
            $name = str_in($in, 'name', 150, true, 'Der Name');
            $qty = str_in($in, 'quantity', 30, false, 'Die Menge');
            // Daily-worn clothing counts per day automatically, unless a total was typed ("14 Socken") or per_day was given.
            $perDay = array_key_exists('per_day', $in) ? (!empty($in['per_day']) ? 1 : 0) : (($qty === null || $qty === '') && is_daily_clothing($name) ? 1 : 0);
            $row = ['category_id' => $catId, 'family_id' => item_section($in, $catId), 'name' => $name, 'quantity' => $qty, 'per_day' => $perDay,
                'to_buy' => !empty($in['to_buy']) ? 1 : 0, 'sort' => next_sort('items', 'category_id', $catId)] + purchase_in($in, $tripId);
            q('INSERT INTO {items} (' . implode(', ', array_keys($row)) . ') VALUES (?' . str_repeat(',?', count($row) - 1) . ')', array_values($row));
            $id = (int) db()->lastInsertId();
            // Undoing a deletion brings back the ticks of all families.
            foreach (array_intersect(array_map('intval', (array) ($in['packed_by'] ?? [])), array_column(trip_families($tripId), 'id')) as $f) check_item($id, $f, true);
            out(['item' => item_full($id), 'stores' => stores_for($tripId)]);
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
            // Back on the shopping list = out of the archive; "to_buy" off alone does not count as bought.
            if (!empty($in['to_buy']) && !isset($in['status'])) $in['status'] = 'open';
            if ($arch = archive_in($in)) foreach (['to_buy' => $arch[0] ? 1 : 0] + $arch[1] as $col => $v) { $fields[] = "$col=?"; $params[] = $v; }
            elseif (array_key_exists('to_buy', $in)) { $fields[] = 'to_buy=?'; $params[] = 0; }
            if (array_key_exists('forgotten', $in)) {
                $fields[] = 'forgotten=?'; $params[] = !empty($in['forgotten']) ? 1 : 0;
                if (!empty($in['forgotten']) && !$cur['forgotten']) {
                    $meta = q('SELECT c.name AS cat, t.name AS trip FROM {categories} c JOIN {trips} t ON t.id = c.trip_id WHERE c.id = ?', [$cur['category_id']])->fetch();
                    memory_add($cur['name'], $meta['cat'] ?? null, $meta['trip'] ?? null);
                } elseif (empty($in['forgotten']) && $cur['forgotten']) {
                    q('UPDATE {forgot_memory} SET times = times - 1 WHERE name_key = ? AND family_id = ?', [name_key($cur['name']), fid()]);
                    q('DELETE FROM {forgot_memory} WHERE times <= 0 AND family_id = ?', [fid()]);
                }
            }
            if (array_key_exists('category_id', $in)) {
                $newCat = id_in($in, 'category_id');
                if (cat_trip($newCat) !== cat_trip($cur['category_id'])) throw new ApiError('Die Kategorie gehört zu einem anderen Urlaub.');
                $fields[] = 'category_id=?'; $params[] = $newCat;
            }
            if (array_key_exists('family_id', $in) || (isset($newCat) && $newCat !== $cur['category_id'])) {
                $fields[] = 'family_id=?'; $params[] = item_section($in, $newCat ?? $cur['category_id']);
            }
            $tripId = item_trip($id);
            foreach (purchase_in($in, $tripId) as $col => $v) { $fields[] = "$col=?"; $params[] = $v; }
            if ($fields) {
                $params[] = $id;
                q('UPDATE {items} SET ' . implode(',', $fields) . ' WHERE id=?', $params);
                sync_packed($tripId);
            }
            if (array_key_exists('packed', $in)) check_item($id, fid(), !empty($in['packed']));
            out(['item' => item_full($id), 'stores' => stores_for($tripId)]);
        }

        // Drag & drop: puts an item into a category/section; ids = all items of that category in their new order.
        case 'item.move': {
            $id = id_in($in);
            $catId = id_in($in, 'category_id');
            if (item_trip($id) !== cat_trip($catId)) throw new ApiError('Die Kategorie gehört zu einem anderen Urlaub.');
            db()->beginTransaction();
            q('UPDATE {items} SET category_id = ?, family_id = ? WHERE id = ?', [$catId, item_section($in, $catId), $id]);
            sync_packed(cat_trip($catId));
            $have = array_map('intval', array_column(q('SELECT id FROM {items} WHERE category_id = ? ORDER BY sort, id', [$catId])->fetchAll(), 'id'));
            $order = array_values(array_intersect(array_unique(array_map('intval', (array) ($in['ids'] ?? []))), $have));
            // Entries added by someone else in the meantime stay, at the end.
            foreach ([...$order, ...array_diff($have, $order)] as $pos => $iid) {
                q('UPDATE {items} SET sort = ? WHERE id = ?', [$pos, $iid]);
            }
            db()->commit();
            out(['item' => item_full($id)]);
        }

        case 'item.delete':
            item_trip(id_in($in));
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
            detail_item($id);
            $d = q('SELECT * FROM {item_details} WHERE id = ?', [$id])->fetch();
            if (array_key_exists('text', $in)) q('UPDATE {item_details} SET text=? WHERE id=?', [str_in($in, 'text', 200, true, 'Das Detail'), $id]);
            if (array_key_exists('done', $in)) q('UPDATE {item_details} SET done=? WHERE id=?', [!empty($in['done']) ? 1 : 0, $id]);
            out(['item' => item_full((int) $d['item_id'])]);
        }

        case 'detail.delete': {
            $id = id_in($in);
            $itemId = detail_item($id);
            q('DELETE FROM {item_details} WHERE id = ?', [$id]);
            out(['item' => $itemId ? item_full($itemId) : null]);
        }

        case 'me.pin': {
            $new = str_in($in, 'new', 6, true, 'Die neue PIN');
            if ($p = pin_problem($new)) throw new ApiError($p);
            if ($err = confirm_pin((int) $me['id'], (string) str_in($in, 'current', 60, false, 'Die aktuelle PIN'))) throw new ApiError($err);
            set_pin((int) $me['id'], $new, true);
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
            vault_close_session();
            out(['vault' => vault_state()]);

        case 'vault.set': {
            fid();
            $new = (string) ($in['new'] ?? '');
            if (mb_strlen($new) < 6) throw new ApiError('Das Passwort der Notfallmappe braucht mindestens 6 Zeichen.');
            if (mb_strlen($new) > 200) throw new ApiError('Das Passwort ist zu lang.');
            if (vault_is_set()) {
                // Changing needs the current password (counts as an unlock attempt).
                $err = vault_unlock((string) ($in['current'] ?? ''));
                if ($err) throw new ApiError($err, 403);
            }
            set_setting(vkey('vault_hash'), password_hash($new, PASSWORD_DEFAULT));
            set_setting(vkey('vault_fails'), '0');
            vault_open_session();
            out(['vault' => vault_state()]);
        }

        // ----- families
        case 'family.switch': {
            if (!switch_family(id_in($in))) throw new ApiError('Dieser Familie gehörst du nicht an.', 403);
            out(['ok' => true]);
        }

        case 'family.redeem': {
            $inv = find_invite((string) ($in['code'] ?? ''));
            if (!$inv) throw new ApiError('Dieser Einladungscode ist ungültig, abgelaufen oder schon verbraucht.', 404);
            if ($inv['family_id'] !== null && q('SELECT 1 FROM {family_members} WHERE family_id = ? AND user_id = ?', [$inv['family_id'], $me['id']])->fetchColumn()) {
                throw new ApiError('Du bist bereits Mitglied der Familie „' . $inv['family_name'] . '“.');
            }
            try {
                $newFid = redeem_invite($inv, (int) $me['id'], $inv['family_id'] === null ? str_in($in, 'family_name', 100, true, 'Der Name der Familie') : null);
            } catch (RuntimeException $e) {
                throw new ApiError($e->getMessage());
            }
            switch_family($newFid);
            out(['ok' => true]);
        }

        case 'family.check_code': {
            $inv = find_invite((string) ($in['code'] ?? ''));
            if (!$inv) throw new ApiError('Dieser Einladungscode ist ungültig, abgelaufen oder schon verbraucht.', 404);
            out(['new_family' => $inv['family_id'] === null, 'family_name' => $inv['family_name']]);
        }

        case 'family.info': {
            $fid = fid();
            $admin = family_role() === 'admin';
            $members = array_map(fn($r) => ['id' => (int) $r['id'], 'username' => $r['username'], 'display_name' => $r['display_name'], 'role' => $r['role'],
                    'only_here' => (int) $r['n'] === 1 && !$r['is_admin']],
                q('SELECT u.id, u.username, u.display_name, u.is_admin, m.role, (SELECT COUNT(*) FROM {family_members} x WHERE x.user_id = u.id) AS n
                   FROM {family_members} m JOIN {users} u ON u.id = m.user_id WHERE m.family_id = ? ORDER BY m.role, u.display_name', [$fid])->fetchAll());
            $invites = $admin ? array_map(fn($r) => ['code' => $r['code'], 'note' => $r['note'], 'uses' => (int) $r['uses'], 'max_uses' => (int) $r['max_uses'], 'expires_at' => $r['expires_at']],
                q('SELECT * FROM {invites} WHERE family_id = ? AND expires_at > NOW() AND uses < max_uses ORDER BY created_at DESC', [$fid])->fetchAll()) : [];
            $name = q('SELECT name FROM {families} WHERE id = ?', [$fid])->fetchColumn();
            out(['family' => ['id' => $fid, 'name' => $name, 'role' => family_role()], 'members' => $members, 'invites' => $invites]);
        }

        case 'family.rename':
            require_family_admin();
            q('UPDATE {families} SET name = ? WHERE id = ?', [str_in($in, 'name', 100, true, 'Der Name der Familie'), fid()]);
            out(['ok' => true]);

        case 'family.invite': {
            require_family_admin();
            $days = max(1, min(30, (int) ($in['days'] ?? 14)));
            $code = invite_code();
            q('INSERT INTO {invites} (code, family_id, note, created_by, max_uses, expires_at) VALUES (?,?,?,?,?, NOW() + INTERVAL ? DAY)',
                [$code, fid(), str_in($in, 'note', 100, false, 'Die Notiz'), $me['id'], max(1, min(50, (int) ($in['max_uses'] ?? 10))), $days]);
            out(['code' => $code]);
        }

        case 'family.invite_delete':
            require_family_admin();
            q('DELETE FROM {invites} WHERE code = ? AND family_id = ?', [normalize_code((string) ($in['code'] ?? '')), fid()]);
            out(['ok' => true]);

        case 'family.member_create': {
            // For children or relatives without their own device setup: the family admin creates the account directly.
            require_family_admin();
            $username = str_in($in, 'username', 60, true, 'Der Benutzername');
            if (!preg_match('/^[A-Za-z0-9._\-]{3,60}$/', $username)) throw new ApiError('Benutzername: 3–60 Zeichen, nur Buchstaben, Ziffern, . _ -');
            $name = str_in($in, 'display_name', 100, true, 'Der Anzeigename');
            $pin = (string) ($in['pin'] ?? '');
            if ($p = pin_problem($pin)) throw new ApiError('Start-PIN: ' . $p);
            if (q('SELECT 1 FROM {users} WHERE username = ?', [$username])->fetchColumn()) throw new ApiError('Diesen Benutzernamen gibt es schon.');
            db()->beginTransaction();
            q('INSERT INTO {users} (username, display_name, password_hash, pin_hash, is_admin, last_family_id) VALUES (?,?,?,?,0,?)',
                [$username, $name, password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), password_hash($pin, PASSWORD_DEFAULT), fid()]);
            q('INSERT INTO {family_members} (family_id, user_id, role) VALUES (?,?,\'member\')', [fid(), (int) db()->lastInsertId()]);
            db()->commit();
            out(['ok' => true]);
        }

        case 'family.member_update': {
            require_family_admin();
            $uid = id_in($in, 'user_id');
            $m = q('SELECT m.role, u.is_admin, (SELECT COUNT(*) FROM {family_members} x WHERE x.user_id = u.id) AS n
                    FROM {family_members} m JOIN {users} u ON u.id = m.user_id WHERE m.family_id = ? AND m.user_id = ?', [fid(), $uid])->fetch();
            if (!$m) throw new ApiError('Diese Person gehört nicht zur Familie.', 404);
            if (isset($in['role'])) {
                $role = $in['role'] === 'admin' ? 'admin' : 'member';
                if ($role === 'member' && $m['role'] === 'admin' && (int) q("SELECT COUNT(*) FROM {family_members} WHERE family_id = ? AND role = 'admin'", [fid()])->fetchColumn() < 2) {
                    throw new ApiError('Die Familie braucht mindestens einen Admin.');
                }
                q('UPDATE {family_members} SET role = ? WHERE family_id = ? AND user_id = ?', [$role, fid(), $uid]);
            }
            if (!empty($in['pin']) || array_key_exists('display_name', $in)) {
                // Only for accounts that belong to this family alone – otherwise another family's admin could take them over.
                if ($uid !== (int) $me['id'] && ((int) $m['n'] !== 1 || $m['is_admin'])) {
                    throw new ApiError('Diese Person ist auch in einer anderen Familie. PIN und Namen kann dort nur sie selbst oder der Betreiber ändern.', 403);
                }
                if (array_key_exists('display_name', $in)) q('UPDATE {users} SET display_name = ? WHERE id = ?', [str_in($in, 'display_name', 100, true, 'Der Anzeigename'), $uid]);
                if (!empty($in['pin'])) {
                    if ($uid === (int) $me['id']) throw new ApiError('Deine eigene PIN änderst du unter „PIN ändern“ – dafür brauchst du die aktuelle PIN.', 403);
                    if ($p = pin_problem((string) $in['pin'])) throw new ApiError($p);
                    set_pin($uid, (string) $in['pin'], false);
                }
            }
            out(['ok' => true]);
        }

        case 'family.member_remove': {
            require_family_admin();
            $uid = id_in($in, 'user_id');
            if ($uid === (int) $me['id']) throw new ApiError('Um selbst auszutreten, nutze „Familie verlassen“.');
            q('DELETE FROM {family_members} WHERE family_id = ? AND user_id = ?', [fid(), $uid]);
            q('DELETE FROM {invites} WHERE family_id = ?', [fid()]); // the removed person may still know a code
            // An account that now belongs to no family and is not the operator is removed completely.
            if (!q('SELECT 1 FROM {family_members} WHERE user_id = ?', [$uid])->fetchColumn()) {
                q('DELETE FROM {users} WHERE id = ? AND is_admin = 0', [$uid]);
            }
            out(['ok' => true]);
        }

        case 'family.leave': {
            $fid = fid();
            $others = (int) q('SELECT COUNT(*) FROM {family_members} WHERE family_id = ? AND user_id <> ?', [$fid, $me['id']])->fetchColumn();
            if ($others === 0) throw new ApiError('Du bist das letzte Mitglied. Lösche die Familie stattdessen (Familie verwalten → Familie löschen).');
            if (family_role() === 'admin' && (int) q("SELECT COUNT(*) FROM {family_members} WHERE family_id = ? AND role = 'admin'", [$fid])->fetchColumn() < 2) {
                throw new ApiError('Du bist der einzige Admin. Mach zuerst ein anderes Mitglied zum Admin.');
            }
            q('DELETE FROM {family_members} WHERE family_id = ? AND user_id = ?', [$fid, $me['id']]);
            unset($_SESSION['fid']);
            q('UPDATE {users} SET last_family_id = NULL WHERE id = ?', [$me['id']]);
            out(['ok' => true]);
        }

        case 'family.delete': {
            require_family_admin();
            $fid = fid();
            $name = (string) q('SELECT name FROM {families} WHERE id = ?', [$fid])->fetchColumn();
            if (trim((string) ($in['confirm'] ?? '')) !== $name) throw new ApiError('Bitte gib zur Bestätigung den Namen der Familie genau ein.');
            delete_family($fid);
            unset($_SESSION['fid']);
            out(['ok' => true]);
        }

        // ----- operator (whoever runs the app)
        case 'admin.overview': {
            require_operator($me);
            $families = array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'members' => (int) $r['members'], 'trips' => (int) $r['trips'], 'created_at' => $r['created_at']],
                q('SELECT f.id, f.name, f.created_at, (SELECT COUNT(*) FROM {family_members} m WHERE m.family_id = f.id) AS members,
                          (SELECT COUNT(*) FROM {trips} t WHERE t.family_id = f.id) AS trips FROM {families} f ORDER BY f.name')->fetchAll());
            $users = array_map(fn($r) => ['id' => (int) $r['id'], 'username' => $r['username'], 'display_name' => $r['display_name'], 'is_admin' => (bool) $r['is_admin'], 'families' => $r['fams']],
                q("SELECT u.id, u.username, u.display_name, u.is_admin,
                          (SELECT GROUP_CONCAT(f.name ORDER BY f.name SEPARATOR ', ') FROM {family_members} m JOIN {families} f ON f.id = m.family_id WHERE m.user_id = u.id) AS fams
                   FROM {users} u ORDER BY u.display_name")->fetchAll());
            $invites = array_map(fn($r) => ['code' => $r['code'], 'note' => $r['note'], 'expires_at' => $r['expires_at']],
                q('SELECT * FROM {invites} WHERE family_id IS NULL AND expires_at > NOW() AND uses < max_uses ORDER BY created_at DESC')->fetchAll());
            out(['families' => $families, 'users' => $users, 'invites' => $invites]);
        }

        case 'admin.invite': {
            require_operator($me);
            $code = invite_code();
            q('INSERT INTO {invites} (code, family_id, note, created_by, max_uses, expires_at) VALUES (?, NULL, ?, ?, 1, NOW() + INTERVAL ? DAY)',
                [$code, str_in($in, 'note', 100, false, 'Die Notiz'), $me['id'], max(1, min(60, (int) ($in['days'] ?? 30)))]);
            out(['code' => $code]);
        }

        case 'admin.invite_delete':
            require_operator($me);
            q('DELETE FROM {invites} WHERE code = ? AND family_id IS NULL', [normalize_code((string) ($in['code'] ?? ''))]);
            out(['ok' => true]);

        case 'admin.user_pin': {
            require_operator($me);
            $uid = id_in($in);
            if ($uid === (int) $me['id']) throw new ApiError('Deine eigene PIN änderst du unter „PIN ändern“ – dafür brauchst du die aktuelle PIN.', 403);
            $pin = (string) ($in['pin'] ?? '');
            if ($p = pin_problem($pin)) throw new ApiError($p);
            set_pin($uid, $pin, false);
            out(['ok' => true]);
        }

        case 'admin.user_delete': {
            require_operator($me);
            $uid = id_in($in);
            if ($uid === (int) $me['id']) throw new ApiError('Du kannst dein eigenes Betreiber-Konto nicht löschen.');
            // Families in which this person is the only admin get another member as admin.
            foreach (q("SELECT family_id FROM {family_members} WHERE user_id = ? AND role = 'admin'", [$uid])->fetchAll() as $r) {
                $n = (int) q("SELECT COUNT(*) FROM {family_members} WHERE family_id = ? AND role = 'admin'", [$r['family_id']])->fetchColumn();
                if ($n < 2) q("UPDATE {family_members} SET role = 'admin' WHERE family_id = ? AND user_id <> ? ORDER BY user_id LIMIT 1", [$r['family_id'], $uid]);
            }
            q('DELETE FROM {users} WHERE id = ?', [$uid]);
            out(['ok' => true]);
        }

        case 'admin.family_delete':
            require_operator($me);
            delete_family(id_in($in));
            out(['ok' => true]);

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

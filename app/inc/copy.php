<?php
declare(strict_types=1);

/*
 * Reusing a trip: copying it to new dates or keeping it as a template ({trip_templates}).
 *
 * Both work on a snapshot of the trip as the current family sees it: trip data, its own lists, the common lists and
 * the day plan by day number. Dates, ticks, offers and documents are never part of it. Private lists of other families
 * are not in it either: if a family is on board again, they are copied from the original trip, as long as it still takes part there.
 */
const REUSE_FIELDS = ['name', 'destination', 'theme', 'notes', 'house_address', 'checkin_time', 'key_pickup', 'key_pickup_note', 'home_address', 'departure_time', 'arrive_by'];

/** Categories (with items and details) and to-dos of a trip: the private ones of a family, or the common ones ($fid = null). */
function lists_snapshot(int $tripId, ?int $fid): array
{
    $where = $fid === null ? 'c.trip_id = ? AND c.shared = 1' : 'c.trip_id = ? AND c.shared = 0 AND c.family_id = ?';
    $args = $fid === null ? [$tripId] : [$tripId, $fid];
    $int = fn($v) => $v === null ? null : (int) $v;
    $details = $items = [];
    foreach (q("SELECT d.item_id, d.text FROM {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id WHERE $where ORDER BY d.sort, d.id", $args)->fetchAll() as $d) {
        $details[$d['item_id']][] = $d['text'];
    }
    foreach (q("SELECT i.* FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE $where ORDER BY i.sort, i.id", $args)->fetchAll() as $i) {
        $items[$i['category_id']][] = ['name' => $i['name'], 'quantity' => $i['quantity'], 'per_day' => (int) $i['per_day'], 'extra' => (int) $i['extra'],
            'notes' => $i['notes'], 'family' => $int($i['family_id']), 'details' => $details[$i['id']] ?? []];
    }
    return [
        'categories' => array_map(fn($c) => ['id' => (int) $c['id'], 'family' => $int($c['family_id']), 'name' => $c['name'], 'kind' => $c['kind'], 'icon' => $c['icon'],
            'by_family' => (int) $c['by_family'], 'sort' => (int) $c['sort'], 'items' => $items[$c['id']] ?? []],
            q("SELECT c.* FROM {categories} c WHERE $where ORDER BY c.sort, c.id", $args)->fetchAll()),
        'todos' => array_map(fn($t) => ['family' => $int($t['family_id']), 'phase' => $t['phase'], 'text' => $t['text'], 'days_before' => $int($t['days_before']), 'sort' => (int) $t['sort']],
            q("SELECT c.* FROM {todos} c WHERE $where ORDER BY c.sort, c.id", $args)->fetchAll()),
    ];
}

function plan_snapshot(int $tripId): array
{
    $familyOf = array_column(trip_people($tripId), 'family_id', 'id');
    $people = activity_people($tripId);
    $mealPeople = meal_people($tripId);
    $shop = fn(?int $mealId) => array_map(fn($s) => ['text' => $s['text'], 'kids' => (int) $s['kids'], 'dept' => $s['dept'], 'store' => $s['store'], 'sort' => (int) $s['sort']],
        q('SELECT s.*, st.name AS store FROM {local_shop} s LEFT JOIN {stores} st ON st.id = s.store_id WHERE s.trip_id = ? AND s.meal_id <=> ? ORDER BY s.sort, s.id', [$tripId, $mealId])->fetchAll());
    return [
        'stores' => array_column(stores_for($tripId), 'name'),
        'shop' => $shop(null),
        'meals' => array_map(fn($m) => array_intersect_key($m, array_flip(['day_no', 'slot', 'meal_time', 'duration', 'title', 'kids_title', 'notes', 'eat_out']))
            + ['shop' => $shop((int) $m['id']), 'people' => array_map(fn($p) => ['id' => $p, 'family' => $familyOf[$p] ?? null], $mealPeople[(int) $m['id']] ?? [])],
            q('SELECT * FROM {meals} WHERE trip_id = ? ORDER BY day_no, id', [$tripId])->fetchAll()),
        'activities' => array_map(fn($a) => array_intersect_key($a, array_flip(['day_no', 'slot', 'kind', 'start_time', 'end_time', 'title', 'notes', 'bad_weather', 'sort']))
            + ['people' => array_map(fn($p) => ['id' => $p, 'family' => $familyOf[$p] ?? null], $people[(int) $a['id']] ?? [])],
            q('SELECT * FROM {activities} WHERE trip_id = ? ORDER BY sort, id', [$tripId])->fetchAll()),
        'kinds' => trip_kinds($tripId),
    ];
}

/** The trip as seen by family $fid, which must take part. */
function trip_snapshot(int $tripId, int $fid): array
{
    $t = family_trip($tripId, $fid) ?? throw new ApiError('Diesen Urlaub gibt es nicht (mehr).', 404);
    $others = array_values(array_filter(trip_families($tripId), fn($f) => $f['id'] !== $fid));
    return [
        'trip_id' => $tripId,
        'fields' => array_intersect_key($t, array_flip(REUSE_FIELDS)),
        'days' => trip_days(['stay_days' => null] + $t) ?? trip_days($t), // by the dates, they are what is proposed for the new trip
        'families' => array_map(fn($f) => ['id' => $f['id'], 'name' => $f['name']], $others),
        'own' => lists_snapshot($tripId, $fid),
        'common' => lists_snapshot($tripId, null),
        'plan' => plan_snapshot($tripId),
    ];
}

/** Leaves only what concerns the families taking part: $fid and $others (ids). Without plan if $withPlan is false. */
function limit_snapshot(array $snap, int $fid, array $others, bool $withPlan): array
{
    $in = [$fid, ...$others];
    $snap['families'] = array_values(array_filter($snap['families'], fn($f) => in_array($f['id'], $others, true)));
    $cats = [];
    foreach ($snap['common']['categories'] as $c) {
        $had = count($c['items']);
        if ($c['by_family']) {
            $c['items'] = array_values(array_filter($c['items'], fn($i) => $i['family'] === null || in_array($i['family'], $in, true)));
        }
        if ($c['items'] || !$had) $cats[] = $c;
    }
    $snap['common']['categories'] = $cats;
    if (!$withPlan) {
        $snap['plan'] = null;
    } elseif ($snap['plan']) {
        // No participants = everyone; entries only for people who are not on board are left out.
        $acts = [];
        foreach ($snap['plan']['activities'] as $a) {
            $had = count($a['people']);
            $a['people'] = array_values(array_filter($a['people'], fn($p) => in_array($p['family'], $in, true)));
            if ($a['people'] || !$had) $acts[] = $a;
        }
        $snap['plan']['activities'] = $acts;
        $meals = [];
        foreach ($snap['plan']['meals'] as $m) {
            $had = count($m['people']);
            $m['people'] = array_values(array_filter($m['people'], fn($p) => in_array($p['family'], $in, true)));
            if ($m['people'] || !$had) $meals[] = $m;
        }
        $snap['plan']['meals'] = $meals;
    }
    return $snap;
}

/** Families of a snapshot that still exist, with their current names. */
function snapshot_families(array $snap): array
{
    $ids = array_map('intval', array_column($snap['families'], 'id'));
    if (!$ids) return [];
    return array_map(fn($f) => ['id' => (int) $f['id'], 'name' => $f['name']],
        q('SELECT id, name FROM {families} WHERE id IN (' . implode(',', $ids) . ') ORDER BY name, id')->fetchAll());
}

/** Inserts lists into a trip and returns old category id => new one. $families = [] for private lists, else all families on board. */
function insert_lists(array $lists, int $to, int $owner, array $families = []): array
{
    $shared = count($families) > 1 ? 1 : 0;
    $ownerOf = fn($row) => $shared && in_array($row['family'], $families, true) ? $row['family'] : $owner;
    foreach ($lists['todos'] as $t) {
        q('INSERT INTO {todos} (trip_id, family_id, shared, phase, text, days_before, sort) VALUES (?,?,?,?,?,?,?)', [$to, $ownerOf($t), $shared, $t['phase'], $t['text'], $t['days_before'], $t['sort']]);
    }
    $map = [];
    foreach ($lists['categories'] as $c) {
        q('INSERT INTO {categories} (trip_id, family_id, name, kind, icon, shared, by_family, sort) VALUES (?,?,?,?,?,?,?,?)',
            [$to, $ownerOf($c), $c['name'], $c['kind'], $c['icon'], $shared, $shared ? $c['by_family'] : 0, $c['sort']]);
        $map[$c['id']] = $cat = (int) db()->lastInsertId();
        foreach ($c['items'] as $n => $i) {
            q('INSERT INTO {items} (category_id, family_id, name, quantity, per_day, extra, notes, sort) VALUES (?,?,?,?,?,?,?,?)',
                [$cat, $shared && $c['by_family'] ? $i['family'] : null, $i['name'], $i['quantity'], $i['per_day'], $i['extra'], $i['notes'], $n]);
            $item = (int) db()->lastInsertId();
            foreach ($i['details'] as $k => $text) {
                q('INSERT INTO {item_details} (item_id, text, sort) VALUES (?,?,?)', [$item, $text, $k]);
            }
        }
    }
    return $map;
}

/** Fills the new trip $to of family $fid from a snapshot limited to the families on board; the others join it right away. */
function fill_trip(array $snap, int $to, int $fid): void
{
    $others = array_map('intval', array_column($snap['families'], 'id'));
    $map = insert_lists($snap['own'], $to, $fid);
    foreach ($others as $f) {
        q('INSERT INTO {trip_families} (trip_id, family_id) VALUES (?,?)', [$to, $f]);
        if ($before = family_trip((int) $snap['trip_id'], $f)) {
            set_family_trip_fields($to, $f, array_intersect_key($before, array_flip(['home_address', 'departure_time', 'arrive_by'])));
            $map += insert_lists(lists_snapshot((int) $snap['trip_id'], $f), $to, $f);
        }
    }
    insert_lists($snap['common'], $to, $fid, [$fid, ...$others]);
    if ($snap['plan']) {
        insert_plan($snap['plan'], $to, $map);
    }
}

function insert_plan(array $plan, int $to, array $map): void
{
    $days = trip_days(q('SELECT * FROM {trips} WHERE id = ?', [$to])->fetch());
    $stores = [];
    foreach ($plan['stores'] as $name) {
        q('INSERT INTO {stores} (trip_id, name) VALUES (?,?)', [$to, $name]);
        $stores[$name] = (int) db()->lastInsertId();
    }
    $shop = function (array $list, ?int $mealId) use ($to, $stores) {
        foreach ($list as $s) {
            q('INSERT INTO {local_shop} (trip_id, meal_id, kids, text, dept, store_id, sort) VALUES (?,?,?,?,?,?,?)',
                [$to, $mealId, $s['kids'], $s['text'], $s['dept'], $s['store'] !== null ? $stores[$s['store']] ?? null : null, $s['sort']]);
        }
    };
    $shop($plan['shop'], null);
    $known = array_column(trip_people($to), 'id');
    // Own entry types ("Art"): copy them and remember old id => new "cat:<id>".
    $kindMap = [];
    foreach ($plan['kinds'] ?? [] as $k) {
        q('INSERT INTO {activity_kinds} (trip_id, name, icon, color, sort) VALUES (?,?,?,?,?)', [$to, $k['name'], $k['icon'], $k['color'] ?? null, count($kindMap)]);
        $kindMap['cat:' . $k['id']] = 'cat:' . (int) db()->lastInsertId();
    }
    foreach ($plan['meals'] as $m) {
        if ($days && $m['day_no'] > $days) continue; // the new trip is shorter
        q('INSERT INTO {meals} (trip_id, day_no, slot, meal_time, duration, title, kids_title, notes, eat_out) VALUES (?,?,?,?,?,?,?,?,?)',
            [$to, $m['day_no'], $m['slot'], $m['meal_time'], $m['duration'] ?? null, $m['title'], $m['kids_title'], $m['notes'], $m['eat_out']]);
        $mealId = (int) db()->lastInsertId();
        $shop($m['shop'], $mealId);
        $mpeople = array_map(fn($p) => $p['id'] > 0 ? $map[$p['id']] ?? 0 : $p['id'], $m['people'] ?? []);
        set_meal_people($mealId, array_values(array_unique(array_intersect($mpeople, $known))));
    }
    $kept = array_fill_keys(array_column(array_filter($plan['activities'], fn($a) => !$days || $a['day_no'] <= $days), 'title'), true);
    foreach ($plan['activities'] as $a) {
        if ($days && $a['day_no'] > $days) {
            if (isset($kept[$a['title']])) continue; // repeated entries (e.g. a daily nap) stay on the remaining days only
            $kept[$a['title']] = true;               // anything else goes back to the collection of ideas, once
            [$a['day_no'], $a['slot'], $a['start_time'], $a['end_time']] = [null, 'day', null, null];
        }
        $kind = str_starts_with((string) $a['kind'], 'cat:') ? ($kindMap[$a['kind']] ?? 'other') : $a['kind'];
        q('INSERT INTO {activities} (trip_id, day_no, slot, kind, start_time, end_time, title, notes, bad_weather, sort) VALUES (?,?,?,?,?,?,?,?,?,?)',
            [$to, $a['day_no'], $a['slot'], $kind, $a['start_time'], $a['end_time'], $a['title'], $a['notes'], $a['bad_weather'], $a['sort']]);
        $people = array_map(fn($p) => $p['id'] > 0 ? $map[$p['id']] ?? 0 : $p['id'], $a['people']);
        set_activity_people((int) db()->lastInsertId(), array_values(array_unique(array_intersect($people, $known))));
    }
}

function trip_templates(int $fid): array
{
    return array_map(function ($r) {
        $s = json_decode($r['data_json'], true);
        return ['id' => (int) $r['id'], 'name' => $r['name'], 'theme' => $s['fields']['theme'], 'days' => $s['days'], 'families' => array_column(snapshot_families($s), 'name'), 'plan' => $s['plan'] !== null];
    }, q('SELECT * FROM {trip_templates} WHERE family_id = ? ORDER BY name', [$fid])->fetchAll());
}

/** Snapshot of the trip or template named in the request ("from_trip" / "from_template"), or null. */
function reuse_source(array $in, int $fid): ?array
{
    if (!empty($in['from_trip'])) {
        return trip_snapshot((int) $in['from_trip'], $fid);
    }
    if (!empty($in['from_template'])) {
        $json = q('SELECT data_json FROM {trip_templates} WHERE id = ? AND family_id = ?', [(int) $in['from_template'], $fid])->fetchColumn();
        if (!$json) throw new ApiError('Diese Vorlage gibt es nicht (mehr).', 404);
        return json_decode($json, true);
    }
    return null;
}

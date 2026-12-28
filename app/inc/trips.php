<?php
declare(strict_types=1);

/*
 * Trips shared by several families.
 *
 * trips.family_id is the organizing family; every further family has a row in {trip_families}.
 *   Shared:     name, dates, destination, accommodation, meals, shopping at the destination, stores, activities,
 *               budget (see inc/budget.php), to-dos marked as common (todos.shared) and
 *               packing categories marked as common (categories.shared; family_id = who may unmark or delete them). With
 *               categories.by_family they have a section per family (items.family_id, NULL = for everyone).
 *   Per family: packing list (categories.family_id), to-dos (todos.family_id), documents (documents.family_id), noted offers (offers.family_id)
 *               and the fields below (the organizer's are stored in {trips}, the others' in {trip_families}).
 */
const FAMILY_TRIP_FIELDS = ['own_start', 'own_end', 'home_address', 'departure_time', 'arrive_by', 'persons_closed',
    'route_distance_m', 'route_duration_s', 'route_from', 'route_to', 'route_error', 'route_key'];

/** A trip as seen by one family (with that family's own fields), or null if it does not take part. */
function family_trip(int $tripId, int $fid): ?array
{
    $t = q('SELECT * FROM {trips} WHERE id = ?', [$tripId])->fetch();
    if (!$t || $t['family_id'] === null) {
        return null;
    }
    $t['organizer'] = (int) $t['family_id'] === $fid;
    if (!$t['organizer']) {
        $own = q('SELECT * FROM {trip_families} WHERE trip_id = ? AND family_id = ?', [$tripId, $fid])->fetch();
        if (!$own) {
            return null;
        }
        foreach (FAMILY_TRIP_FIELDS as $f) {
            $t[$f] = $own[$f];
        }
    }
    return $t;
}

/**
 * Own dates of a family [start, end] within the common dates of the trip; null = like the trip.
 * Dates that no longer fit because the trip was rescheduled are ignored.
 */
function own_dates(array $t): array
{
    [$s, $e, $os, $oe] = [$t['start_date'], $t['end_date'], $t['own_start'] ?? null, $t['own_end'] ?? null];
    if (!$s || !$e) return [null, null];
    $os = $os && $os > $s && $os <= $e ? $os : null;
    $oe = $oe && $oe < $e && $oe >= ($os ?? $s) ? $oe : null;
    return [$os, $oe];
}

/** The trip with the family's own dates in place of the common ones (packing, deadlines, journey – not for the day plan). */
function family_view(array $t): array
{
    [$os, $oe] = own_dates($t);
    if (!$os && !$oe) return $t;
    return ['start_date' => $os ?? $t['start_date'], 'end_date' => $oe ?? $t['end_date'], 'stay_days' => null, 'own_start' => null, 'own_end' => null] + $t;
}

/** Own dates as entered by a family, checked against the common ones; [] if not sent. */
function own_dates_in(array $in, ?string $start, ?string $end): array
{
    if (!array_key_exists('own_start', $in) && !array_key_exists('own_end', $in)) return [];
    $os = date_in($in, 'own_start');
    $oe = date_in($in, 'own_end');
    if ($os || $oe) {
        if (!$start || !$end) throw new ApiError('Für einen eigenen Zeitraum braucht der Urlaub zuerst Abreise und Rückreise.');
        if (($os && ($os < $start || $os > $end)) || ($oe && ($oe < $start || $oe > $end))) {
            throw new ApiError('Euer Zeitraum muss innerhalb des gemeinsamen Zeitraums liegen (' . date('d.m.Y', strtotime($start)) . ' – ' . date('d.m.Y', strtotime($end)) . ').');
        }
        if (($oe ?? $end) < ($os ?? $start)) throw new ApiError('Eure Rückreise liegt vor eurer Abreise.');
    }
    return ['own_start' => $os === $start ? null : $os, 'own_end' => $oe === $end ? null : $oe];
}

/** Stores fields that every family has for itself. */
function set_family_trip_fields(int $tripId, int $fid, array $values): void
{
    $values = array_intersect_key($values, array_flip(FAMILY_TRIP_FIELDS));
    if (!$values) {
        return;
    }
    $set = implode(', ', array_map(fn($f) => "$f = ?", array_keys($values)));
    // Exactly one of the two matches: the organizer never has a row in trip_families.
    q("UPDATE {trips} SET $set WHERE id = ? AND family_id = ?", [...array_values($values), $tripId, $fid]);
    q("UPDATE {trip_families} SET $set WHERE trip_id = ? AND family_id = ?", [...array_values($values), $tripId, $fid]);
}

/** All families of a trip, organizer first. */
function trip_families(int $tripId): array
{
    return array_map(function ($r) {
        [$os, $oe] = own_dates($r);
        return ['id' => (int) $r['id'], 'name' => $r['name'], 'organizer' => (bool) $r['organizer'], 'own_start' => $os, 'own_end' => $oe];
    },  q('SELECT f.id, f.name, 1 AS organizer, NULL AS joined_at, t.start_date, t.end_date, t.own_start, t.own_end FROM {trips} t JOIN {families} f ON f.id = t.family_id WHERE t.id = ?
           UNION ALL
           SELECT f.id, f.name, 0, tf.joined_at, t.start_date, t.end_date, tf.own_start, tf.own_end FROM {trip_families} tf JOIN {trips} t ON t.id = tf.trip_id JOIN {families} f ON f.id = tf.family_id WHERE tf.trip_id = ?
           ORDER BY organizer DESC, joined_at, id', [$tripId, $tripId])->fetchAll());
}

/** A still valid invitation to a shared trip, or null. */
function find_trip_invite(string $code): ?array
{
    $code = normalize_code($code);
    if (strlen($code) !== 12) {
        return null;
    }
    return q('SELECT i.code, i.trip_id, t.name, t.destination, t.start_date, t.end_date, t.theme
              FROM {trip_invites} i JOIN {trips} t ON t.id = i.trip_id
              WHERE i.code = ? AND i.expires_at > NOW() AND i.uses < i.max_uses', [$code])->fetch() ?: null;
}

/** Common categories and to-dos stay with the trip: they pass from a leaving family to another one. */
function pass_on_common(int $tripId, int $from, int $to): void
{
    q('UPDATE {todos} SET family_id = ? WHERE trip_id = ? AND family_id = ? AND shared = 1', [$to, $tripId, $from]);
    q('UPDATE {categories} SET family_id = ? WHERE trip_id = ? AND family_id = ? AND shared = 1', [$to, $tripId, $from]);
}

/** SQL condition: item i of category c is meant for this family, i.e. not in another family's section. */
function own_section_sql(int $fid): string
{
    return "(c.shared = 0 OR c.by_family = 0 OR i.family_id IS NULL OR i.family_id = $fid)";
}

/*
 * Ticks: {item_checks} holds the families that have packed an entry. An entry for everyone (common category, not in a
 * family's section) is done once every family of the trip has ticked it. Any other entry belongs to one family – its
 * section or the owner of the category –, whose tick is mirrored in items.packed.
 */
const FOR_ALL_SQL = '(c.shared = 1 AND (c.by_family = 0 OR i.family_id IS NULL))';
const ITEM_HOLDER_SQL = 'IF(c.shared = 1 AND c.by_family = 1 AND i.family_id IS NOT NULL, i.family_id, c.family_id)';

/** SQL expression (0/1): this family is done with item i of category c. */
function packed_sql(int $fid): string
{
    return 'IF(' . FOR_ALL_SQL . ", EXISTS (SELECT 1 FROM {item_checks} k WHERE k.item_id = i.id AND k.family_id = $fid), i.packed)";
}

/** Families that have ticked the entries for everyone in a trip: [item id => [family ids]]. */
function trip_checks(int $tripId): array
{
    $by = [];
    foreach (q('SELECT k.item_id, k.family_id FROM {item_checks} k JOIN {items} i ON i.id = k.item_id JOIN {categories} c ON c.id = i.category_id
                WHERE c.trip_id = ? AND ' . FOR_ALL_SQL . ' ORDER BY k.item_id, k.family_id', [$tripId])->fetchAll() as $r) {
        $by[(int) $r['item_id']][] = (int) $r['family_id'];
    }
    return $by;
}

/** Ticks an entry (or removes the tick): for the given family if it is for everyone, otherwise for the family it belongs to. */
function check_item(int $itemId, int $fid, bool $on): void
{
    $i = q('SELECT c.trip_id, ' . FOR_ALL_SQL . ' AS for_all, ' . ITEM_HOLDER_SQL . ' AS holder FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE i.id = ?', [$itemId])->fetch();
    $who = $i['for_all'] ? $fid : (int) $i['holder'];
    q($on ? 'INSERT IGNORE INTO {item_checks} (item_id, family_id) VALUES (?,?)' : 'DELETE FROM {item_checks} WHERE item_id = ? AND family_id = ?', [$itemId, $who]);
    sync_packed((int) $i['trip_id']);
}

/** Brings items.packed in line with the ticks – also after entries have changed hands (moved, shared, family left). */
function sync_packed(int $tripId): void
{
    q('UPDATE {items} i JOIN {categories} c ON c.id = i.category_id
       SET i.packed = EXISTS (SELECT 1 FROM {item_checks} k WHERE k.item_id = i.id AND k.family_id = ' . ITEM_HOLDER_SQL . ')
       WHERE c.trip_id = ?', [$tripId]);
}

/** A leaving family takes its sections of common categories along into trip $to, or they are deleted ($to = null). */
function take_sections(int $tripId, int $fid, ?int $to): void
{
    $cats = q('SELECT * FROM {categories} c WHERE trip_id = ? AND shared = 1 AND by_family = 1
               AND EXISTS (SELECT 1 FROM {items} i WHERE i.category_id = c.id AND i.family_id = ?)', [$tripId, $fid])->fetchAll();
    foreach ($cats as $c) {
        if ($to === null) {
            q('DELETE FROM {items} WHERE category_id = ? AND family_id = ?', [$c['id'], $fid]);
            continue;
        }
        q('INSERT INTO {categories} (trip_id, family_id, name, kind, icon, sort) VALUES (?,?,?,?,?,?)', [$to, $fid, $c['name'], $c['kind'], $c['icon'], $c['sort']]);
        q('UPDATE {items} SET category_id = ?, family_id = NULL WHERE category_id = ? AND family_id = ?', [(int) db()->lastInsertId(), $c['id'], $fid]);
    }
    q('UPDATE {items} i JOIN {categories} c ON c.id = i.category_id SET i.family_id = NULL WHERE c.trip_id = ? AND i.family_id = ?', [$tripId, $fid]);
}

/**
 * After a family has left: its ticks go, and with only one family left nothing is common any more
 * (nor suddenly visible to a family joining later).
 */
function unmark_common_if_alone(int $tripId): void
{
    if (!q('SELECT 1 FROM {trip_families} WHERE trip_id = ? LIMIT 1', [$tripId])->fetchColumn()) {
        q('UPDATE {categories} SET shared = 0, by_family = 0 WHERE trip_id = ?', [$tripId]);
        q('UPDATE {todos} SET shared = 0 WHERE trip_id = ?', [$tripId]);
    }
    q('DELETE k FROM {item_checks} k JOIN {items} i ON i.id = k.item_id JOIN {categories} c ON c.id = i.category_id JOIN {trips} t ON t.id = c.trip_id
       WHERE t.id = ? AND k.family_id <> t.family_id AND NOT EXISTS (SELECT 1 FROM {trip_families} tf WHERE tf.trip_id = t.id AND tf.family_id = k.family_id)', [$tripId]);
    sync_packed($tripId);
}

/** Entries that moved into trip $to with a leaving family keep their store: it is copied to that trip. */
function take_stores(int $to): void
{
    $used = q('SELECT s.id, s.name FROM {items} i JOIN {categories} c ON c.id = i.category_id JOIN {stores} s ON s.id = i.store_id
               WHERE c.trip_id = ? AND s.trip_id <> ?
               UNION SELECT s.id, s.name FROM {offers} o JOIN {stores} s ON s.id = o.store_id WHERE o.trip_id = ? AND s.trip_id <> ?', [$to, $to, $to, $to])->fetchAll();
    foreach ($used as $s) {
        q('INSERT INTO {stores} (trip_id, name) VALUES (?,?)', [$to, $s['name']]);
        $new = (int) db()->lastInsertId();
        q('UPDATE {items} i JOIN {categories} c ON c.id = i.category_id SET i.store_id = ? WHERE c.trip_id = ? AND i.store_id = ?', [$new, $to, $s['id']]);
        q('UPDATE {offers} SET store_id = ? WHERE trip_id = ? AND store_id = ?', [$new, $to, $s['id']]);
    }
}

/**
 * A family leaves a trip organized by another one. Its packing list, to-dos and documents
 * move into a trip of its own, so nothing is lost; common categories stay, except for its own sections. Returns the id of that trip.
 */
function detach_family_trip(int $tripId, int $fid): int
{
    $t = family_trip($tripId, $fid);
    if (!$t || $t['organizer']) {
        throw new LogicException('Only a participating family can be detached.');
    }
    $t = family_view($t); // its own dates become the dates of its own trip
    $cols = ['name', 'destination', 'start_date', 'end_date', 'stay_days', 'theme', 'house_address', 'checkin_time', ...FAMILY_TRIP_FIELDS];
    q('INSERT INTO {trips} (family_id, ' . implode(', ', $cols) . ') VALUES (?' . str_repeat(', ?', count($cols)) . ')',
        [$fid, ...array_map(fn($c) => $t[$c], $cols)]);
    $new = (int) db()->lastInsertId();
    take_sections($tripId, $fid, $new);
    pass_on_common($tripId, $fid, (int) $t['family_id']);
    foreach (['categories', 'todos', 'documents', 'offers'] as $table) {
        q("UPDATE {{$table}} SET trip_id = ? WHERE trip_id = ? AND family_id = ?", [$new, $tripId, $fid]);
    }
    q('UPDATE {items} i JOIN {categories} c ON c.id = i.category_id SET i.family_id = NULL WHERE c.trip_id = ?', [$new]);
    take_stores($new);
    sync_packed($new);
    q('DELETE FROM {trip_families} WHERE trip_id = ? AND family_id = ?', [$tripId, $fid]);
    unmark_common_if_alone($tripId);
    return $new;
}

/**
 * The organizing family gives up a trip: with other families on board it is handed over to the one that
 * joined first and only the organizer's own lists and documents go; otherwise the trip is deleted.
 * Returns the stored names of the document files to delete once the transaction is committed.
 */
function drop_organized_trip(int $tripId, int $fid): array
{
    $files = array_column(q('SELECT stored_name FROM {documents} WHERE trip_id = ? AND family_id = ?', [$tripId, $fid])->fetchAll(), 'stored_name');
    $next = q('SELECT * FROM {trip_families} WHERE trip_id = ? ORDER BY joined_at, family_id LIMIT 1 FOR UPDATE', [$tripId])->fetch();
    if (!$next) {
        q('DELETE FROM {trips} WHERE id = ? AND family_id = ?', [$tripId, $fid]);
        return $files;
    }
    take_sections($tripId, $fid, null);
    pass_on_common($tripId, $fid, (int) $next['family_id']);
    foreach (['categories', 'todos', 'documents', 'offers'] as $table) {
        q("DELETE FROM {{$table}} WHERE trip_id = ? AND family_id = ?", [$tripId, $fid]);
    }
    q('DELETE FROM {trip_invites} WHERE trip_id = ?', [$tripId]);
    q('DELETE FROM {trip_families} WHERE trip_id = ? AND family_id = ?', [$tripId, $next['family_id']]);
    q('UPDATE {trips} SET family_id = ? WHERE id = ?', [$next['family_id'], $tripId]);
    set_family_trip_fields($tripId, (int) $next['family_id'], $next);
    unmark_common_if_alone($tripId);
    return $files;
}

/** "Julian" (packing list) and "Julian Brand" (account) are the same person within a family. */
function same_person(string $a, string $b): bool
{
    $a = preg_split('/\s+/u', mb_strtolower(trim($a)));
    $b = preg_split('/\s+/u', mb_strtolower(trim($b)));
    return $a === $b || ((count($a) === 1 || count($b) === 1) && $a[0] === $b[0]);
}

/**
 * Everyone from all families of the trip, organizer first: the person lists (id = category id) and the
 * family members without such a list (id = minus user id).
 * $listOf receives user id => category id of the members who do have a list.
 */
function trip_people(int $tripId, ?array &$listOf = null): array
{
    $listOf = [];
    $members = [];
    $by = [];
    foreach (array_column(trip_families($tripId), 'id') as $f) {
        $by[$f] = [];
        $members[$f] = q('SELECT u.id, u.display_name FROM {family_members} m JOIN {users} u ON u.id = m.user_id WHERE m.family_id = ? ORDER BY m.joined_at, u.id', [$f])->fetchAll();
    }
    foreach (q("SELECT id, name, family_id FROM {categories} WHERE trip_id = ? AND kind = 'person' ORDER BY sort, id", [$tripId])->fetchAll() as $c) {
        $f = (int) $c['family_id'];
        if (!isset($by[$f])) continue;
        $by[$f][] = ['id' => (int) $c['id'], 'name' => $c['name'], 'family_id' => $f];
        foreach ($members[$f] as $m) {
            if (!isset($listOf[(int) $m['id']]) && same_person($m['display_name'], $c['name'])) {
                $listOf[(int) $m['id']] = (int) $c['id'];
                break;
            }
        }
    }
    $seen = $listOf; // someone can belong to several families
    foreach ($members as $f => $list) {
        foreach ($list as $m) {
            if (isset($seen[(int) $m['id']])) continue;
            $seen[(int) $m['id']] = true;
            $by[$f][] = ['id' => -(int) $m['id'], 'name' => $m['display_name'], 'family_id' => $f];
        }
    }
    return array_merge(...array_values($by));
}

/** activity id => sorted ids (see trip_people) of those taking part. Activities without an entry are for everyone. */
function activity_people(int $tripId): array
{
    $known = array_flip(array_column(trip_people($tripId, $listOf), 'id'));
    $by = [];
    foreach (q('SELECT ap.activity_id, ap.category_id AS pid FROM {activity_persons} ap JOIN {activities} a ON a.id = ap.activity_id WHERE a.trip_id = ?
                UNION ALL SELECT au.activity_id, -CAST(au.user_id AS SIGNED) FROM {activity_users} au JOIN {activities} a ON a.id = au.activity_id WHERE a.trip_id = ?', [$tripId, $tripId])->fetchAll() as $r) {
        $p = (int) $r['pid'];
        if ($p < 0) $p = $listOf[-$p] ?? $p; // got a packing list in the meantime
        if (isset($known[$p])) $by[(int) $r['activity_id']][$p] = $p;
    }
    return array_map(function ($ids) { sort($ids); return $ids; }, $by);
}

function set_activity_people(int $activityId, array $people): void
{
    q('DELETE FROM {activity_persons} WHERE activity_id = ?', [$activityId]);
    q('DELETE FROM {activity_users} WHERE activity_id = ?', [$activityId]);
    foreach ($people as $p) {
        if ($p > 0) q('INSERT INTO {activity_persons} (activity_id, category_id) VALUES (?,?)', [$activityId, $p]);
        else q('INSERT INTO {activity_users} (activity_id, user_id) VALUES (?,?)', [$activityId, -$p]);
    }
}

/** meal id => sorted ids (see trip_people) of those taking part. Meals without an entry are for everyone. */
function meal_people(int $tripId): array
{
    $known = array_flip(array_column(trip_people($tripId, $listOf), 'id'));
    $by = [];
    foreach (q('SELECT mp.meal_id, mp.category_id AS pid FROM {meal_persons} mp JOIN {meals} m ON m.id = mp.meal_id WHERE m.trip_id = ?
                UNION ALL SELECT mu.meal_id, -CAST(mu.user_id AS SIGNED) FROM {meal_users} mu JOIN {meals} m ON m.id = mu.meal_id WHERE m.trip_id = ?', [$tripId, $tripId])->fetchAll() as $r) {
        $p = (int) $r['pid'];
        if ($p < 0) $p = $listOf[-$p] ?? $p; // got a packing list in the meantime
        if (isset($known[$p])) $by[(int) $r['meal_id']][$p] = $p;
    }
    return array_map(function ($ids) { sort($ids); return $ids; }, $by);
}

function set_meal_people(int $mealId, array $people): void
{
    q('DELETE FROM {meal_persons} WHERE meal_id = ?', [$mealId]);
    q('DELETE FROM {meal_users} WHERE meal_id = ?', [$mealId]);
    foreach ($people as $p) {
        if ($p > 0) q('INSERT INTO {meal_persons} (meal_id, category_id) VALUES (?,?)', [$mealId, $p]);
        else q('INSERT INTO {meal_users} (meal_id, user_id) VALUES (?,?)', [$mealId, -$p]);
    }
}

/** Own entry types ("Art") of a trip for the day plan, as [{id, name, icon, color}]. */
function trip_kinds(int $tripId): array
{
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'icon' => $r['icon'], 'color' => $r['color']],
        q('SELECT id, name, icon, color FROM {activity_kinds} WHERE trip_id = ? ORDER BY sort, id', [$tripId])->fetchAll());
}

/** Valid "kind" strings for an activity of a trip: the built-in keys plus "cat:<id>" of its own categories. */
function valid_kinds(int $tripId, array $builtin): array
{
    return array_merge($builtin, array_map(fn($k) => 'cat:' . $k['id'], trip_kinds($tripId)));
}

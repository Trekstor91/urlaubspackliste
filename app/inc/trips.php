<?php
declare(strict_types=1);

/*
 * Trips shared by several families.
 *
 * trips.family_id is the organizing family; every further family has a row in {trip_families}.
 *   Shared:     name, dates, destination, accommodation, meals, shopping at the destination, stores, activities,
 *               to-dos marked as common (todos.shared) and
 *               packing categories marked as common (categories.shared; family_id = who may unmark or delete them). With
 *               categories.by_family they have a section per family (items.family_id, NULL = for everyone).
 *   Per family: packing list (categories.family_id), to-dos (todos.family_id), documents (documents.family_id)
 *               and the fields below (the organizer's are stored in {trips}, the others' in {trip_families}).
 */
const FAMILY_TRIP_FIELDS = ['home_address', 'departure_time', 'arrive_by', 'persons_closed',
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
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'organizer' => (bool) $r['organizer']],
        q('SELECT f.id, f.name, 1 AS organizer, NULL AS joined_at FROM {trips} t JOIN {families} f ON f.id = t.family_id WHERE t.id = ?
           UNION ALL
           SELECT f.id, f.name, 0, tf.joined_at FROM {trip_families} tf JOIN {families} f ON f.id = tf.family_id WHERE tf.trip_id = ?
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

/** With only one family left nothing is common any more (nor suddenly visible to a family joining later). */
function unmark_common_if_alone(int $tripId): void
{
    if (!q('SELECT 1 FROM {trip_families} WHERE trip_id = ? LIMIT 1', [$tripId])->fetchColumn()) {
        q('UPDATE {categories} SET shared = 0, by_family = 0 WHERE trip_id = ?', [$tripId]);
        q('UPDATE {todos} SET shared = 0 WHERE trip_id = ?', [$tripId]);
    }
}

/** Entries that moved into trip $to with a leaving family keep their store: it is copied to that trip. */
function take_stores(int $to): void
{
    $used = q('SELECT DISTINCT s.id, s.name FROM {items} i JOIN {categories} c ON c.id = i.category_id JOIN {stores} s ON s.id = i.store_id
               WHERE c.trip_id = ? AND s.trip_id <> ?', [$to, $to])->fetchAll();
    foreach ($used as $s) {
        q('INSERT INTO {stores} (trip_id, name) VALUES (?,?)', [$to, $s['name']]);
        q('UPDATE {items} i JOIN {categories} c ON c.id = i.category_id SET i.store_id = ? WHERE c.trip_id = ? AND i.store_id = ?', [(int) db()->lastInsertId(), $to, $s['id']]);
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
    $cols = ['name', 'destination', 'start_date', 'end_date', 'stay_days', 'theme', 'house_address', 'checkin_time', ...FAMILY_TRIP_FIELDS];
    q('INSERT INTO {trips} (family_id, ' . implode(', ', $cols) . ') VALUES (?' . str_repeat(', ?', count($cols)) . ')',
        [$fid, ...array_map(fn($c) => $t[$c], $cols)]);
    $new = (int) db()->lastInsertId();
    take_sections($tripId, $fid, $new);
    pass_on_common($tripId, $fid, (int) $t['family_id']);
    foreach (['categories', 'todos', 'documents'] as $table) {
        q("UPDATE {{$table}} SET trip_id = ? WHERE trip_id = ? AND family_id = ?", [$new, $tripId, $fid]);
    }
    q('UPDATE {items} i JOIN {categories} c ON c.id = i.category_id SET i.family_id = NULL WHERE c.trip_id = ?', [$new]);
    take_stores($new);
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
    foreach (['categories', 'todos', 'documents'] as $table) {
        q("DELETE FROM {{$table}} WHERE trip_id = ? AND family_id = ?", [$tripId, $fid]);
    }
    q('DELETE FROM {trip_invites} WHERE trip_id = ?', [$tripId]);
    q('DELETE FROM {trip_families} WHERE trip_id = ? AND family_id = ?', [$tripId, $next['family_id']]);
    q('UPDATE {trips} SET family_id = ? WHERE id = ?', [$next['family_id'], $tripId]);
    set_family_trip_fields($tripId, (int) $next['family_id'], $next);
    unmark_common_if_alone($tripId);
    return $files;
}

/** Everyone travelling along (the person lists of all families of the trip, organizer first). */
function trip_people(int $tripId): array
{
    $order = array_flip(array_column(trip_families($tripId), 'id'));
    $people = array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'family_id' => (int) $r['family_id']],
        q("SELECT id, name, family_id FROM {categories} WHERE trip_id = ? AND kind = 'person' ORDER BY sort, id", [$tripId])->fetchAll());
    $people = array_values(array_filter($people, fn($p) => isset($order[$p['family_id']])));
    usort($people, fn($a, $b) => $order[$a['family_id']] <=> $order[$b['family_id']]); // stable
    return $people;
}

/** activity id => ids of the people taking part. Activities without an entry are for everyone. */
function activity_people(int $tripId): array
{
    $by = [];
    foreach (q("SELECT ap.activity_id, ap.category_id FROM {activity_persons} ap JOIN {activities} a ON a.id = ap.activity_id JOIN {categories} c ON c.id = ap.category_id AND c.trip_id = a.trip_id
                WHERE a.trip_id = ? AND c.kind = 'person' ORDER BY ap.category_id", [$tripId])->fetchAll() as $r) {
        $by[(int) $r['activity_id']][] = (int) $r['category_id'];
    }
    return $by;
}

function set_activity_people(int $activityId, array $people): void
{
    q('DELETE FROM {activity_persons} WHERE activity_id = ?', [$activityId]);
    foreach ($people as $c) q('INSERT INTO {activity_persons} (activity_id, category_id) VALUES (?,?)', [$activityId, $c]);
}

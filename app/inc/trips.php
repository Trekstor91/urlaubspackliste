<?php
declare(strict_types=1);

/*
 * Trips shared by several families.
 *
 * trips.family_id is the organizing family; every further family has a row in {trip_families}.
 *   Shared:     name, dates, destination, accommodation, meals, common shopping lists, activities and
 *               packing categories marked as common (categories.shared; family_id = who may unmark or delete them).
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

/** Common categories stay with the trip: they pass from a leaving family to another one. */
function pass_on_common_categories(int $tripId, int $from, int $to): void
{
    q('UPDATE {categories} SET family_id = ? WHERE trip_id = ? AND family_id = ? AND shared = 1', [$to, $tripId, $from]);
}

/** With only one family left nothing is common any more (nor suddenly visible to a family joining later). */
function unmark_common_if_alone(int $tripId): void
{
    if (!q('SELECT 1 FROM {trip_families} WHERE trip_id = ? LIMIT 1', [$tripId])->fetchColumn()) {
        q('UPDATE {categories} SET shared = 0 WHERE trip_id = ?', [$tripId]);
    }
}

/**
 * A family leaves a trip organized by another one. Its packing list, to-dos and documents
 * move into a trip of its own, so nothing is lost; common categories stay. Returns the id of that trip.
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
    pass_on_common_categories($tripId, $fid, (int) $t['family_id']);
    foreach (['categories', 'todos', 'documents'] as $table) {
        q("UPDATE {{$table}} SET trip_id = ? WHERE trip_id = ? AND family_id = ?", [$new, $tripId, $fid]);
    }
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
    pass_on_common_categories($tripId, $fid, (int) $next['family_id']);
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

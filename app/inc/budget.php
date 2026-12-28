<?php
declare(strict_types=1);

/*
 * Budget of a trip: who bought what, when and for how much. Common to all families of the trip.
 *
 *   mode 'split'  every family records what it paid; the total is divided by the shares (trips.budget_shares, default 1 each).
 *                 Payments between families that settle the balance are entries of kind 'settlement'.
 *   mode 'kitty'  families pay into a common kitty (kind 'deposit'), every expense is paid back from it at once.
 *
 * Money is often paid back rounded: 'refunded' is what was really handed over (NULL = exactly the amount). The kitty goes down
 * by it; a settlement clears its full amount all the same, so that no cents stay open.
 *
 * Entries keep the id and name of their family without a foreign key: if a family leaves the trip, what it paid must
 * stay in the calculation. All amounts are calculated in cents.
 */
const BUDGET_MODES = ['split', 'kitty'];

/** Divides $total cents by weights (id => weight) without losing a cent. */
function budget_divide(int $total, array $weights): array
{
    if (!$weights) return [];
    $sum = array_sum($weights);
    if ($sum <= 0) {
        $weights = array_map(fn() => 1, $weights);
        $sum = count($weights);
    }
    $out = $rest = [];
    foreach ($weights as $id => $w) {
        $out[$id] = intdiv($total * $w, $sum);
        $rest[$id] = ($total * $w) % $sum;
    }
    arsort($rest);
    $missing = $total - array_sum($out);
    foreach (array_keys($rest) as $id) {
        if ($missing-- <= 0) break;
        $out[$id]++;
    }
    return $out;
}

/** Payments that settle the balances (id => cents, sum 0; negative = owes): [[from, to, cents], …]. */
function budget_transfers(array $balances): array
{
    $list = [];
    while (true) {
        arsort($balances);
        $to = array_key_first($balances);
        $from = array_key_last($balances);
        if ($to === null || $balances[$to] <= 0 || $balances[$from] >= 0) return $list;
        $c = min($balances[$to], -$balances[$from]);
        $list[] = [$from, $to, $c];
        $balances[$to] -= $c;
        $balances[$from] += $c;
    }
}

function budget_cents(string $amount): int
{
    return (int) round((float) $amount * 100);
}

/** Everything the budget tab shows, as seen by family $fid. */
function budget_for(int $tripId, int $fid): array
{
    $t = q('SELECT family_id, budget_mode, budget_shares FROM {trips} WHERE id = ?', [$tripId])->fetch();
    $mode = $t['budget_mode'];
    $weights = json_decode((string) $t['budget_shares'], true) ?: [];
    $rows = q('SELECT * FROM {budget_entries} WHERE trip_id = ? ORDER BY spent_on DESC, id DESC', [$tripId])->fetchAll();

    $fams = [];
    foreach (trip_families($tripId) as $f) {
        $fams[$f['id']] = ['id' => $f['id'], 'name' => $f['name'], 'gone' => false];
    }
    $onBoard = $fams;
    $used = ['expense', $mode === 'kitty' ? 'deposit' : 'settlement'];
    $rows = array_values(array_filter($rows, fn($r) => in_array($r['kind'], $used, true)));
    foreach ($rows as $r) {
        foreach (['family', 'to_family'] as $k) {
            $id = (int) $r[$k . '_id'];
            if ($id) $fams[$id] ??= ['id' => $id, 'name' => $r[$k . '_name'], 'gone' => true];
        }
    }

    $zero = array_map(fn() => 0, $fams);
    $paid = $deposit = $settled = $zero;
    $entries = [];
    $refunded = 0;
    foreach ($rows as $r) {
        $c = budget_cents($r['amount']);
        $f = (int) $r['family_id'];
        $to = (int) $r['to_family_id'];
        $back = $r['refunded'] === null ? null : budget_cents($r['refunded']);
        if ($r['kind'] === 'expense') {
            $paid[$f] += $c;
            $refunded += $back ?? $c;
        }
        elseif ($r['kind'] === 'deposit') $deposit[$f] += $c;
        else {
            $settled[$f] += $c;
            $settled[$to] -= $c;
        }
        $entries[] = ['id' => (int) $r['id'], 'kind' => $r['kind'], 'family_id' => $f, 'to_family_id' => $to ?: null, 'person' => $r['person'],
            'spent_on' => $r['spent_on'], 'text' => $r['text'], 'amount' => $c / 100, 'refunded' => $back === null ? null : $back / 100,
            'own' => budget_may_edit($r, $fid, (int) $t['family_id'] === $fid, $onBoard)];
    }

    $total = array_sum($paid);
    $w = [];
    foreach ($fams as $id => $_) $w[$id] = (int) round(($weights[$id] ?? 1) * 100);
    $share = budget_divide($total, $w);
    $balance = [];
    foreach ($fams as $id => $_) $balance[$id] = $paid[$id] - $share[$id] + $settled[$id];
    $in = array_sum($deposit);

    return [
        'mode' => $mode,
        'total' => $total / 100,
        'families' => array_values(array_map(fn($f) => $f + [
            'weight' => $w[$f['id']] / 100, 'paid' => $paid[$f['id']] / 100, 'share' => $share[$f['id']] / 100,
            'balance' => $balance[$f['id']] / 100, 'deposit' => $deposit[$f['id']] / 100,
        ], $fams)),
        'transfers' => $mode === 'split' ? array_map(fn($x) => ['from' => $x[0], 'to' => $x[1], 'amount' => $x[2] / 100], budget_transfers($balance)) : [],
        'deposits' => $in / 100,
        'refunded' => $refunded / 100,
        'kitty' => ($in - $refunded) / 100,
        'entries' => $entries,
    ];
}

/** A family changes its own entries (a settlement: both sides); the organizer also those of families no longer on board. */
function budget_may_edit(array $row, int $fid, bool $organizer, array $onBoard): bool
{
    if ((int) $row['family_id'] === $fid || (int) $row['to_family_id'] === $fid) return true;
    return $organizer && !isset($onBoard[(int) $row['family_id']]);
}

/** Amount such as "23,5", "1.500,50", "1.500" or "12.99". */
function budget_amount_in(array $in, string $key, bool $zero = false): string
{
    $v = preg_replace('/\s|€/u', '', (string) ($in[$key] ?? ''));
    if (preg_match('/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/', $v)) $v = str_replace('.', '', $v); // thousands separators
    if (!preg_match('/^\d{1,6}([.,]\d{1,2})?$/', $v)) throw new ApiError('Bitte den Betrag so eingeben: 23,50');
    $v = str_replace(',', '.', $v);
    if (!$zero && budget_cents($v) <= 0) throw new ApiError('Der Betrag muss größer als 0 sein.');
    return $v;
}

/** What was really paid back, or null if it is exactly $amount (or the field is empty). */
function budget_refund_in(array $in, string $key, string $amount): ?string
{
    if (trim((string) ($in[$key] ?? '')) === '') return null;
    $v = budget_amount_in($in, $key, true);
    return budget_cents($v) === budget_cents($amount) ? null : $v;
}

/** An entry the family may change (404/403 otherwise). */
function budget_entry(int $id, int $fid): array
{
    $r = q('SELECT * FROM {budget_entries} WHERE id = ?', [$id])->fetch();
    $t = $r ? family_trip((int) $r['trip_id'], $fid) : null;
    if (!$t) throw new ApiError('Diesen Eintrag gibt es nicht (mehr).', 404);
    if (!budget_may_edit($r, $fid, $t['organizer'], array_column(trip_families((int) $r['trip_id']), null, 'id'))) {
        throw new ApiError('Das kann nur die Familie ändern, die den Eintrag gemacht hat.', 403);
    }
    return $r;
}

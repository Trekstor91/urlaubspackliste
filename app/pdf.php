<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/calc.php';
require __DIR__ . '/inc/docs.php';
require __DIR__ . '/lib/fpdf/fpdf.php';

/*
 * PDF export of a packing list, the shopping lists or the budget.
 *   pdf.php?trip=ID[&filter=open][&docs=1][&todos=1][&plan=1][&mode=shopping[&group=dept|store]][&download=1]
 *   pdf.php?trip=ID&mode=budget[&download=1]   the budget as a till receipt, see inc/receipt.php
 */

require_login();
$vaultOpen = vault_unlocked();
session_write_close();

$tripId = (int) ($_GET['trip'] ?? 0);
$onlyOpen = ($_GET['filter'] ?? '') === 'open';
$withDocs = !empty($_GET['docs']);
$withTodos = !empty($_GET['todos']);
$withPlan = !empty($_GET['plan']);
$shopping = ($_GET['mode'] ?? '') === 'shopping';

$fid = (int) current_family_id();
$trip = family_trip($tripId, $fid);
if (!$trip) {
    http_response_code(404);
    exit('Urlaub nicht gefunden.');
}
if (($_GET['mode'] ?? '') === 'budget') {
    require __DIR__ . '/inc/budget.php';
    require __DIR__ . '/inc/receipt.php';
    budget_receipt($trip, budget_for($tripId, $fid))->Output(!empty($_GET['download']) ? 'D' : 'I', pdf_file_name('Kassenzettel-' . $trip['name'], 'Kassenzettel'));
    exit;
}
$common = $trip; // the day plan covers the common dates, everything else the family's own ones
$trip = family_view($trip);
$cats = q("SELECT * FROM {categories} WHERE trip_id = ? AND (family_id = ? OR shared = 1) ORDER BY (kind = 'thing'), sort, id", [$tripId, $fid])->fetchAll();
foreach ($cats as &$c) if ($c['shared']) $c['name'] .= ' (gemeinsam)';
unset($c);
$itemsByCat = [];
// packed = ticked by this family; done = nothing left to do, for entries for everyone only once all families have ticked them
$checks = trip_checks($tripId);
$famIds = array_column(trip_families($tripId), 'id');
foreach (q('SELECT i.*, ' . FOR_ALL_SQL . ' AS for_all, ' . packed_sql($fid) . ' AS packed FROM {items} i JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = ? AND (c.family_id = ? OR c.shared = 1) ORDER BY i.sort, i.id', [$tripId, $fid])->fetchAll() as $i) {
    $i['ticks'] = count(array_intersect($famIds, $checks[(int) $i['id']] ?? []));
    $i['done'] = $i['for_all'] ? $i['ticks'] === count($famIds) : (bool) $i['packed'];
    $itemsByCat[(int) $i['category_id']][] = $i;
}
// Common categories with a section per family: everyone's things first, then the own family, then the others.
$families = array_column(trip_families($tripId), 'name', 'id');
foreach ($cats as $c) {
    $list = $itemsByCat[(int) $c['id']] ?? [];
    if (!$c['shared'] || !$c['by_family'] || !$list) continue;
    $sorted = [];
    foreach (array_unique([0, $fid, ...array_keys($families)]) as $sec) {
        foreach ($list as $i) {
            if ((int) $i['family_id'] === $sec) $sorted[] = ['section' => $sec ? $families[$sec] : 'Für alle', 'mine' => !$sec || $sec === $fid] + $i;
        }
    }
    $itemsByCat[(int) $c['id']] = $sorted;
}
$detailsByItem = [];
foreach (q('SELECT d.* FROM {item_details} d JOIN {items} i ON i.id = d.item_id JOIN {categories} c ON c.id = i.category_id WHERE c.trip_id = ? AND (c.family_id = ? OR c.shared = 1) ORDER BY d.sort, d.id', [$tripId, $fid])->fetchAll() as $d) {
    $detailsByItem[(int) $d['item_id']][] = $d;
}
$days = trip_days($trip);

const THEME_RGB = [
    'ocean' => [[10, 70, 130], [40, 170, 200]],
    'winter' => [[45, 70, 130], [160, 190, 235]],
    'sea' => [[20, 110, 150], [120, 200, 210]],
    'snow' => [[70, 100, 150], [190, 210, 235]],
    'sun' => [[215, 100, 35], [250, 200, 90]],
    'forest' => [[40, 110, 75], [150, 195, 120]],
    'city' => [[75, 65, 115], [200, 110, 160]],
    'dusk' => [[170, 55, 105], [245, 160, 90]],
];
[$c1, $c2] = THEME_RGB[$trip['theme']] ?? THEME_RGB['sea'];

function tx(?string $s): string
{
    $s = (string) $s;
    $out = @iconv('UTF-8', 'windows-1252//TRANSLIT', $s);
    return $out === false ? mb_convert_encoding($s, 'Windows-1252', 'UTF-8') : $out;
}

function pdf_file_name(string $title, string $fallback): string
{
    return trim(preg_replace('/[^A-Za-z0-9_-]+/', '-', iconv('UTF-8', 'ASCII//TRANSLIT', $title) ?: $fallback), '-') . '.pdf';
}

final class PacklistePdf extends FPDF
{
    public string $footerText = '';

    public function Footer(): void
    {
        $this->SetY(-12);
        $this->SetFont('Helvetica', '', 7.5);
        $this->SetTextColor(130, 130, 130);
        $this->Cell(0, 5, tx($this->footerText), 0, 0, 'L');
        $this->Cell(0, 5, tx('Seite ' . $this->PageNo() . ' von {nb}'), 0, 0, 'R');
    }

    /** Word-wrap a string into lines that fit $w mm with the current font. */
    public function wrap(string $text, float $w): array
    {
        $lines = [];
        foreach (preg_split('/\R/', $text) as $para) {
            $line = '';
            foreach (preg_split('/\s+/', trim($para)) as $word) {
                $try = $line === '' ? $word : "$line $word";
                if ($this->GetStringWidth($try) <= $w) {
                    $line = $try;
                    continue;
                }
                if ($line !== '') {
                    $lines[] = $line;
                }
                // hard-break very long words
                while ($this->GetStringWidth($word) > $w && mb_strlen($word) > 1) {
                    $cut = mb_strlen($word);
                    while ($cut > 1 && $this->GetStringWidth(mb_substr($word, 0, $cut)) > $w) $cut--;
                    $lines[] = mb_substr($word, 0, $cut);
                    $word = mb_substr($word, $cut);
                }
                $line = $word;
            }
            $lines[] = $line;
        }
        return $lines;
    }

    public function checkbox(float $x, float $y, float $s, bool $checked, array $rgb): void
    {
        $this->SetLineWidth(0.3);
        if ($checked) {
            $this->SetFillColor(...$rgb);
            $this->SetDrawColor(...$rgb);
            $this->RoundedRect($x, $y, $s, $s, $s * 0.18, 'DF');
            $this->SetDrawColor(255, 255, 255);
            $this->SetLineWidth(0.45);
            $this->Line($x + $s * 0.22, $y + $s * 0.52, $x + $s * 0.42, $y + $s * 0.72);
            $this->Line($x + $s * 0.42, $y + $s * 0.72, $x + $s * 0.8, $y + $s * 0.3);
        } else {
            $this->SetDrawColor(150, 150, 150);
            $this->RoundedRect($x, $y, $s, $s, $s * 0.18, 'D');
        }
    }

    public function RoundedRect(float $x, float $y, float $w, float $h, float $r, string $style = ''): void
    {
        $k = $this->k;
        $hp = $this->h;
        $op = $style === 'F' ? 'f' : ($style === 'FD' || $style === 'DF' ? 'B' : 'S');
        $arc = 4 / 3 * (M_SQRT2 - 1);
        $this->_out(sprintf('%.2F %.2F m', ($x + $r) * $k, ($hp - $y) * $k));
        $xc = $x + $w - $r; $yc = $y + $r;
        $this->_out(sprintf('%.2F %.2F l', $xc * $k, ($hp - $y) * $k));
        $this->arc($xc + $r * $arc, $yc - $r, $xc + $r, $yc - $r * $arc, $xc + $r, $yc);
        $xc = $x + $w - $r; $yc = $y + $h - $r;
        $this->_out(sprintf('%.2F %.2F l', ($x + $w) * $k, ($hp - $yc) * $k));
        $this->arc($xc + $r, $yc + $r * $arc, $xc + $r * $arc, $yc + $r, $xc, $yc + $r);
        $xc = $x + $r; $yc = $y + $h - $r;
        $this->_out(sprintf('%.2F %.2F l', $xc * $k, ($hp - ($y + $h)) * $k));
        $this->arc($xc - $r * $arc, $yc + $r, $xc - $r, $yc + $r * $arc, $xc - $r, $yc);
        $xc = $x + $r; $yc = $y + $r;
        $this->_out(sprintf('%.2F %.2F l', $x * $k, ($hp - $yc) * $k));
        $this->arc($xc - $r, $yc - $r * $arc, $xc - $r * $arc, $yc - $r, $xc, $yc - $r);
        $this->_out($op);
    }

    private function arc(float $x1, float $y1, float $x2, float $y2, float $x3, float $y3): void
    {
        $h = $this->h;
        $this->_out(sprintf('%.2F %.2F %.2F %.2F %.2F %.2F c', $x1 * $this->k, ($h - $y1) * $this->k, $x2 * $this->k, ($h - $y2) * $this->k, $x3 * $this->k, ($h - $y3) * $this->k));
    }
}

$pdf = new PacklistePdf('P', 'mm', 'A4');
$pdf->SetTitle(tx('Packliste – ' . $trip['name']), false);
$pdf->SetAuthor('Packliste');
$pdf->AliasNbPages();
$pdf->SetMargins(14, 14, 14);
$pdf->SetAutoPageBreak(false);
$pdf->footerText = ($shopping ? 'Einkaufsliste · ' : 'Packliste · ') . $trip['name'] . ' · erstellt am ' . date('d.m.Y H:i') . ($onlyOpen && !$shopping ? ' · nur offene Einträge' : '');
$pdf->AddPage();

$M = 14.0;
$W = 210 - 2 * $M;
$dateFmt = fn(?string $d) => $d ? (new DateTimeImmutable($d))->format('d.m.Y') : '–';
$wd = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

// ---------- Header band ----------
$bandH = 34.0;
$steps = 40;
for ($i = 0; $i < $steps; $i++) {
    $t = $i / ($steps - 1);
    $pdf->SetFillColor((int) ($c1[0] + ($c2[0] - $c1[0]) * $t), (int) ($c1[1] + ($c2[1] - $c1[1]) * $t), (int) ($c1[2] + ($c2[2] - $c1[2]) * $t));
    $pdf->Rect($W / $steps * $i + $M, $M, $W / $steps + 0.2, $bandH, 'F');
}
$pdf->SetTextColor(255, 255, 255);
$pdf->SetXY($M + 7, $M + 6);
$pdf->SetFont('Helvetica', 'B', 22);
$pdf->Cell($W - 14, 10, tx(($shopping ? 'Einkaufsliste: ' : '') . $trip['name']), 0, 2);
$pdf->SetFont('Helvetica', '', 10.5);
$sub = array_filter([
    $trip['destination'],
    ($trip['start_date'] || $trip['end_date']) ? $dateFmt($trip['start_date']) . ' – ' . $dateFmt($trip['end_date']) : null,
    $days ? $days . ' Tage vor Ort' : null,
]);
$pdf->Cell($W - 14, 6, tx(implode('   ·   ', $sub)), 0, 2);

// progress text
$total = 0; $packed = 0;
foreach ($itemsByCat as $list) foreach ($list as $i) if ($i['mine'] ?? true) { $total++; $packed += (int) $i['packed']; }
$pdf->SetFont('Helvetica', 'B', 10);
$pdf->SetXY($M + 7, $M + $bandH - 9);
$toBuy = 0;
foreach ($itemsByCat as $list) foreach ($list as $i) if ($i['mine'] ?? true) $toBuy += (int) $i['to_buy'];
$pdf->Cell($W - 14, 5, tx($shopping ? ($toBuy === 1 ? '1 Sache zu kaufen' : "$toBuy Sachen zu kaufen") : "$packed von $total gepackt"), 0, 0, 'R');

$y = $M + $bandH + 5;

// ---------- Travel info ----------
$info = [];
if ($trip['house_address']) $info[] = ['Unterkunft', $trip['house_address']];
if ($trip['departure_time'] && $trip['start_date']) {
    $dep = new DateTimeImmutable($trip['start_date'] . ' ' . $trip['departure_time']);
    $info[] = ['Abfahrt', $wd[(int) $dep->format('w')] . ', ' . $dep->format('d.m. H:i') . ' Uhr'];
}
if ($trip['route_duration_s']) {
    $dur = (int) $trip['route_duration_s'];
    $info[] = ['Fahrzeit', fmt_duration($dur) . ' (' . number_format($trip['route_distance_m'] / 1000, 0, ',', '.') . ' km, ohne Verkehr)'];
    if (isset($dep)) {
        $arr = $dep->modify('+' . $dur . ' seconds');
        $arrB = $arr->modify('+' . break_minutes($dur) . ' minutes');
        $info[] = ['Ankunft ca.', $arr->format('H:i') . ' Uhr' . (break_minutes($dur) ? ', mit Pausen ' . $arrB->format('H:i') . ' Uhr' : '')];
    }
}
if ($trip['checkin_time']) $info[] = ['Check-in ab', substr($trip['checkin_time'], 0, 5) . ' Uhr'];
if ($trip['key_pickup']) $info[] = ['Schlüssel abholen', $trip['key_pickup'] . ($trip['key_pickup_note'] ? ' – ' . $trip['key_pickup_note'] : '')];
elseif ($trip['key_pickup_note']) $info[] = ['Schlüssel', $trip['key_pickup_note']];
$others = array_filter(trip_families($tripId), fn($f) => $f['id'] !== $fid);
if ($others) $info[] = ['Mit dabei', implode(', ', array_column($others, 'name'))];
if ($info && !$shopping) {
    $pdf->SetFillColor(246, 243, 236);
    $rows = (int) ceil(count($info) / 2);
    $boxH = 4 + $rows * 6.2;
    $pdf->Rect($M, $y, $W, $boxH, 'F');
    foreach ($info as $n => [$label, $val]) {
        $cx = $M + 5 + ($n % 2) * ($W / 2);
        $cy = $y + 3 + intdiv($n, 2) * 6.2;
        $pdf->SetXY($cx, $cy);
        $pdf->SetFont('Helvetica', 'B', 7.5);
        $pdf->SetTextColor(110, 110, 110);
        $pdf->Cell(22, 5, tx(mb_strtoupper($label)), 0, 0);
        $pdf->SetFont('Helvetica', '', 9.5);
        $pdf->SetTextColor(30, 40, 50);
        $val = tx($val);
        while ($pdf->GetStringWidth($val) > $W / 2 - 30 && strlen($val) > 3) $val = substr($val, 0, -2);
        $pdf->Cell($W / 2 - 28, 5, $val, 0, 0);
    }
    $y += $boxH + 4;
}
if ($trip['notes'] && !$shopping) {
    $pdf->SetFont('Helvetica', 'I', 9);
    $pdf->SetTextColor(80, 80, 80);
    foreach ($pdf->wrap(tx($trip['notes']), $W) as $line) {
        $pdf->SetXY($M, $y);
        $pdf->Cell($W, 4.6, $line);
        $y += 4.6;
    }
    $y += 3;
}

// ---------- Two-column flow ----------
$gap = 8.0;
$colW = ($W - $gap) / 2;
$col = 0;
$top = $y;
$bottom = 297 - 18;
$colX = function () use (&$col, $M, $colW, $gap): float { return $M + $col * ($colW + $gap); };
$ensure = function (float $h) use (&$y, &$col, &$top, $bottom, $pdf, $M) {
    if ($y + $h <= $bottom) return;
    if ($col === 0) { $col = 1; $y = $top; return; }
    $pdf->AddPage();
    $col = 0; $top = $M; $y = $M;
};

$lineH = 5.2;
$storeNames = array_column(stores_for($tripId), 'name', 'id');
// Store and offer below an entry of the shopping lists
$purchaseLine = function (array $r, bool $withStore = true) use (&$y, $pdf, $ensure, $colX, $colW, $storeNames): void {
    $text = implode(' · ', array_filter([$withStore ? $storeNames[$r['store_id']] ?? '' : '', offer_text($r)]));
    if ($text === '') return;
    $pdf->SetFont('Helvetica', '', 7.5);
    $pdf->SetTextColor(130, 130, 130);
    foreach ($pdf->wrap(tx($text), $colW - 7) as $ln) {
        $ensure(3.8);
        $pdf->SetXY($colX() + 6, $y - 0.8);
        $pdf->Cell($colW - 6, 3.8, $ln);
        $y += 3.4;
    }
};
foreach ($cats as $c) {
    $items = $itemsByCat[(int) $c['id']] ?? [];
    if ($shopping) $items = array_values(array_filter($items, fn($i) => (int) $i['to_buy'] === 1 && ($i['mine'] ?? true)));
    elseif ($onlyOpen) $items = array_values(array_filter($items, fn($i) => !$i['done']));
    if (!$items && ($onlyOpen || $shopping)) continue;
    $cp = count(array_filter($itemsByCat[(int) $c['id']] ?? [], fn($i) => $i['done']));
    $ct = count($itemsByCat[(int) $c['id']] ?? []);

    $ensure(9 + $lineH);
    $x = $colX();
    $pdf->SetFillColor(...$c1);
    $pdf->RoundedRect($x, $y + 1.2, 2.2, 5, 0.6, 'F');
    $pdf->SetXY($x + 4.5, $y);
    $pdf->SetTextColor(25, 35, 45);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->Cell($colW - 25, 7.4, tx($c['name'] . ($c['kind'] === 'person' ? '' : '')), 0, 0);
    $pdf->SetFont('Helvetica', '', 8.5);
    $pdf->SetTextColor(120, 120, 120);
    $pdf->Cell(20.5, 7.4, $shopping ? '' : tx("$cp/$ct"), 0, 0, 'R');
    $y += 8;
    $pdf->SetDrawColor(220, 215, 205);
    $pdf->SetLineWidth(0.2);
    $pdf->Line($x, $y, $x + $colW, $y);
    $y += 1.2;

    if (!$items) {
        $pdf->SetFont('Helvetica', 'I', 9);
        $pdf->SetXY($x, $y);
        $pdf->Cell($colW, $lineH, tx('Keine Einträge'));
        $y += $lineH + 4;
        continue;
    }

    $section = null;
    foreach ($items as $i) {
        if (isset($i['section']) && $i['section'] !== $section) {
            $section = $i['section'];
            $ensure(6 + $lineH);
            $pdf->SetXY($colX(), $y + 1);
            $pdf->SetFont('Helvetica', 'B', 8);
            $pdf->SetTextColor(120, 120, 120);
            $pdf->Cell($colW, 4.5, tx(mb_strtoupper($section)));
            $y += 6;
        }
        $qty = item_qty($i, $days);
        $pdf->SetFont('Helvetica', 'B', 9);
        $qtyText = $qty !== '' ? tx($qty . (ctype_digit($qty) ? '×' : '')) : '';
        $qtyW = $qtyText !== '' ? $pdf->GetStringWidth($qtyText) + 2 : 0;
        $pdf->SetFont('Helvetica', '', 10);
        $nameLines = $pdf->wrap(tx($i['name']), $colW - 7 - $qtyW);
        $ensure(count($nameLines) * $lineH);
        $x = $colX();
        $pdf->checkbox($x, $y + 1, 3.4, (bool) $i['packed'], $c1);
        $pdf->SetTextColor(...($i['done'] ? [140, 140, 140] : [25, 35, 45]));
        foreach ($nameLines as $n => $ln) {
            $pdf->SetXY($x + 6, $y);
            $pdf->Cell($colW - 6 - $qtyW, $lineH, $ln);
            if ($n === 0 && $qtyText !== '') {
                $pdf->SetFont('Helvetica', 'B', 9);
                $pdf->SetTextColor(...$c1);
                $pdf->Cell($qtyW, $lineH, $qtyText, 0, 0, 'R');
                $pdf->SetFont('Helvetica', '', 10);
                $pdf->SetTextColor(...($i['done'] ? [140, 140, 140] : [25, 35, 45]));
            }
            $y += $lineH;
        }
        $showTicks = !$shopping && $i['for_all'] && count($famIds) > 1;
        if (!empty($i['per_day']) || (int) $i['extra'] > 0 || $showTicks) {
            $hint = [];
            if ($showTicks) $hint[] = $i['ticks'] . ' von ' . count($famIds) . ' Familien abgehakt';
            if (!empty($i['per_day'])) $hint[] = (trim((string) $i['quantity']) ?: '1') . ' pro Tag' . ($days ? " × $days Tage" : '');
            if ((int) $i['extra'] > 0) $hint[] = '+' . (int) $i['extra'] . ' zur Sicherheit';
            $pdf->SetFont('Helvetica', '', 7.5);
            $pdf->SetTextColor(130, 130, 130);
            $ensure(3.8);
            $pdf->SetXY($colX() + 6, $y - 0.8);
            $pdf->Cell($colW - 6, 3.8, tx(implode(' · ', $hint)));
            $y += 3.2;
        }
        if ($shopping) $purchaseLine($i);
        foreach ($detailsByItem[(int) $i['id']] ?? [] as $d) {
            $pdf->SetFont('Helvetica', '', 8.8);
            $dl = $pdf->wrap(tx($d['text']), $colW - 12);
            $ensure(count($dl) * 4.4);
            $x = $colX();
            $pdf->checkbox($x + 6, $y + 0.9, 2.6, (bool) $d['done'], $c1);
            $pdf->SetTextColor(...($d['done'] ? [150, 150, 150] : [60, 70, 80]));
            foreach ($dl as $ln) {
                $pdf->SetXY($x + 10.5, $y);
                $pdf->Cell($colW - 11, 4.4, $ln);
                $y += 4.4;
            }
        }
        if ($i['notes']) {
            $pdf->SetFont('Helvetica', 'I', 8.3);
            $pdf->SetTextColor(110, 110, 110);
            foreach ($pdf->wrap(tx($i['notes']), $colW - 7) as $ln) {
                $ensure(4);
                $pdf->SetXY($colX() + 6, $y);
                $pdf->Cell($colW - 6, 4, $ln);
                $y += 4;
            }
        }
        $y += 1;
    }
    $y += 4;
}

// ---------- Shopping at the destination (from the meal plan) ----------
$slotName = ['morning' => 'Morgens', 'noon' => 'Mittags', 'afternoon' => 'Nachmittags', 'evening' => 'Abends', 'day' => 'Ganztags'];
$dayName = function (int $n) use ($common, $wd): string {
    if (!$common['start_date']) return "Tag $n";
    $d = (new DateTimeImmutable($common['start_date']))->modify('+' . ($n - 1) . ' days');
    return $wd[(int) $d->format('w')] . ' ' . $d->format('j.n.');
};
$localShop = [];
if ($shopping) {
    $localShop = q('SELECT s.*, m.day_no, m.slot, m.title AS meal_title FROM {local_shop} s LEFT JOIN {meals} m ON m.id = s.meal_id
                    WHERE s.trip_id = ? AND s.bought = 0 ORDER BY (m.id IS NULL), m.day_no, FIELD(m.slot, \'morning\', \'noon\', \'afternoon\', \'evening\'), s.kids, s.sort, s.id', [$tripId])->fetchAll();
    $byDept = ($_GET['group'] ?? '') === 'dept'; // by department or store instead of by day
    $byStore = ($_GET['group'] ?? '') === 'store';
    if ($byDept || $byStore) {
        foreach ($localShop as &$ls) $ls['dept'] = isset(SHOP_DEPTS[(string) $ls['dept']]) ? $ls['dept'] : shop_dept($ls['text']);
        unset($ls);
        $rank = array_flip(array_keys(SHOP_DEPTS));
        usort($localShop, fn($a, $b) => $rank[$a['dept']] <=> $rank[$b['dept']]); // stable: keeps the days in order
    }
    if ($byStore) {
        $rank = array_flip(array_keys($storeNames)); // within a store the departments stay in order
        usort($localShop, fn($a, $b) => ($rank[$a['store_id']] ?? PHP_INT_MAX) <=> ($rank[$b['store_id']] ?? PHP_INT_MAX));
    }
    if ($localShop) {
        $ensure(9 + $lineH);
        $x = $colX();
        $pdf->SetFillColor(...$c1);
        $pdf->RoundedRect($x, $y + 1.2, 2.2, 5, 0.6, 'F');
        $pdf->SetXY($x + 4.5, $y);
        $pdf->SetTextColor(25, 35, 45);
        $pdf->SetFont('Helvetica', 'B', 12);
        $pdf->Cell($colW - 5, 7.4, tx('Am Urlaubsort einkaufen'));
        $y += 9.2;
        $group = null;
        foreach ($localShop as $ls) {
            $g = $byStore ? ($storeNames[$ls['store_id']] ?? 'Ohne festen Laden') : ($byDept ? SHOP_DEPTS[$ls['dept']] : ($ls['meal_id'] ? $dayName((int) $ls['day_no']) . ' · ' . $slotName[$ls['slot']] . ($ls['meal_title'] ? ': ' . $ls['meal_title'] : '') : 'Außerdem'));
            if ($g !== $group) {
                $group = $g;
                $ensure(6 + $lineH);
                $pdf->SetXY($colX(), $y + 1);
                $pdf->SetFont('Helvetica', 'B', 8);
                $pdf->SetTextColor(120, 120, 120);
                $pdf->Cell($colW, 4.5, tx(mb_strtoupper($g)));
                $y += 6;
            }
            $pdf->SetFont('Helvetica', '', 10);
            $lines = $pdf->wrap(tx($ls['text'] . ($ls['kids'] ? ' (Kindermenü)' : '')), $colW - 7);
            $ensure(count($lines) * $lineH);
            $x = $colX();
            $pdf->checkbox($x, $y + 1, 3.4, false, $c1);
            $pdf->SetTextColor(25, 35, 45);
            foreach ($lines as $k => $ln) { $pdf->SetXY($x + 6, $y + $k * $lineH); $pdf->Cell($colW - 6, $lineH, $ln); }
            $y += count($lines) * $lineH + 0.6;
            $purchaseLine($ls, !$byStore);
        }
    }
}

if ($shopping && !$toBuy && !$localShop) {
    $pdf->SetXY($M, $y + 4);
    $pdf->SetFont('Helvetica', 'I', 10);
    $pdf->SetTextColor(110, 110, 110);
    $pdf->Cell($W, 6, tx('Nichts zu kaufen – alles ist schon da.'));
}

// ---------- To-dos & return check ----------
if ($withTodos && !$shopping) {
    $todos = q('SELECT * FROM {todos} WHERE trip_id = ? AND (family_id = ? OR shared = 1) ORDER BY phase, (days_before IS NULL), days_before DESC, sort, id', [$tripId, $fid])->fetchAll();
    $pdf->AddPage();
    $y = $M;
    foreach (['before' => 'Vor der Abreise', 'return' => 'Rückreise-Check'] as $phase => $title) {
        $list = array_values(array_filter($todos, fn($t) => $t['phase'] === $phase));
        if ($y + 20 > $bottom) { $pdf->AddPage(); $y = $M; }
        $pdf->SetFillColor(...$c1);
        $pdf->RoundedRect($M, $y + 1.6, 2.2, 6, 0.6, 'F');
        $pdf->SetXY($M + 5, $y);
        $pdf->SetTextColor(25, 35, 45);
        $pdf->SetFont('Helvetica', 'B', 15);
        $pdf->Cell($W - 5, 9, tx($title));
        $y += 12;
        if (!$list) {
            $pdf->SetXY($M + 5, $y);
            $pdf->SetFont('Helvetica', 'I', 9.5);
            $pdf->SetTextColor(110, 110, 110);
            $pdf->Cell($W, 5, tx('Keine Aufgaben eingetragen.'));
            $y += 12;
            continue;
        }
        foreach ($list as $td) {
            $due = '';
            if ($td['days_before'] !== null && $trip['start_date']) {
                $due = (new DateTimeImmutable($trip['start_date']))->modify('-' . (int) $td['days_before'] . ' days')->format('d.m.');
            }
            $lines = $pdf->wrap(tx($td['text'] . ($td['shared'] ? ' (für alle)' : '')), $W - 40);
            $h = count($lines) * 5 + 2.5;
            if ($y + $h > $bottom) { $pdf->AddPage(); $y = $M; }
            $pdf->checkbox($M + 1, $y + 0.6, 3.8, (bool) $td['done'], $c1);
            $pdf->SetFont('Helvetica', '', 10.5);
            $pdf->SetTextColor(...($td['done'] ? [140, 140, 140] : [30, 40, 50]));
            foreach ($lines as $k => $ln) { $pdf->SetXY($M + 8, $y + $k * 5); $pdf->Cell($W - 40, 5, $ln); }
            if ($due) { $pdf->SetFont('Helvetica', '', 9); $pdf->SetTextColor(110, 110, 110); $pdf->SetXY($M + $W - 30, $y); $pdf->Cell(30, 5, tx('bis ' . $due), 0, 0, 'R'); }
            $y += $h;
        }
        $y += 8;
    }
}

// ---------- Day plan: meals & activities ----------
if ($withPlan && !$shopping) {
    $meals = q('SELECT * FROM {meals} WHERE trip_id = ? ORDER BY day_no', [$tripId])->fetchAll();
    $acts = q('SELECT * FROM {activities} WHERE trip_id = ? ORDER BY (day_no IS NULL), day_no, (start_time IS NULL), start_time, FIELD(slot, \'day\', \'morning\', \'noon\', \'afternoon\', \'evening\'), sort, id', [$tripId])->fetchAll();
    $actTime = fn(array $a) => $a['start_time'] ? substr($a['start_time'], 0, 5) . ($a['end_time'] ? '–' . substr($a['end_time'], 0, 5) : '') . ' ' : ($a['slot'] !== 'day' ? $slotName[$a['slot']] . ': ' : '');
    $peopleNames = array_column(trip_people($tripId), 'name', 'id');
    $actPeople = activity_people($tripId);
    $actWho = function (array $a) use ($peopleNames, $actPeople): string { // nothing = everyone
        $names = array_intersect_key($peopleNames, array_flip($actPeople[(int) $a['id']] ?? []));
        return $names ? ' (' . implode(', ', $names) . ')' : '';
    };
    $awayOn = function (int $n) use ($common, $tripId): string { // families that are not there (yet / any more)
        static $fams = null;
        $fams ??= trip_families($tripId);
        if (!$common['start_date']) return '';
        $d = (new DateTimeImmutable($common['start_date']))->modify('+' . ($n - 1) . ' days')->format('Y-m-d');
        $away = array_filter($fams, fn($f) => ($f['own_start'] && $d < $f['own_start']) || ($f['own_end'] && $d > $f['own_end']));
        return $away ? "\nohne " . implode(', ', array_column($away, 'name')) : '';
    };
    $nDays = max((int) (trip_days($common) ?? 0), (int) max([0, ...array_map(fn($m) => (int) $m['day_no'], $meals), ...array_map(fn($a) => (int) $a['day_no'], $acts)]));
    $pdf->AddPage('L');
    $LW = 297 - 2 * $M;
    $y = $M;
    $pdf->SetXY($M, $y);
    $pdf->SetTextColor(25, 35, 45);
    $pdf->SetFont('Helvetica', 'B', 17);
    $pdf->Cell($LW, 9, tx('Tagesplan · ' . $trip['name']), 0, 2);
    $y += 13;
    $cols = [['Tag', 24], ['Morgens', 40], ['Mittags', 40], ['Nachmittags', 40], ['Abends', 40], ['Programm', $LW - 184]];
    $pdf->SetFillColor(...$c1);
    $pdf->SetTextColor(255, 255, 255);
    $pdf->SetFont('Helvetica', 'B', 8.5);
    $pdf->SetXY($M, $y);
    foreach ($cols as [$h, $w]) $pdf->Cell($w, 7, tx($h), 0, 0, 'L', true);
    $y += 7;
    $bottomL = 210 - 18;
    for ($k = 1; $k <= $nDays; $k++) {
        $cells = [$dayName($k) . $awayOn($k)];
        foreach (['morning', 'noon', 'afternoon', 'evening'] as $sl) {
            $m = array_values(array_filter($meals, fn($x) => (int) $x['day_no'] === $k && $x['slot'] === $sl))[0] ?? null;
            $cells[] = $m ? (($m['meal_time'] ? substr($m['meal_time'], 0, 5) . ' ' : '') . ($m['title'] !== '' ? $m['title'] : '') . ($m['eat_out'] ? ($m['title'] !== '' ? ' (auswärts)' : 'auswärts') : '')
                . ($m['kids_title'] !== null ? "\nKinder: " . ($m['kids_title'] ?: 'eigenes Menü') : '')) : '';
        }
        $cells[] = implode("\n", array_map(fn($a) => $actTime($a) . $a['title'] . $actWho($a), array_filter($acts, fn($a) => (int) $a['day_no'] === $k)));
        $wrapped = []; $maxL = 1;
        $pdf->SetFont('Helvetica', '', 8.8);
        foreach ($cols as $c => [, $w]) {
            $wrapped[$c] = [];
            foreach (explode("\n", tx($cells[$c])) as $part) $wrapped[$c] = [...$wrapped[$c], ...$pdf->wrap($part, $w - 3)];
            $maxL = max($maxL, count($wrapped[$c]));
        }
        $rowH = $maxL * 4.4 + 3;
        if ($y + $rowH > $bottomL) { $pdf->AddPage('L'); $y = $M; }
        if ($k % 2 === 0) { $pdf->SetFillColor(246, 243, 236); $pdf->Rect($M, $y, $LW, $rowH, 'F'); }
        $x = $M;
        foreach ($cols as $c => [, $w]) {
            $pdf->SetFont('Helvetica', $c === 0 ? 'B' : '', 8.8);
            $pdf->SetTextColor(30, 40, 50);
            foreach ($wrapped[$c] as $li => $ln) { $pdf->SetXY($x + 1.5, $y + 1.5 + $li * 4.4); $pdf->Cell($w - 3, 4.4, $ln); }
            $x += $w;
        }
        $y += $rowH;
    }
    $ideas = array_filter($acts, fn($a) => $a['day_no'] === null);
    if ($ideas) {
        $y += 6;
        if ($y + 14 > $bottomL) { $pdf->AddPage('L'); $y = $M; }
        $pdf->SetXY($M, $y);
        $pdf->SetFont('Helvetica', 'B', 11);
        $pdf->SetTextColor(25, 35, 45);
        $pdf->Cell($LW, 6, tx('Ideen ohne festen Tag'));
        $y += 7;
        $pdf->SetFont('Helvetica', '', 9.5);
        foreach ($pdf->wrap(tx(implode('  ·  ', array_map(fn($a) => $a['title'] . $actWho($a) . ($a['bad_weather'] ? ' (auch bei Regen)' : ''), $ideas))), $LW) as $ln) {
            $pdf->SetXY($M, $y); $pdf->Cell($LW, 4.8, $ln); $y += 4.8;
        }
    }
}

// ---------- Documents overview (no file contents) ----------
if ($withDocs && !$shopping) {
    $docs = docs_for_trip($fid, $tripId);
    $pdf->AddPage();
    $y = $M;
    $pdf->SetXY($M, $y);
    $pdf->SetTextColor(25, 35, 45);
    $pdf->SetFont('Helvetica', 'B', 17);
    $pdf->Cell($W, 9, tx('Reiseunterlagen & Notfallmappe'), 0, 2);
    $pdf->SetFont('Helvetica', '', 9);
    $pdf->SetTextColor(110, 110, 110);
    $pdf->Cell($W, 5, tx($vaultOpen ? 'Übersicht der hinterlegten Dokumente. Die Dateien selbst liegen geschützt in der App.' : 'Nur Buchungen und Tickets. Für Pässe, Ausweise und Karten zuerst die Notfallmappe in der App öffnen, dann das PDF erneut erstellen.'), 0, 2);
    $y += 18;
    $cols = [['Art', 34], ['Titel', 52], ['Person', 28], ['Gültig bis', 22], ['Notiz', $W - 136]];
    $pdf->SetFillColor(...$c1);
    $pdf->SetTextColor(255, 255, 255);
    $pdf->SetFont('Helvetica', 'B', 8.5);
    $pdf->SetXY($M, $y);
    foreach ($cols as [$h, $w]) $pdf->Cell($w, 7, tx($h), 0, 0, 'L', true);
    $y += 7;
    $endTrip = $trip['end_date'] ?: $trip['start_date'];
    if (!$docs) {
        $pdf->SetTextColor(110, 110, 110);
        $pdf->SetFont('Helvetica', 'I', 9);
        $pdf->SetXY($M, $y + 2);
        $pdf->Cell($W, 6, tx('Noch keine Dokumente hinterlegt.'));
    }
    foreach ($docs as $n => $d) {
        $pdf->SetFont('Helvetica', '', 8.8);
        $cells = [
            DOC_KINDS[$d['kind']] ?? 'Sonstiges',
            $d['title'] . ($d['trip_id'] === null ? ' (immer dabei)' : '') . ($d['family'] ? ' (von ' . $d['family'] . ')' : ''),
            $d['person'] ?? '–',
            $d['valid_until'] ? $dateFmt($d['valid_until']) : '–',
            implode(' · ', array_filter([$d['url'], $d['notes']])),
        ];
        $wrapped = [];
        $maxL = 1;
        foreach ($cols as $k => [, $w]) { $wrapped[$k] = $pdf->wrap(tx($cells[$k]), $w - 3); $maxL = max($maxL, count($wrapped[$k])); }
        $rowH = $maxL * 4.4 + 3;
        if ($y + $rowH > $bottom) { $pdf->AddPage(); $y = $M; }
        if ($n % 2) { $pdf->SetFillColor(246, 243, 236); $pdf->Rect($M, $y, $W, $rowH, 'F'); }
        $x = $M;
        $expired = $d['valid_until'] && $endTrip && $d['valid_until'] < $endTrip;
        foreach ($cols as $k => [, $w]) {
            $pdf->SetTextColor(...(($k === 3 && $expired) ? [190, 40, 30] : [30, 40, 50]));
            foreach ($wrapped[$k] as $li => $ln) {
                $pdf->SetXY($x + 1.5, $y + 1.5 + $li * 4.4);
                $pdf->Cell($w - 3, 4.4, $ln);
            }
            $x += $w;
        }
        $y += $rowH;
    }
}

$pdf->Output(!empty($_GET['download']) ? 'D' : 'I', pdf_file_name(($shopping ? 'Einkaufsliste-' : 'Packliste-') . $trip['name'], 'Packliste'));

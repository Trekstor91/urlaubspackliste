<?php
declare(strict_types=1);

/*
 * The current state of the budget as a PDF that looks like a till receipt (pdf.php?trip=ID&mode=budget).
 * 80 mm wide like receipt paper and as long as needed. All texts are set in Courier, so lines are laid out by characters.
 */
const RECEIPT_W = 80.0;
const RECEIPT_MARGIN = 5.0;
const RECEIPT_PT = 9.0;
const RECEIPT_COLS = 36;      // characters per line: 600/1000 em each, 70 mm
const RECEIPT_ROW = 4.2;
const RECEIPT_MAX_H = 400.0;  // longer receipts continue on another page, very long pages get blurred on phones

/** @param array $trip the trip with its common dates, @param array $b see budget_for() */
function budget_receipt(array $trip, array $b): FPDF
{
    $eur = fn(float $v, bool $sign = false) => ($sign && $v > 0 ? '+' : '') . number_format($v, 2, ',', '.') . ' €';
    $date = fn(string $d, string $f = 'd.m.Y') => (new DateTimeImmutable($d))->format($f);
    $fams = array_column($b['families'], null, 'id');
    $several = count($fams) > 1;
    $kitty = $b['mode'] === 'kitty';
    $of = fn(string $kind) => array_values(array_filter(array_reverse($b['entries']), fn($e) => $e['kind'] === $kind)); // oldest first
    $who = fn(array $e) => $e['person'] ? $e['person'] . ($several ? ' (' . $fams[$e['family_id']]['name'] . ')' : '') : $fams[$e['family_id']]['name'];

    // Blocks of rows that stay together on a page; a row is [text, style, align, size in pt]
    $blocks = [];
    $center = function (string $text, string $style = '', float $pt = RECEIPT_PT) use (&$blocks): void {
        $cols = (int) floor(RECEIPT_COLS * RECEIPT_PT / $pt);
        $blocks[] = array_map(fn($l) => [$l, $style, 'C', $pt], explode("\n", wordwrap(tx($text), $cols, "\n", true)));
    };
    $rule = function (string $char = '-') use (&$blocks): void { $blocks[] = [[str_repeat($char, RECEIPT_COLS), '', 'L', RECEIPT_PT]]; };
    // Text on the left (wrapped), amount on the right of its last line, details below
    $line = function (string $text, string $amount = '', string $style = '', string $sub = '') use (&$blocks): void {
        $amount = tx($amount);
        $lines = explode("\n", wordwrap(tx($text), RECEIPT_COLS - ($amount === '' ? 0 : strlen($amount) + 1), "\n", true));
        $lines[] = str_pad(array_pop($lines), RECEIPT_COLS - strlen($amount)) . $amount;
        if ($sub !== '') foreach (explode("\n", wordwrap(tx($sub), RECEIPT_COLS - 2, "\n", true)) as $l) $lines[] = "  $l";
        $blocks[] = array_map(fn($l) => [$l, $style, 'L', RECEIPT_PT], $lines);
    };

    $center($trip['name'], 'B', 14);
    if ($trip['destination']) $center($trip['destination']);
    if ($trip['start_date']) $center($date($trip['start_date']) . ($trip['end_date'] ? ' – ' . $date($trip['end_date']) : ''));
    $center('Stand: ' . date('d.m.Y H:i') . ' Uhr');
    $rule('=');

    if ($kitty) {
        $center('Haushaltskasse', 'B');
        $rule();
        foreach ($of('deposit') as $e) $line($e['text'] ?: 'Einzahlung', $eur($e['amount'], true), '', $date($e['spent_on']) . ' ' . $who($e));
        if (!$of('deposit')) $line('Noch keine Einzahlungen');
        $line('Eingezahlt', $eur($b['deposits']), 'B');
        $rule();
    }

    $expenses = $of('expense');
    foreach ($expenses as $e) {
        $rounded = $kitty && $e['refunded'] !== null ? ', erstattet ' . $eur($e['refunded']) : '';
        $line($e['text'], $eur($e['amount']), '', $date($e['spent_on']) . ' ' . $who($e) . $rounded);
    }
    if (!$expenses) $line('Noch keine Ausgaben');
    $rule('=');
    $line('SUMME', $eur($b['total']), 'B', count($expenses) === 1 ? '1 Ausgabe' : count($expenses) . ' Ausgaben');
    $rule('=');

    if ($kitty) {
        if ($several) {
            $center('Einzahlungen je Familie', 'B');
            foreach ($fams as $f) $line($f['name'] . ($f['gone'] ? ' (nicht mehr dabei)' : ''), $eur($f['deposit']));
            $rule();
        }
        $line('Eingezahlt', $eur($b['deposits']));
        $line('Erstattet', $eur(0 - $b['refunded']));
        $line('IN DER KASSE', $eur($b['kitty']), 'B', $b['kitty'] < 0 ? 'Zu wenig eingezahlt – bitte auffüllen' : '');
        $rule('=');
    } elseif ($several) {
        $weights = array_column($b['families'], 'weight');
        $center('Abrechnung', 'B');
        $center(count(array_unique($weights)) === 1 ? 'zu gleichen Teilen' : 'im Verhältnis ' . implode(' : ', array_map(fn($w) => str_replace('.', ',', (string) $w), $weights)));
        foreach ($fams as $f) {
            $rule();
            $line($f['name'] . ($f['gone'] ? ' (nicht mehr dabei)' : ''), '', 'B');
            $line('  Bezahlt', $eur($f['paid']));
            $line('  Anteil', $eur(0 - $f['share']));
            $settled = round($f['balance'] - $f['paid'] + $f['share'], 2);
            if ($settled != 0) $line('  Ausgleich', $eur($settled, true));
            if ($f['balance'] == 0) $line('  Ausgeglichen', $eur(0), 'B');
            else $line($f['balance'] > 0 ? '  Bekommt' : '  Schuldet', $eur(abs($f['balance'])), 'B');
        }
        $rule('=');
        if ($of('settlement')) {
            $center('Schon bezahlt', 'B');
            foreach ($of('settlement') as $e) {
                $line($fams[$e['family_id']]['name'] . ' an ' . $fams[$e['to_family_id']]['name'], $eur($e['refunded'] ?? $e['amount']), '',
                    $date($e['spent_on']) . ($e['refunded'] !== null ? ' für ' . $eur($e['amount']) . ', gerundet' : ''));
            }
            $rule('=');
        }
        if ($b['transfers']) {
            $center('Noch offen', 'B');
            foreach ($b['transfers'] as $x) $line($fams[$x['from']]['name'] . ' an ' . $fams[$x['to']]['name'], $eur($x['amount']), 'B');
            $rule('=');
        } elseif ($b['total']) {
            $center('Alles ausgeglichen', 'B');
            $rule('=');
        }
    }
    $center('Schönen Urlaub!');

    $rowH = fn(array $r) => RECEIPT_ROW * $r[3] / RECEIPT_PT;
    $pages = [[]];
    $h = 0.0;
    foreach ($blocks as $rows) {
        $blockH = array_sum(array_map($rowH, $rows));
        if ($h + $blockH > RECEIPT_MAX_H - 2 * RECEIPT_MARGIN && $h > 0) {
            $pages[] = [];
            $h = 0.0;
        }
        array_push($pages[array_key_last($pages)], ...$rows);
        $h += $blockH;
    }

    $pdf = new FPDF('P', 'mm', [RECEIPT_W, RECEIPT_MAX_H]);
    $pdf->SetTitle(tx('Kassenzettel – ' . $trip['name']));
    $pdf->SetAuthor('Packliste');
    $pdf->SetMargins(RECEIPT_MARGIN, RECEIPT_MARGIN);
    $pdf->SetAutoPageBreak(false);
    $pdf->SetTextColor(25, 25, 25);
    foreach ($pages as $rows) {
        // Never wider than high: FPDF would turn the page
        $pdf->AddPage('P', [RECEIPT_W, max(RECEIPT_W, array_sum(array_map($rowH, $rows)) + 2 * RECEIPT_MARGIN)]);
        $pdf->SetY(RECEIPT_MARGIN);
        foreach ($rows as $r) {
            [$text, $style, $align, $pt] = $r;
            $pdf->SetFont('Courier', $style, $pt);
            $pdf->Cell(RECEIPT_W - 2 * RECEIPT_MARGIN, $rowH($r), $text, 0, 1, $align);
        }
    }
    return $pdf;
}

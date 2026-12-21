<?php
declare(strict_types=1);

/** Days spent at the destination: manual value or derived from the dates (inclusive). */
function trip_days(array $t): ?int
{
    if (!empty($t['stay_days'])) {
        return (int) $t['stay_days'];
    }
    if (!empty($t['start_date']) && !empty($t['end_date'])) {
        $d = (new DateTimeImmutable($t['start_date']))->diff(new DateTimeImmutable($t['end_date']))->days;
        return $d + 1;
    }
    return null;
}

/** Effective quantity of an item as display string ('' if none). */
function item_qty(array $i, ?int $days): string
{
    $base = trim((string) ($i['quantity'] ?? ''));
    $extra = (int) ($i['extra'] ?? 0);
    if (!empty($i['per_day'])) {
        $factor = is_numeric(str_replace(',', '.', $base)) ? (float) str_replace(',', '.', $base) : 1.0;
        if ($days === null) {
            return rtrim(rtrim(number_format($factor, 1, ',', ''), '0'), ',') . ' pro Tag' . ($extra ? " +$extra" : '');
        }
        return (string) ((int) ceil($factor * $days) + $extra);
    }
    if ($base === '') {
        return $extra ? (string) (1 + $extra) : '';
    }
    if (ctype_digit($base)) {
        return (string) ((int) $base + $extra);
    }
    return $base . ($extra ? " +$extra" : '');
}

/** Break buffer: 15 minutes per full 2 hours of driving (rule of thumb). */
function break_minutes(int $durationS): int
{
    return intdiv($durationS, 7200) * 15;
}

function fmt_duration(int $s): string
{
    $m = (int) round($s / 60);
    $h = intdiv($m, 60);
    $m %= 60;
    return $h ? sprintf('%d Std. %02d Min.', $h, $m) : sprintf('%d Min.', $m);
}

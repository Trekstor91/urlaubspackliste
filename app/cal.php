<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/calc.php';

/*
 * Read-only calendar subscription for a trip's day plan (iCalendar / .ics).
 * Reached without login: access is granted only by the trip's secret token in the URL
 * (cal.php?trip=<id>&token=<token>), which calendar apps (Google, Apple) poll periodically.
 * Never writes; never exposes anything but the shared day plan of that one trip and, if several
 * families travel together, the names of those who arrive later or leave earlier.
 */

$tripId = (int) ($_GET['trip'] ?? 0);
$token = (string) ($_GET['token'] ?? '');
$trip = $tripId ? q('SELECT * FROM {trips} WHERE id = ?', [$tripId])->fetch() : null;
if (!$trip || empty($trip['cal_token']) || !hash_equals((string) $trip['cal_token'], $token)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Kalender nicht gefunden.';
    exit;
}

// Meal slots: label, default clock time, default length (minutes) – mirrors the app's MEAL_PLAN.
const CAL_SLOTS = [
    'morning' => ['Frühstück', '08:00', 45],
    'noon' => ['Mittagessen', '12:00', 60],
    'afternoon' => ['Kaffee & Snack', '15:00', 45],
    'evening' => ['Abendessen', '18:00', 60],
];
$host = preg_replace('/[^a-z0-9.\-]/i', '', preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? 'packliste')) ?: 'packliste';
$esc = fn(string $s) => addcslashes(str_replace(["\r\n", "\r", "\n"], ['\\n', '\\n', '\\n'], $s), "\\,;");
// Fold lines longer than 75 octets (RFC 5545), continuation lines start with a space.
$fold = function (string $line): string {
    if (strlen($line) <= 75) return $line;
    $out = substr($line, 0, 75);
    $rest = substr($line, 75);
    foreach (str_split($rest, 74) as $chunk) $out .= "\r\n " . $chunk;
    return $out;
};
$lines = [];
$add = function (string $k, string $v) use (&$lines, $fold) { $lines[] = $fold($k . ':' . $v); };

$start = $trip['start_date'] ?? null;
$days = trip_days($trip);
$dateOf = function (int $dayNo) use ($start): ?DateTimeImmutable {
    if (!$start) return null;
    return (new DateTimeImmutable($start))->modify('+' . ($dayNo - 1) . ' day');
};
$stamp = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Ymd\THis\Z');
$local = fn(DateTimeImmutable $d, string $hm, int $plusMin = 0) =>
    $d->setTime((int) substr($hm, 0, 2), (int) substr($hm, 3, 2))->modify("+{$plusMin} minutes")->format('Ymd\THis');

$lines[] = 'BEGIN:VCALENDAR';
$lines[] = 'VERSION:2.0';
$add('PRODID', '-//Urlaubspackliste//Tagesplan//DE');
$lines[] = 'CALSCALE:GREGORIAN';
$lines[] = 'METHOD:PUBLISH';
$add('X-WR-CALNAME', $esc('Reiseplan: ' . ($trip['name'] ?? 'Urlaub')));
$lines[] = 'X-PUBLISHED-TTL:PT6H';
$lines[] = 'REFRESH-INTERVAL;VALUE=DURATION:PT6H';
$place = trim((string) ($trip['destination'] ?? ''));

if ($start) {
    // Families with their own dates: an all-day entry on the day they arrive or leave.
    foreach (trip_families($tripId) as $f) {
        foreach ([['own_start', 'arrive', 'kommt heute an'], ['own_end', 'leave', 'fährt heute ab']] as [$field, $key, $text]) {
            if (!$f[$field]) continue;
            $d = new DateTimeImmutable($f[$field]);
            $lines[] = 'BEGIN:VEVENT';
            $add('UID', 'family-' . $key . '-' . $tripId . '-' . $f['id'] . '@' . $host);
            $add('DTSTAMP', $stamp);
            $lines[] = 'DTSTART;VALUE=DATE:' . $d->format('Ymd');
            $lines[] = 'DTEND;VALUE=DATE:' . $d->modify('+1 day')->format('Ymd');
            $add('SUMMARY', $esc($f['name'] . ' ' . $text));
            $add('DESCRIPTION', $esc($key === 'arrive' ? 'Kommt später als der gemeinsame Reisebeginn.' : 'Fährt früher als die gemeinsame Rückreise.'));
            if ($place !== '') $add('LOCATION', $esc($place));
            $lines[] = 'TRANSP:TRANSPARENT';
            $lines[] = 'END:VEVENT';
        }
    }
    foreach (q('SELECT * FROM {meals} WHERE trip_id = ? AND day_no >= 1 ORDER BY day_no, id', [$tripId])->fetchAll() as $m) {
        $dayNo = (int) $m['day_no'];
        if ($days && $dayNo > $days) continue;
        $planned = $m['meal_time'] !== null || ($m['title'] ?? '') !== '' || (int) $m['eat_out'] === 1 || $m['kids_title'] !== null;
        if (!$planned || !($d = $dateOf($dayNo))) continue;
        [$label, $defTime, $defDur] = CAL_SLOTS[$m['slot']] ?? ['Essen', '12:00', 60];
        $time = $m['meal_time'] !== null ? substr((string) $m['meal_time'], 0, 5) : $defTime;
        $dur = $m['duration'] !== null ? (int) $m['duration'] : $defDur;
        $title = ($m['title'] ?? '') !== '' ? $m['title'] : ((int) $m['eat_out'] === 1 ? 'Auswärts essen' : '');
        $summary = $label . ($title !== '' ? ' · ' . $title : '');
        $lines[] = 'BEGIN:VEVENT';
        $add('UID', 'meal-' . (int) $m['id'] . '@' . $host);
        $add('DTSTAMP', $stamp);
        $add('DTSTART', $local($d, $time));
        $add('DTEND', $local($d, $time, $dur));
        $add('SUMMARY', $esc($summary));
        if (($m['notes'] ?? '') !== '') $add('DESCRIPTION', $esc($m['notes']));
        if ($place !== '') $add('LOCATION', $esc($place));
        $lines[] = 'END:VEVENT';
    }
    foreach (q('SELECT * FROM {activities} WHERE trip_id = ? AND day_no IS NOT NULL ORDER BY day_no, id', [$tripId])->fetchAll() as $a) {
        $dayNo = (int) $a['day_no'];
        if ($days && $dayNo > $days) continue;
        if (!($d = $dateOf($dayNo))) continue;
        $lines[] = 'BEGIN:VEVENT';
        $add('UID', 'act-' . (int) $a['id'] . '@' . $host);
        $add('DTSTAMP', $stamp);
        if ($a['start_time'] !== null) {
            $st = substr((string) $a['start_time'], 0, 5);
            $lines[count($lines)] = $fold('DTSTART:' . $local($d, $st));
            if ($a['end_time'] !== null && substr((string) $a['end_time'], 0, 5) > $st) {
                $add('DTEND', $local($d, substr((string) $a['end_time'], 0, 5)));
            } else {
                $add('DTEND', $local($d, $st, 60));
            }
        } else {
            $lines[] = 'DTSTART;VALUE=DATE:' . $d->format('Ymd');
            $lines[] = 'DTEND;VALUE=DATE:' . $d->modify('+1 day')->format('Ymd');
        }
        $add('SUMMARY', $esc($a['title'] ?? 'Unternehmung'));
        if (($a['notes'] ?? '') !== '') $add('DESCRIPTION', $esc($a['notes']));
        if ($place !== '') $add('LOCATION', $esc($place));
        $lines[] = 'END:VEVENT';
    }
}
$lines[] = 'END:VCALENDAR';

header('Content-Type: text/calendar; charset=utf-8');
header('Content-Disposition: inline; filename="reiseplan.ics"');
header('Cache-Control: max-age=3600, public');
echo implode("\r\n", $lines) . "\r\n";

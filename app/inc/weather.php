<?php
declare(strict_types=1);

/*
 * Weather forecast via Open-Meteo (https://open-meteo.com, free, no API key).
 * Forecasts reach at most 16 days ahead – for trips further away we report when it becomes available.
 */

function trip_coords(array $t): ?array
{
    if (!empty($t['route_to']) && preg_match('/^(-?[\d.]+),(-?[\d.]+)$/', $t['route_to'], $m)) {
        return ['lat' => (float) $m[1], 'lon' => (float) $m[2], 'label' => $t['house_address']];
    }
    $q = trim((string) ($t['house_address'] ?: $t['destination']));
    if ($q === '') {
        return null;
    }
    $g = geocode($q);
    return ['lat' => $g['lat'], 'lon' => $g['lon'], 'label' => $q];
}

function trip_weather(array $t): array
{
    if (empty($t['start_date'])) {
        return ['status' => 'nodate'];
    }
    $start = new DateTimeImmutable($t['start_date']);
    $end = new DateTimeImmutable($t['end_date'] ?: $t['start_date']);
    $today = new DateTimeImmutable('today');
    $limit = $today->modify('+15 days');
    if ($end < $today) {
        return ['status' => 'past'];
    }
    if ($start > $limit) {
        return ['status' => 'later', 'available_from' => $start->modify('-15 days')->format('Y-m-d')];
    }
    try {
        $c = trip_coords($t);
    } catch (RouteError $e) {
        return ['status' => 'error', 'error' => $e->getMessage()];
    }
    if (!$c) {
        return ['status' => 'noplace'];
    }
    $from = max($start, $today)->format('Y-m-d');
    $to = min($end, $limit)->format('Y-m-d');
    $key = sha1(sprintf('%.3F,%.3F,%s,%s', $c['lat'], $c['lon'], $from, $to));
    $row = q('SELECT payload, fetched_at FROM {weather_cache} WHERE ckey = ?', [$key])->fetch();
    if ($row && strtotime($row['fetched_at']) > time() - 3 * 3600) {
        $daily = json_decode($row['payload'], true);
    } else {
        try {
            $res = http_get_json('https://api.open-meteo.com/v1/forecast?' . http_build_query([
                'latitude' => round($c['lat'], 4),
                'longitude' => round($c['lon'], 4),
                'daily' => 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max',
                'timezone' => 'auto',
                'start_date' => $from,
                'end_date' => $to,
            ]));
        } catch (RouteError $e) {
            return ['status' => 'error', 'error' => str_replace('Kartendienst', 'Wetterdienst', $e->getMessage())];
        }
        if (empty($res['daily']['time'])) {
            return ['status' => 'error', 'error' => 'Der Wetterdienst hat keine Vorhersage geliefert.'];
        }
        $daily = [];
        foreach ($res['daily']['time'] as $n => $day) {
            $daily[] = [
                'date' => $day,
                'code' => $res['daily']['weather_code'][$n] ?? null,
                'tmax' => $res['daily']['temperature_2m_max'][$n] ?? null,
                'tmin' => $res['daily']['temperature_2m_min'][$n] ?? null,
                'rain_prob' => $res['daily']['precipitation_probability_max'][$n] ?? null,
                'rain_mm' => $res['daily']['precipitation_sum'][$n] ?? null,
                'wind' => $res['daily']['wind_speed_10m_max'][$n] ?? null,
                'uv' => $res['daily']['uv_index_max'][$n] ?? null,
            ];
        }
        q('REPLACE INTO {weather_cache} (ckey, payload, fetched_at) VALUES (?,?,NOW())', [$key, json_encode($daily)]);
    }
    return ['status' => 'ok', 'place' => $c['label'], 'days' => $daily, 'partial' => $to < $end->format('Y-m-d')];
}

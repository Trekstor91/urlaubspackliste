<?php
declare(strict_types=1);

/**
 * Driving time via OpenStreetMap services (no API key needed):
 *  - Geocoding: Nominatim  (https://nominatim.org, usage policy: max. 1 request/s, identifying User-Agent)
 *  - Routing:   OSRM demo server of the FOSSGIS / Project OSRM (car profile, no live traffic)
 * Results are cached in the DB so each address is only looked up once.
 */

final class RouteError extends RuntimeException {}

function http_get_json(string $url): array
{
    $ua = 'Packliste/' . APP_VERSION . ' (self-hosted packing list app)';
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 12,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_USERAGENT => $ua,
            CURLOPT_HTTPHEADER => ['Accept: application/json', 'Accept-Language: de'],
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 3,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        ]);
        $body = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($body === false) {
            throw new RouteError('Der Kartendienst ist nicht erreichbar (' . $err . ').');
        }
    } elseif (ini_get('allow_url_fopen')) {
        $ctx = stream_context_create(['http' => ['timeout' => 12, 'header' => "User-Agent: $ua\r\nAccept: application/json\r\nAccept-Language: de\r\n", 'ignore_errors' => true]]);
        $body = @file_get_contents($url, false, $ctx);
        $code = 200;
        if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
            $code = (int) $m[1];
        }
        if ($body === false) {
            throw new RouteError('Der Kartendienst ist nicht erreichbar.');
        }
    } else {
        throw new RouteError('Der Server darf keine externen Anfragen stellen (weder cURL noch allow_url_fopen).');
    }
    if ($code === 429) {
        throw new RouteError('Der Kartendienst ist gerade ausgelastet. Bitte in einer Minute erneut versuchen.');
    }
    $json = json_decode((string) $body, true);
    if (!is_array($json)) {
        throw new RouteError('Unerwartete Antwort vom Kartendienst (HTTP ' . $code . ').');
    }
    return $json;
}

/** @return array{lat: float, lon: float, label: string} */
function geocode(string $query): array
{
    $query = trim(preg_replace('/\s+/', ' ', $query));
    $hash = sha1(mb_strtolower($query));
    $row = q('SELECT lat, lon, label FROM {geocache} WHERE qhash = ?', [$hash])->fetch();
    if ($row) {
        if ($row['lat'] === null) {
            throw new RouteError('Adresse nicht gefunden: „' . $query . '“. Bitte genauer angeben (Straße, PLZ, Ort).');
        }
        return ['lat' => (float) $row['lat'], 'lon' => (float) $row['lon'], 'label' => (string) $row['label']];
    }
    // Respect Nominatim's limit of 1 request per second.
    static $last = 0.0;
    $wait = 1.05 - (microtime(true) - $last);
    if ($wait > 0) {
        usleep((int) ($wait * 1e6));
    }
    $last = microtime(true);
    $res = http_get_json('https://nominatim.openstreetmap.org/search?' . http_build_query([
        'q' => $query, 'format' => 'jsonv2', 'limit' => 1, 'addressdetails' => 0,
    ]));
    $hit = $res[0] ?? null;
    q('REPLACE INTO {geocache} (qhash, query, lat, lon, label) VALUES (?,?,?,?,?)', [
        $hash, mb_substr($query, 0, 255), $hit['lat'] ?? null, $hit['lon'] ?? null, isset($hit['display_name']) ? mb_substr($hit['display_name'], 0, 255) : null,
    ]);
    if (!$hit) {
        throw new RouteError('Adresse nicht gefunden: „' . $query . '“. Bitte genauer angeben (Straße, PLZ, Ort).');
    }
    return ['lat' => (float) $hit['lat'], 'lon' => (float) $hit['lon'], 'label' => (string) $hit['display_name']];
}

/** @return array{distance: int, duration: int} meters / seconds */
function driving_route(array $from, array $to): array
{
    $coords = sprintf('%.6F,%.6F;%.6F,%.6F', $from['lon'], $from['lat'], $to['lon'], $to['lat']);
    $res = http_get_json('https://router.project-osrm.org/route/v1/driving/' . $coords . '?overview=false&alternatives=false&steps=false');
    if (($res['code'] ?? '') !== 'Ok' || empty($res['routes'][0])) {
        throw new RouteError('Für diese Strecke wurde keine Autoroute gefunden.');
    }
    return ['distance' => (int) round($res['routes'][0]['distance']), 'duration' => (int) round($res['routes'][0]['duration'])];
}

/** Recalculate and store the route of a family to the accommodation of a trip. Returns error text or null. */
function update_trip_route(int $tripId, int $fid, bool $force = false): ?string
{
    $t = family_trip($tripId, $fid);
    if (!$t) {
        return null;
    }
    $home = trim((string) $t['home_address']);
    $house = trim((string) $t['house_address']);
    $none = ['route_distance_m' => null, 'route_duration_s' => null, 'route_from' => null, 'route_to' => null, 'route_error' => null, 'route_key' => null];
    if ($home === '' || $house === '') {
        set_family_trip_fields($tripId, $fid, $none);
        return null;
    }
    $key = sha1(mb_strtolower($home) . '|' . mb_strtolower($house));
    if (!$force && $t['route_key'] === $key) {
        return null; // unchanged
    }
    try {
        $a = geocode($home);
        $b = geocode($house);
        $r = driving_route($a, $b);
        set_family_trip_fields($tripId, $fid, [
            'route_distance_m' => $r['distance'], 'route_duration_s' => $r['duration'],
            'route_from' => sprintf('%.6F,%.6F', $a['lat'], $a['lon']), 'route_to' => sprintf('%.6F,%.6F', $b['lat'], $b['lon']),
            'route_error' => null, 'route_key' => $key,
        ]);
        return null;
    } catch (RouteError $e) {
        set_family_trip_fields($tripId, $fid, ['route_error' => mb_substr($e->getMessage(), 0, 255), 'route_key' => $key] + $none);
        return $e->getMessage();
    }
}

<?php
declare(strict_types=1);

/*
 * Wi-Fi of the accommodation (trips.wifi_*), common to all families of a trip.
 *
 * Apple devices can add it through a configuration profile (wifi.php). The link to it is signed and only valid for a few
 * minutes instead of requiring a login: the app on the home screen and Safari do not share their cookies.
 */
const WIFI_LINK_SECONDS = 600;

function wifi_signature(int $tripId, int $expires): string
{
    // INSERT IGNORE: if two devices ask at the same time, both use the secret that was stored first.
    if (setting('wifi_secret') === null) {
        q("INSERT IGNORE INTO {meta} (k, v) VALUES ('wifi_secret', ?)", [bin2hex(random_bytes(32))]);
    }
    return hash_hmac('sha256', "wifi|$tripId|$expires", (string) setting('wifi_secret'));
}

function wifi_link(int $tripId): string
{
    $expires = time() + WIFI_LINK_SECONDS;
    return 'wifi.php?' . http_build_query(['trip' => $tripId, 'exp' => $expires, 'sig' => wifi_signature($tripId, $expires)]);
}

function wifi_link_valid(int $tripId, int $expires, string $signature): bool
{
    return $expires >= time() && hash_equals(wifi_signature($tripId, $expires), $signature);
}

/** What is wrong with the network name or password, or null. An empty password means an open network. */
function wifi_problem(string $ssid, string $password): ?string
{
    if (strlen($ssid) > 32) return 'Der Netzwerkname ist zu lang (max. 32 Zeichen, Umlaute zählen doppelt).';
    if (preg_match('/[\x00-\x1f\x7f]/', $ssid)) return 'Der Netzwerkname enthält ungültige Zeichen.';
    if ($password !== '' && !preg_match('/^([\x20-\x7e]{8,63}|[0-9a-fA-F]{64})$/D', $password)) {
        return 'Ein WLAN-Passwort hat 8 bis 63 Zeichen, ohne Umlaute. Bitte prüfe deine Eingabe.';
    }
    return null;
}

/** Apple configuration profile (.mobileconfig) with the Wi-Fi of a trip. Same trip = same UUIDs: a newer profile replaces the old one. */
function wifi_profile(array $trip, string $host): string
{
    $x = fn(string $s) => htmlspecialchars($s, ENT_XML1 | ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $id = "packliste.$host.wifi." . (int) $trip['id'];
    $uuid = fn(string $part) => strtoupper(preg_replace('/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/', '$1-$2-5$3-8$4-$5', sha1("$id|$part")));
    $password = (string) $trip['wifi_password'];
    // "Any" covers WPA to WPA3; naming one of them would exclude the others on some versions of iOS and macOS.
    $security = $password === ''
        ? '<key>EncryptionType</key><string>None</string>'
        : '<key>EncryptionType</key><string>Any</string><key>Password</key><string>' . $x($password) . '</string>';
    return '<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadVersion</key><integer>1</integer>
  <key>PayloadIdentifier</key><string>' . $x($id) . '</string>
  <key>PayloadUUID</key><string>' . $uuid('profile') . '</string>
  <key>PayloadDisplayName</key><string>' . $x('WLAN ' . $trip['wifi_ssid']) . '</string>
  <key>PayloadDescription</key><string>' . $x('Fügt das WLAN eurer Unterkunft hinzu (' . $trip['name'] . '). Wird das Profil gelöscht, ist auch das WLAN wieder weg.') . '</string>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadType</key><string>com.apple.wifi.managed</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>PayloadIdentifier</key><string>' . $x("$id.network") . '</string>
      <key>PayloadUUID</key><string>' . $uuid('network') . '</string>
      <key>PayloadDisplayName</key><string>' . $x('WLAN ' . $trip['wifi_ssid']) . '</string>
      <key>SSID_STR</key><string>' . $x($trip['wifi_ssid']) . '</string>
      <key>HIDDEN_NETWORK</key><' . ($trip['wifi_hidden'] ? 'true' : 'false') . '/>
      <key>AutoJoin</key><true/>
      ' . $security . '
    </dict>
  </array>
</dict>
</plist>
';
}

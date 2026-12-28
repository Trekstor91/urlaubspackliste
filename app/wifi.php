<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/wifi.php';

// Configuration profile with the Wi-Fi of a trip, reached through a short-lived signed link (see inc/wifi.php).
header('Cache-Control: no-store');
if (!is_installed()) redirect('setup.php');

$arg = fn(string $k) => is_string($_GET[$k] ?? null) ? $_GET[$k] : '';
$tripId = (int) $arg('trip');
$trip = wifi_link_valid($tripId, (int) $arg('exp'), $arg('sig')) ? q('SELECT * FROM {trips} WHERE id = ?', [$tripId])->fetch() : null;
if (!$trip || (string) $trip['wifi_ssid'] === '') {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Dieser Link ist abgelaufen. Bitte tippe in der Packliste noch einmal auf „WLAN hinzufügen“.');
}
$host = preg_replace('/[^a-z0-9.\-]/i', '', preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '')) ?: 'app';
header('Content-Type: application/x-apple-aspen-config; charset=utf-8');
header('Content-Disposition: attachment; filename="WLAN.mobileconfig"');
echo wifi_profile($trip, $host);

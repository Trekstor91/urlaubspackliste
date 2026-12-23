<?php
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
define('CONFIG_FILE', APP_ROOT . '/config/config.php');
define('APP_VERSION', is_file(APP_ROOT . '/VERSION') ? trim((string) file_get_contents(APP_ROOT . '/VERSION')) : 'dev');

error_reporting(E_ALL);
ini_set('display_errors', '0');

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');
header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()');
header_remove('X-Powered-By');
if (is_https()) {
    header('Strict-Transport-Security: max-age=31536000');
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function is_installed(): bool
{
    return is_file(CONFIG_FILE);
}

function config(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $cfg = is_installed() ? require CONFIG_FILE : [];
    }
    return $cfg;
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name('packliste');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    ini_set('session.gc_maxlifetime', (string) (60 * 60 * 24 * 30));
    ini_set('session.use_strict_mode', '1'); // never adopt a session id the server did not issue
    ini_set('session.use_only_cookies', '1');
    session_start();
}

function e(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function check_csrf(?string $token): bool
{
    start_session();
    return is_string($token) && !empty($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $token);
}

function redirect(string $to): never
{
    header('Location: ' . $to);
    exit;
}

function icon(string $name, string $class = 'icon'): string
{
    return '<svg class="' . e($class) . '" aria-hidden="true"><use href="#i-' . e($name) . '"></use></svg>';
}

function icon_sprite(): string
{
    return (string) file_get_contents(APP_ROOT . '/assets/icons/sprite.svg');
}

function asset(string $path): string
{
    $file = APP_ROOT . '/assets/' . $path;
    $v = is_file($file) ? substr(md5((string) filemtime($file) . APP_VERSION), 0, 8) : APP_VERSION;
    return 'assets/' . $path . '?v=' . $v;
}

require __DIR__ . '/db.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/trips.php';
require __DIR__ . '/shop.php';

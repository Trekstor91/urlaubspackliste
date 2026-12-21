<?php
declare(strict_types=1);

const REMEMBER_COOKIE = 'packliste_rm';
const REMEMBER_DAYS = 365;
const VAULT_MINUTES = 15;

function current_user(): ?array
{
    static $user = false;
    if ($user !== false) {
        return $user;
    }
    start_session();
    $user = null;
    if (empty($_SESSION['uid'])) {
        remember_login();
    }
    if (!empty($_SESSION['uid'])) {
        $row = q('SELECT id, username, display_name, is_admin, pin_hash FROM {users} WHERE id = ?', [$_SESSION['uid']])->fetch();
        if ($row) {
            $row['has_pin'] = $row['pin_hash'] !== null;
            unset($row['pin_hash']);
            $user = $row;
        } else {
            unset($_SESSION['uid']);
        }
    }
    return $user;
}

function require_installed(): void
{
    if (!is_installed()) {
        redirect('setup.php');
    }
}

function require_login(): array
{
    require_installed();
    $u = current_user();
    if (!$u) {
        redirect('login.php');
    }
    return $u;
}

function is_valid_pin(string $pin): bool
{
    return (bool) preg_match('/^\d{6}$/', $pin);
}

/** Returns an error message for a weak or malformed PIN, or null. */
function pin_problem(string $pin): ?string
{
    if (!is_valid_pin($pin)) {
        return 'Die PIN muss aus genau 6 Ziffern bestehen.';
    }
    if (preg_match('/^(\d)\1{5}$/', $pin) || in_array($pin, ['123456', '654321', '012345', '543210', '123123', '121212'], true)) {
        return 'Diese PIN ist zu leicht zu erraten. Bitte wähle eine andere.';
    }
    return null;
}

/** Seconds the account is still locked, 0 if not. */
function user_lock_seconds(?array $row): int
{
    if (!$row || empty($row['locked_until'])) {
        return 0;
    }
    return max(0, strtotime($row['locked_until']) - time());
}

/**
 * Login with username and PIN. Users without a PIN yet may log in with their old password once
 * (then they are asked to set a PIN). Failed attempts lock the account: 5 → 5 min, 10 → 1 h, 15+ → 24 h.
 * Returns ['ok' => bool, 'error' => ?string].
 */
function attempt_login(string $username, string $secret, bool $remember): array
{
    start_session();
    $row = q('SELECT id, password_hash, pin_hash, login_fails, locked_until FROM {users} WHERE username = ?', [$username])->fetch();
    $wait = user_lock_seconds($row ?: null);
    if ($wait > 0) {
        return ['ok' => false, 'error' => 'Zu viele Fehlversuche. Das Konto ist noch ' . lock_text($wait) . ' gesperrt.'];
    }
    // Per-session brake, also for unknown usernames.
    $fails = $_SESSION['login_fails'] ?? 0;
    if ($fails >= 5 && (time() - ($_SESSION['login_last_fail'] ?? 0)) < 60) {
        return ['ok' => false, 'error' => 'Zu viele Fehlversuche. Bitte warte eine Minute.'];
    }

    $ok = false;
    $needsPin = false;
    if ($row) {
        if ($row['pin_hash'] !== null) {
            $ok = is_valid_pin($secret) && password_verify($secret, $row['pin_hash']);
        } else {
            $ok = password_verify($secret, $row['password_hash']);
            $needsPin = $ok;
        }
    } else {
        password_verify($secret, '$2y$12$L98GaR7NRA9g9c2BPJupze38QB0KwfPBms9wjDoiC2RV1ZecBeQWy'); // even out timing
    }

    if (!$ok) {
        $_SESSION['login_fails'] = $fails + 1;
        $_SESSION['login_last_fail'] = time();
        if ($row) {
            $n = (int) $row['login_fails'] + 1;
            $lock = $n >= 15 ? 86400 : ($n >= 10 ? 3600 : ($n % 5 === 0 ? 300 : 0));
            q('UPDATE {users} SET login_fails = ?, locked_until = ? WHERE id = ?', [$n, $lock ? date('Y-m-d H:i:s', time() + $lock) : null, $row['id']]);
            if ($lock) {
                return ['ok' => false, 'error' => 'Zu viele Fehlversuche. Das Konto ist jetzt ' . lock_text($lock) . ' gesperrt.'];
            }
        }
        return ['ok' => false, 'error' => 'Benutzername oder PIN stimmen nicht.'];
    }

    session_regenerate_id(true);
    $_SESSION['uid'] = (int) $row['id'];
    $_SESSION['login_fails'] = 0;
    unset($_SESSION['vault_until']);
    q('UPDATE {users} SET login_fails = 0, locked_until = NULL WHERE id = ?', [$row['id']]);
    if ($needsPin) {
        $_SESSION['must_set_pin'] = true;
    }
    if ($remember) {
        remember_issue((int) $row['id']);
    }
    return ['ok' => true, 'error' => null];
}

function lock_text(int $sec): string
{
    if ($sec >= 3600) {
        $h = (int) ceil($sec / 3600);
        return $h === 1 ? 'eine Stunde' : $h . ' Stunden';
    }
    $m = (int) ceil($sec / 60);
    return $m === 1 ? 'eine Minute' : $m . ' Minuten';
}

function cookie_secure(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function set_remember_cookie(string $value, int $expires): void
{
    setcookie(REMEMBER_COOKIE, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => cookie_secure(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Create a long-lived login token (selector:validator; only a hash of the validator is stored). */
function remember_issue(int $uid): void
{
    $selector = bin2hex(random_bytes(12));
    $validator = bin2hex(random_bytes(32));
    $expires = time() + REMEMBER_DAYS * 86400;
    q('INSERT INTO {auth_tokens} (selector, validator_hash, user_id, expires_at) VALUES (?,?,?,?)',
        [$selector, hash('sha256', $validator), $uid, date('Y-m-d H:i:s', $expires)]);
    q('DELETE FROM {auth_tokens} WHERE expires_at < NOW()');
    set_remember_cookie($selector . ':' . $validator, $expires);
}

/** Log in from the remember-me cookie. */
function remember_login(): void
{
    $c = $_COOKIE[REMEMBER_COOKIE] ?? '';
    if (!is_string($c) || !preg_match('/^([a-f0-9]{24}):([a-f0-9]{64})$/', $c, $m)) {
        return;
    }
    try {
        $row = q('SELECT * FROM {auth_tokens} WHERE selector = ?', [$m[1]])->fetch();
    } catch (Throwable) {
        return; // e.g. before the migration ran
    }
    if (!$row || strtotime($row['expires_at']) < time() || !hash_equals($row['validator_hash'], hash('sha256', $m[2]))) {
        if ($row) {
            q('DELETE FROM {auth_tokens} WHERE selector = ?', [$m[1]]);
        }
        set_remember_cookie('', time() - 3600);
        return;
    }
    session_regenerate_id(true);
    $_SESSION['uid'] = (int) $row['user_id'];
    // Not rotated on every use (parallel requests of the home-screen app would log each other out);
    // a fresh token is issued once the current one gets close to its end.
    if (strtotime($row['expires_at']) - time() < 30 * 86400) {
        remember_issue((int) $row['user_id']);
    }
}

/** Remove the token of this device (logout). */
function remember_forget(): void
{
    $c = $_COOKIE[REMEMBER_COOKIE] ?? '';
    if (is_string($c) && preg_match('/^([a-f0-9]{24}):/', $c, $m)) {
        try {
            q('DELETE FROM {auth_tokens} WHERE selector = ?', [$m[1]]);
        } catch (Throwable) {
        }
    }
    set_remember_cookie('', time() - 3600);
}

/** Sign out every other device of a user (after a PIN change). */
function remember_revoke_others(int $uid): void
{
    $c = $_COOKIE[REMEMBER_COOKIE] ?? '';
    $keep = is_string($c) && preg_match('/^([a-f0-9]{24}):/', $c, $m) ? $m[1] : '';
    q('DELETE FROM {auth_tokens} WHERE user_id = ? AND selector <> ?', [$uid, $keep]);
}

// ---------- Vault: the emergency folder is protected by an extra password ----------

function vault_is_set(): bool
{
    return setting('vault_hash') !== null;
}

function vault_unlocked(): bool
{
    start_session();
    return vault_is_set() && ($_SESSION['vault_until'] ?? 0) > time();
}

function vault_lock_seconds(): int
{
    return max(0, (int) (setting('vault_locked_until') ?? 0) - time());
}

/** Returns null on success or an error message. Needs a writable session. */
function vault_unlock(string $password): ?string
{
    $wait = vault_lock_seconds();
    if ($wait > 0) {
        return 'Zu viele Fehlversuche. Die Notfallmappe ist noch ' . lock_text($wait) . ' gesperrt.';
    }
    $hash = setting('vault_hash');
    if ($hash === null) {
        return 'Es ist noch kein Passwort für die Notfallmappe festgelegt.';
    }
    if (!password_verify($password, $hash)) {
        $n = (int) (setting('vault_fails') ?? 0) + 1;
        set_setting('vault_fails', (string) $n);
        if ($n % 5 === 0) {
            $lock = $n >= 15 ? 86400 : ($n >= 10 ? 3600 : 300);
            set_setting('vault_locked_until', (string) (time() + $lock));
            return 'Zu viele Fehlversuche. Die Notfallmappe ist jetzt ' . lock_text($lock) . ' gesperrt.';
        }
        return 'Das Passwort der Notfallmappe stimmt nicht.';
    }
    set_setting('vault_fails', '0');
    $_SESSION['vault_until'] = time() + VAULT_MINUTES * 60;
    return null;
}

<?php
declare(strict_types=1);

function current_user(): ?array
{
    static $user = false;
    if ($user !== false) {
        return $user;
    }
    start_session();
    $user = null;
    if (!empty($_SESSION['uid'])) {
        $row = q('SELECT id, username, display_name, is_admin FROM {users} WHERE id = ?', [$_SESSION['uid']])->fetch();
        $user = $row ?: null;
        if (!$row) {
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

function attempt_login(string $username, string $password): bool
{
    start_session();
    // Simple brute-force brake per session.
    $fails = $_SESSION['login_fails'] ?? 0;
    if ($fails >= 5 && (time() - ($_SESSION['login_last_fail'] ?? 0)) < 60) {
        return false;
    }
    $row = q('SELECT id, password_hash FROM {users} WHERE username = ?', [$username])->fetch();
    if ($row && password_verify($password, $row['password_hash'])) {
        session_regenerate_id(true);
        $_SESSION['uid'] = (int) $row['id'];
        $_SESSION['login_fails'] = 0;
        if (password_needs_rehash($row['password_hash'], PASSWORD_DEFAULT)) {
            q('UPDATE {users} SET password_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $row['id']]);
        }
        return true;
    }
    $_SESSION['login_fails'] = $fails + 1;
    $_SESSION['login_last_fail'] = time();
    return false;
}

function login_locked(): bool
{
    start_session();
    return ($_SESSION['login_fails'] ?? 0) >= 5 && (time() - ($_SESSION['login_last_fail'] ?? 0)) < 60;
}

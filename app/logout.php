<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';

start_session();
if ($_SERVER['REQUEST_METHOD'] === 'POST' && check_csrf($_POST['csrf'] ?? null)) {
    if (is_installed()) {
        remember_forget();
    }
    $_SESSION = [];
    session_destroy();
}
redirect('login.php');

<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/layout.php';

require_installed();
if (current_user()) {
    redirect('index.php');
}

$error = '';
$username = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim((string) ($_POST['username'] ?? ''));
    $password = (string) ($_POST['password'] ?? '');
    if (!check_csrf($_POST['csrf'] ?? null)) {
        $error = 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.';
    } elseif (login_locked()) {
        $error = 'Zu viele Fehlversuche. Bitte warte eine Minute und versuche es dann erneut.';
    } elseif (attempt_login($username, $password)) {
        redirect('index.php');
    } else {
        $error = 'Benutzername oder Passwort stimmen nicht. Prüfe die Schreibweise und versuche es erneut.';
    }
}

page_head('Anmelden', 'page-auth');
auth_shell_start('Schön, dass du da bist', 'Melde dich an, um eure Packlisten zu sehen.');
?>
    <?php if ($error): ?>
      <div class="alert alert--error" role="alert"><?= icon('circle-alert') ?><p><?= e($error) ?></p></div>
    <?php endif; ?>
    <form method="post" class="setup" data-busy-form>
      <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
      <div class="field">
        <label for="f-username">Benutzername</label>
        <input id="f-username" name="username" type="text" value="<?= e($username) ?>" autocomplete="username" autocapitalize="off" required autofocus>
      </div>
      <div class="field">
        <label for="f-password">Passwort</label>
        <input id="f-password" name="password" type="password" autocomplete="current-password" required>
      </div>
      <button class="btn btn--primary btn--lg btn--block" type="submit">
        <span class="btn__label">Anmelden</span><?= icon('chevron-right') ?>
      </button>
      <p class="setup__note"><?= icon('lock', 'icon icon--sm') ?> Noch kein Konto? Der Admin kann dir eins anlegen.</p>
    </form>
<?php
auth_shell_end();
page_foot(['auth.js']);

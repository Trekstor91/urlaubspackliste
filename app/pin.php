<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/layout.php';

/* Set the 6-digit PIN (required once for accounts that still use a password). */
$me = require_login();
if ($me['has_pin'] && empty($_SESSION['must_set_pin'])) {
    redirect('index.php');
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $pin = preg_replace('/\D/', '', (string) ($_POST['pin'] ?? ''));
    $pin2 = preg_replace('/\D/', '', (string) ($_POST['pin2'] ?? ''));
    if (!check_csrf($_POST['csrf'] ?? null)) {
        $error = 'Die Sitzung ist abgelaufen. Bitte erneut versuchen.';
    } elseif ($p = pin_problem($pin)) {
        $error = $p;
    } elseif ($pin !== $pin2) {
        $error = 'Die beiden PINs stimmen nicht überein.';
    } else {
        q('UPDATE {users} SET pin_hash = ? WHERE id = ?', [password_hash($pin, PASSWORD_DEFAULT), $me['id']]);
        remember_revoke_others((int) $me['id']);
        unset($_SESSION['must_set_pin']);
        redirect('index.php?pin=1');
    }
}

page_head('PIN festlegen', 'page-auth');
auth_shell_start('Neu: Anmelden mit PIN', 'Lege eine 6-stellige PIN fest. Ab sofort meldest du dich damit statt mit deinem Passwort an.');
?>
    <?php if ($error): ?>
      <div class="alert alert--error" role="alert"><?= icon('circle-alert') ?><p><?= e($error) ?></p></div>
    <?php endif; ?>
    <form method="post" class="setup" data-busy-form>
      <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
      <input type="text" name="username" value="<?= e($me['username']) ?>" autocomplete="username" hidden>
      <div class="field">
        <label for="f-pin">Neue PIN</label>
        <input id="f-pin" class="pin-input" name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required autofocus>
        <p class="field__hint">Genau 6 Ziffern, nicht 123456 oder 111111.</p>
      </div>
      <div class="field">
        <label for="f-pin2">PIN wiederholen</label>
        <input id="f-pin2" class="pin-input" name="pin2" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required>
      </div>
      <button class="btn btn--primary btn--lg btn--block" type="submit">
        <span class="btn__label">PIN speichern</span><?= icon('chevron-right') ?>
      </button>
    </form>
<?php
auth_shell_end();
page_foot(['auth.js']);

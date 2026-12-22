<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/layout.php';

require_installed();
// Coming from an invitation: after signing in, continue there.
$code = normalize_code((string) ($_POST['code'] ?? $_GET['code'] ?? ''));
$after = $code !== '' ? 'join.php?code=' . $code : 'index.php';
if (current_user()) {
    redirect($after);
}

$error = '';
$username = '';
$usePassword = isset($_GET['passwort']) || !empty($_POST['legacy']);
$remember = true;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim((string) ($_POST['username'] ?? ''));
    $secret = (string) ($_POST['pin'] ?? '');
    $remember = !empty($_POST['remember']);
    if (!check_csrf($_POST['csrf'] ?? null)) {
        $error = 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.';
    } else {
        $res = attempt_login($username, $usePassword ? $secret : preg_replace('/\D/', '', $secret), $remember);
        if ($res['ok']) {
            redirect(empty($_SESSION['must_set_pin']) ? $after : 'pin.php');
        }
        $error = $res['error'];
    }
}

$tripInvite = $code !== '' ? find_trip_invite($code) : null;
page_head('Anmelden', 'page-auth');
auth_shell_start('Schön, dass du da bist', 'Melde dich mit deinem Benutzernamen und deiner 6-stelligen PIN an.');
?>
    <?php if ($error): ?>
      <div class="alert alert--error" role="alert"><?= icon('circle-alert') ?><p><?= e($error) ?></p></div>
    <?php endif; ?>
    <?php if ($tripInvite): ?>
      <div class="alert alert--warn"><?= icon('users') ?><p>Ihr seid zum gemeinsamen Urlaub „<?= e($tripInvite['name']) ?>“ eingeladen. Melde dich an, um mitzufahren. Noch kein Konto? Dann braucht ihr zuerst einen Einladungscode für eine eigene Familie vom Betreiber der App – danach öffnest du diesen Link noch einmal.</p></div>
    <?php endif; ?>
    <form method="post" class="setup" data-busy-form>
      <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
      <?php if ($usePassword): ?><input type="hidden" name="legacy" value="1"><?php endif; ?>
      <?php if ($code !== ''): ?><input type="hidden" name="code" value="<?= e($code) ?>"><?php endif; ?>
      <div class="field">
        <label for="f-username">Benutzername</label>
        <input id="f-username" name="username" type="text" value="<?= e($username) ?>" autocomplete="username" autocapitalize="off" required <?= $username === '' ? 'autofocus' : '' ?>>
      </div>
      <div class="field">
        <?php if ($usePassword): ?>
          <label for="f-pin">Bisheriges Passwort</label>
          <input id="f-pin" name="pin" type="password" autocomplete="current-password" required <?= $username !== '' ? 'autofocus' : '' ?>>
          <p class="field__hint">Nur für die erste Anmeldung nach dem Update – danach legst du deine PIN fest.</p>
        <?php else: ?>
          <label for="f-pin">PIN</label>
          <input id="f-pin" class="pin-input" name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="current-password" required <?= $username !== '' ? 'autofocus' : '' ?>>
        <?php endif; ?>
      </div>
      <label class="check-row">
        <input type="checkbox" name="remember" value="1" <?= $remember ? 'checked' : '' ?>>
        <span class="check-row__box"><?= icon('check', 'icon icon--xs') ?></span>
        <span>Angemeldet bleiben<small style="display:block;color:var(--ink-3)">Auf diesem Gerät für ein Jahr – nicht auf fremden Geräten verwenden.</small></span>
      </label>
      <button class="btn btn--primary btn--lg btn--block" type="submit">
        <span class="btn__label">Anmelden</span><?= icon('chevron-right') ?>
      </button>
      <p class="setup__note"><?= icon('lock', 'icon icon--sm') ?>
        <?php if ($usePassword): ?><a href="login.php">Mit PIN anmelden</a>
        <?php else: ?>Noch keine PIN? <a href="login.php?passwort=1">Mit bisherigem Passwort anmelden</a><?php endif; ?>
      </p>
      <p class="setup__note"><?= icon('users', 'icon icon--sm') ?> Neu hier? <a href="join.php">Einladungscode einlösen</a></p>
    </form>
<?php
auth_shell_end();
page_foot(['auth.js']);

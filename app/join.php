<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/layout.php';

/*
 * Redeem an invitation code.
 *   join.php?code=ABCD-EFGH-JKLM
 * Not signed in: create an account (and, for a "new family" invite, the family).
 * Signed in: join the family / found the new family with the existing account.
 */
require_installed();
start_session();
$me = current_user();

$code = normalize_code((string) ($_POST['code'] ?? $_GET['code'] ?? ''));
if ($code !== '' && find_trip_invite($code)) {
    // Invitation to a shared trip: the family of the signed-in person confirms it in the app.
    redirect($me ? 'index.php?mitfahren=' . $code : 'login.php?code=' . $code);
}
$inv = $code !== '' ? find_invite($code) : null;
$error = '';
if ($code !== '' && !$inv) {
    $error = 'Dieser Einladungscode ist ungültig, abgelaufen oder schon verbraucht.';
}
$v = ['display_name' => '', 'username' => '', 'family_name' => ''];

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $inv && !empty($_POST['go'])) {
    foreach ($v as $k => $_) {
        $v[$k] = trim((string) ($_POST[$k] ?? ''));
    }
    $newFamily = $inv['family_id'] === null;
    if (!check_csrf($_POST['csrf'] ?? null)) {
        $error = 'Die Sitzung ist abgelaufen. Bitte erneut versuchen.';
    } elseif ($newFamily && ($v['family_name'] === '' || mb_strlen($v['family_name']) > 100)) {
        $error = 'Bitte gib einen Namen für eure Familie an (max. 100 Zeichen).';
    } elseif ($me) {
        if (!$newFamily && q('SELECT 1 FROM {family_members} WHERE family_id = ? AND user_id = ?', [$inv['family_id'], $me['id']])->fetchColumn()) {
            switch_family((int) $inv['family_id']);
            redirect('index.php');
        }
        try {
            $fid = redeem_invite($inv, (int) $me['id'], $newFamily ? $v['family_name'] : null);
            switch_family($fid);
            redirect('index.php?family=1');
        } catch (RuntimeException $e) {
            $error = $e->getMessage();
        }
    } else {
        $pin = preg_replace('/\D/', '', (string) ($_POST['pin'] ?? ''));
        $pin2 = preg_replace('/\D/', '', (string) ($_POST['pin2'] ?? ''));
        if ($v['display_name'] === '' || mb_strlen($v['display_name']) > 100) {
            $error = 'Bitte gib deinen Namen an (max. 100 Zeichen).';
        } elseif (!preg_match('/^[A-Za-z0-9._\-]{3,60}$/', $v['username'])) {
            $error = 'Benutzername: 3–60 Zeichen, nur Buchstaben, Ziffern, . _ -';
        } elseif (q('SELECT 1 FROM {users} WHERE username = ?', [$v['username']])->fetchColumn()) {
            $error = 'Diesen Benutzernamen gibt es schon. Bitte wähle einen anderen – oder melde dich an, falls es deiner ist.';
        } elseif ($p = pin_problem($pin)) {
            $error = $p;
        } elseif ($pin !== $pin2) {
            $error = 'Die beiden PINs stimmen nicht überein.';
        } else {
            try {
                q('INSERT INTO {users} (username, display_name, password_hash, pin_hash, is_admin) VALUES (?,?,?,?,0)',
                    [$v['username'], $v['display_name'], password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), password_hash($pin, PASSWORD_DEFAULT)]);
                $uid = (int) db()->lastInsertId();
                try {
                    $fid = redeem_invite($inv, $uid, $newFamily ? $v['family_name'] : null);
                } catch (Throwable $e) {
                    q('DELETE FROM {users} WHERE id = ?', [$uid]);
                    throw $e;
                }
                q('UPDATE {users} SET last_family_id = ? WHERE id = ?', [$fid, $uid]);
                $res = attempt_login($v['username'], $pin, !empty($_POST['remember']));
                redirect($res['ok'] ? 'index.php?family=1' : 'login.php');
            } catch (RuntimeException $e) {
                $error = $e->getMessage();
            }
        }
    }
}

$pretty = $code !== '' ? implode('-', str_split($code, 4)) : '';
page_head('Einladung', 'page-auth');
if (!$inv) {
    auth_shell_start('Einladung einlösen', 'Gib den Einladungscode ein, den du bekommen hast.');
} elseif ($inv['family_id'] === null) {
    auth_shell_start('Eigene Familie anlegen', 'Mit dieser Einladung legst du eine neue Familie mit eigenen Urlauben an. Du wirst ihr Admin und kannst weitere Mitglieder einladen.');
} else {
    auth_shell_start('Einladung: „' . $inv['family_name'] . '“', 'Du wurdest eingeladen, die Urlaube dieser Familie mitzuplanen.');
}
?>
    <?php if ($error): ?>
      <div class="alert alert--error" role="alert"><?= icon('circle-alert') ?><p><?= e($error) ?></p></div>
    <?php endif; ?>
    <?php if (!$inv): ?>
    <form method="get" class="setup" data-busy-form>
      <div class="field">
        <label for="f-code">Einladungscode</label>
        <input id="f-code" name="code" type="text" value="<?= e($pretty) ?>" autocapitalize="characters" autocomplete="off" placeholder="XXXX-XXXX-XXXX" required autofocus>
      </div>
      <button class="btn btn--primary btn--lg btn--block" type="submit"><span class="btn__label">Weiter</span><?= icon('chevron-right') ?></button>
      <p class="setup__note"><?= icon('lock', 'icon icon--sm') ?> <?= $me ? '<a href="index.php">Zurück zur App</a>' : 'Schon ein Konto? <a href="login.php">Anmelden</a>' ?></p>
    </form>
    <?php else: ?>
    <form method="post" class="setup" data-busy-form>
      <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
      <input type="hidden" name="code" value="<?= e($code) ?>">
      <input type="hidden" name="go" value="1">
      <?php if ($inv['family_id'] === null): ?>
      <div class="field">
        <label for="f-fam">Name eurer Familie</label>
        <input id="f-fam" name="family_name" type="text" maxlength="100" value="<?= e($v['family_name']) ?>" placeholder="z. B. Familie Muster" required autofocus>
      </div>
      <?php endif; ?>
      <?php if ($me): ?>
        <p class="field__hint">Angemeldet als <strong><?= e($me['display_name']) ?></strong> (<?= e($me['username']) ?>). Deine bisherigen Familien bleiben erhalten – du kannst in der App zwischen ihnen wechseln.</p>
        <button class="btn btn--primary btn--lg btn--block" type="submit">
          <span class="btn__label"><?= $inv['family_id'] === null ? 'Familie anlegen' : 'Beitreten' ?></span><?= icon('chevron-right') ?>
        </button>
        <p class="setup__note"><a href="index.php">Abbrechen</a> · <a href="logout.php">Anderes Konto verwenden</a></p>
      <?php else: ?>
      <div class="field">
        <label for="f-name">Dein Name</label>
        <input id="f-name" name="display_name" type="text" maxlength="100" value="<?= e($v['display_name']) ?>" autocomplete="name" required <?= $inv['family_id'] !== null ? 'autofocus' : '' ?>>
      </div>
      <div class="field">
        <label for="f-user">Benutzername</label>
        <input id="f-user" name="username" type="text" maxlength="60" value="<?= e($v['username']) ?>" autocomplete="username" autocapitalize="off" pattern="[A-Za-z0-9._\-]{3,60}" required>
        <p class="field__hint">3–60 Zeichen: Buchstaben, Ziffern, Punkt, Unterstrich, Bindestrich.</p>
      </div>
      <div class="field">
        <label for="f-pin">PIN</label>
        <input id="f-pin" class="pin-input" name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required>
        <p class="field__hint">Genau 6 Ziffern, nicht 123456 oder 111111.</p>
      </div>
      <div class="field">
        <label for="f-pin2">PIN wiederholen</label>
        <input id="f-pin2" class="pin-input" name="pin2" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required>
      </div>
      <label class="check-row">
        <input type="checkbox" name="remember" value="1" checked>
        <span class="check-row__box"><?= icon('check', 'icon icon--xs') ?></span>
        <span>Angemeldet bleiben<small style="display:block;color:var(--ink-3)">Auf diesem Gerät für ein Jahr.</small></span>
      </label>
      <button class="btn btn--primary btn--lg btn--block" type="submit">
        <span class="btn__label">Konto erstellen</span><?= icon('chevron-right') ?>
      </button>
      <p class="setup__note"><?= icon('lock', 'icon icon--sm') ?> Schon ein Konto? <a href="login.php?code=<?= e($code) ?>">Anmelden und Einladung annehmen</a></p>
      <?php endif; ?>
    </form>
    <?php endif; ?>
<?php
auth_shell_end();
page_foot(['auth.js']);

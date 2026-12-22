<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/layout.php';
require __DIR__ . '/inc/seed.php';

if (is_installed()) {
    redirect('index.php');
}

start_session();
$errors = [];
$v = [
    'db_host' => 'localhost',
    'db_port' => '3306',
    'db_name' => '',
    'db_user' => '',
    'db_prefix' => 'pl_',
    'admin_user' => '',
    'admin_name' => '',
    'seed' => '1',
];

$configDir = APP_ROOT . '/config';
$writable = is_dir($configDir) ? is_writable($configDir) : is_writable(APP_ROOT);
$hasPdo = extension_loaded('pdo_mysql');

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    foreach ($v as $k => $_) {
        $v[$k] = trim((string) ($_POST[$k] ?? ''));
    }
    $v['seed'] = isset($_POST['seed']) ? '1' : '';
    $dbPass = (string) ($_POST['db_pass'] ?? '');
    $pw = (string) ($_POST['admin_pass'] ?? '');
    $pw2 = (string) ($_POST['admin_pass2'] ?? '');

    if (!check_csrf($_POST['csrf'] ?? null)) {
        $errors['form'] = 'Die Sitzung ist abgelaufen. Bitte das Formular erneut absenden.';
    }
    if ($v['db_host'] === '') $errors['db_host'] = 'Bitte einen Datenbank-Host angeben.';
    if (!ctype_digit($v['db_port'])) $errors['db_port'] = 'Der Port muss eine Zahl sein.';
    if (!preg_match('/^[A-Za-z0-9_\-$]{1,64}$/', $v['db_name'])) $errors['db_name'] = 'Erlaubt sind Buchstaben, Ziffern, _ und -.';
    if ($v['db_user'] === '') $errors['db_user'] = 'Bitte den Datenbank-Benutzer angeben.';
    if (!preg_match('/^[A-Za-z0-9_]{0,20}$/', $v['db_prefix'])) $errors['db_prefix'] = 'Nur Buchstaben, Ziffern und _ (max. 20).';
    if (!preg_match('/^[A-Za-z0-9._\-]{3,60}$/', $v['admin_user'])) $errors['admin_user'] = '3–60 Zeichen: Buchstaben, Ziffern, . _ -';
    if ($v['admin_name'] === '') $errors['admin_name'] = 'Wie sollen wir dich nennen?';
    $pw = preg_replace('/\D/', '', $pw);
    $pw2 = preg_replace('/\D/', '', $pw2);
    if ($pinErr = pin_problem($pw)) $errors['admin_pass'] = $pinErr;
    elseif ($pw !== $pw2) $errors['admin_pass2'] = 'Die PINs stimmen nicht überein.';
    if (!$writable) $errors['form'] = 'Der Ordner „config“ ist nicht beschreibbar. Bitte Schreibrechte setzen (z. B. 755/775) und erneut versuchen.';
    if (!$hasPdo) $errors['form'] = 'Die PHP-Erweiterung pdo_mysql fehlt auf dem Server.';

    if (!$errors) {
        $cfg = [
            'db_host' => $v['db_host'],
            'db_port' => (int) $v['db_port'],
            'db_name' => $v['db_name'],
            'db_user' => $v['db_user'],
            'db_pass' => $dbPass,
            'db_prefix' => $v['db_prefix'],
            'installed_at' => date('c'),
        ];
        try {
            try {
                $pdo = db_connect($cfg);
            } catch (PDOException $ex) {
                // 1049 = unknown database → try to create it.
                if ((int) ($ex->errorInfo[1] ?? 0) !== 1049) {
                    throw $ex;
                }
                $tmp = new PDO(
                    sprintf('mysql:host=%s;port=%d;charset=utf8mb4', $cfg['db_host'], $cfg['db_port']),
                    $cfg['db_user'],
                    $cfg['db_pass'],
                    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
                );
                $tmp->exec('CREATE DATABASE `' . $cfg['db_name'] . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
                $pdo = db_connect($cfg);
            }
            $existing = $pdo->query("SHOW TABLES LIKE " . $pdo->quote(str_replace('_', '\\_', $cfg['db_prefix']) . 'users'))->fetchColumn();
            if ($existing && (int) $pdo->query('SELECT COUNT(*) FROM `' . $cfg['db_prefix'] . 'users`')->fetchColumn() > 0) {
                $errors['db_prefix'] = 'In dieser Datenbank existiert bereits eine Packliste mit diesem Präfix. Wähle ein anderes Präfix oder eine leere Datenbank.';
            } else {
                foreach (schema_sql($cfg['db_prefix']) as $sql) {
                    $pdo->exec($sql);
                }
                migrate($pdo, $cfg['db_prefix']);
                $st = $pdo->prepare('INSERT INTO `' . $cfg['db_prefix'] . 'users` (username, display_name, password_hash, pin_hash, is_admin) VALUES (?,?,?,?,1)');
                $st->execute([$v['admin_user'], $v['admin_name'], password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), password_hash($pw, PASSWORD_DEFAULT)]);
                $uid = (int) $pdo->lastInsertId();

                // The admin runs the app (operator) and is admin of the first family.
                $pre = $cfg['db_prefix'];
                $pdo->prepare('INSERT INTO `' . $pre . 'families` (name) VALUES (?)')->execute(['Familie ' . $v['admin_name']]);
                $fid = (int) $pdo->lastInsertId();
                $pdo->prepare('INSERT INTO `' . $pre . 'family_members` (family_id, user_id, role) VALUES (?,?,\'admin\')')->execute([$fid, $uid]);
                $pdo->prepare('UPDATE `' . $pre . 'users` SET last_family_id = ? WHERE id = ?')->execute([$fid, $uid]);

                if ($v['seed']) {
                    seed_example_trip($pdo, $cfg['db_prefix'], $uid);
                    $pdo->prepare('UPDATE `' . $pre . 'trips` SET family_id = ? WHERE family_id IS NULL')->execute([$fid]);
                    $pdo->prepare('UPDATE `' . $pre . 'categories` SET family_id = ? WHERE family_id IS NULL')->execute([$fid]);
                }

                if (!is_dir($configDir)) {
                    mkdir($configDir, 0755, true);
                }
                $php = "<?php\n// Automatisch erzeugt durch setup.php – nicht ins Repository einchecken.\nreturn " . var_export($cfg, true) . ";\n";
                if (file_put_contents(CONFIG_FILE, $php, LOCK_EX) === false) {
                    throw new RuntimeException('Konfiguration konnte nicht gespeichert werden.');
                }
                @chmod(CONFIG_FILE, 0640);
                session_regenerate_id(true);
                $_SESSION['uid'] = $uid;
                redirect('index.php?welcome=1');
            }
        } catch (PDOException $ex) {
            $code = (int) ($ex->errorInfo[1] ?? 0);
            $errors['form'] = match ($code) {
                1045 => 'Zugriff verweigert: Benutzername oder Passwort der Datenbank stimmen nicht.',
                1044 => 'Der Datenbank-Benutzer hat keine Rechte auf diese Datenbank.',
                2002, 2005 => 'Der Datenbank-Server ist unter diesem Host/Port nicht erreichbar.',
                default => 'Datenbankfehler: ' . $ex->getMessage(),
            };
        } catch (Throwable $ex) {
            $errors['form'] = $ex->getMessage();
        }
    }
}

function field(string $name, string $label, array $v, array $errors, string $type = 'text', string $hint = '', array $attrs = []): void
{
    $id = 'f-' . $name;
    $err = $errors[$name] ?? '';
    $value = $type === 'password' ? '' : ($v[$name] ?? '');
    $extra = '';
    foreach ($attrs as $k => $a) {
        $extra .= ' ' . $k . '="' . e((string) $a) . '"';
    }
    echo '<div class="field' . ($err ? ' has-error' : '') . '">';
    echo '<label for="' . $id . '">' . e($label) . '</label>';
    echo '<input id="' . $id . '" name="' . e($name) . '" type="' . e($type) . '" value="' . e($value) . '"' . $extra
        . ($err ? ' aria-invalid="true" aria-describedby="' . $id . '-err"' : ($hint ? ' aria-describedby="' . $id . '-hint"' : '')) . '>';
    if ($err) {
        echo '<p class="field__error" id="' . $id . '-err">' . icon('circle-alert', 'icon icon--xs') . e($err) . '</p>';
    } elseif ($hint) {
        echo '<p class="field__hint" id="' . $id . '-hint">' . e($hint) . '</p>';
    }
    echo '</div>';
}

page_head('Einrichtung', 'page-auth');
auth_shell_start('Willkommen an Bord', 'Zwei kurze Schritte: Datenbank verbinden und dein Admin-Konto anlegen. Danach kannst du den ersten Urlaub packen.');
?>
    <?php if (!empty($errors['form'])): ?>
      <div class="alert alert--error" role="alert"><?= icon('circle-alert') ?><p><?= e($errors['form']) ?></p></div>
    <?php elseif (!$writable || !$hasPdo): ?>
      <div class="alert alert--warn" role="status"><?= icon('circle-alert') ?><p>
        <?= !$hasPdo ? 'Die PHP-Erweiterung pdo_mysql ist nicht aktiv.' : 'Der Ordner „config“ ist nicht beschreibbar – die Einrichtung kann die Zugangsdaten sonst nicht speichern.' ?>
      </p></div>
    <?php endif; ?>
    <form method="post" class="setup" novalidate data-busy-form>
      <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
      <fieldset class="setup__step">
        <legend><span class="step-no">1</span> Datenbank</legend>
        <div class="grid-2">
          <?php field('db_host', 'Host', $v, $errors, 'text', '', ['autocomplete' => 'off', 'required' => 'required']); ?>
          <?php field('db_port', 'Port', $v, $errors, 'text', '', ['inputmode' => 'numeric']); ?>
        </div>
        <?php field('db_name', 'Datenbankname', $v, $errors, 'text', 'Existiert sie noch nicht, wird sie angelegt (sofern der Benutzer das darf).', ['required' => 'required', 'autocomplete' => 'off']); ?>
        <div class="grid-2">
          <?php field('db_user', 'DB-Benutzer', $v, $errors, 'text', '', ['required' => 'required', 'autocomplete' => 'off']); ?>
          <?php field('db_pass', 'DB-Passwort', $v, $errors, 'password', '', ['autocomplete' => 'new-password']); ?>
        </div>
        <?php field('db_prefix', 'Tabellen-Präfix', $v, $errors, 'text', 'Praktisch, wenn sich mehrere Apps eine Datenbank teilen.'); ?>
      </fieldset>
      <fieldset class="setup__step">
        <legend><span class="step-no">2</span> Admin-Konto</legend>
        <div class="grid-2">
          <?php field('admin_name', 'Anzeigename', $v, $errors, 'text', '', ['required' => 'required', 'autocomplete' => 'name']); ?>
          <?php field('admin_user', 'Benutzername', $v, $errors, 'text', '', ['required' => 'required', 'autocomplete' => 'username', 'autocapitalize' => 'off']); ?>
        </div>
        <div class="grid-2">
          <?php field('admin_pass', 'PIN (6 Ziffern)', $v, $errors, 'password', 'Damit meldest du dich an.', ['required' => 'required', 'autocomplete' => 'new-password', 'inputmode' => 'numeric', 'maxlength' => '6', 'pattern' => '[0-9]{6}']); ?>
          <?php field('admin_pass2', 'PIN wiederholen', $v, $errors, 'password', '', ['required' => 'required', 'autocomplete' => 'new-password', 'inputmode' => 'numeric', 'maxlength' => '6']); ?>
        </div>
        <p class="setup__note"><?= icon('shield', 'icon icon--sm') ?> Nur dieses Admin-Konto kann später weitere Benutzer anlegen.</p>
      </fieldset>
      <label class="check-row">
        <input type="checkbox" name="seed" value="1" <?= $v['seed'] ? 'checked' : '' ?>>
        <span class="check-row__box"><?= icon('check', 'icon icon--xs') ?></span>
        <span>Beispiel-Urlaub mit Laura, Julian, Felix, Spielzeug, Technik und Lebensmitteln anlegen</span>
      </label>
      <button class="btn btn--primary btn--lg btn--block" type="submit">
        <span class="btn__label">Einrichtung abschließen</span><?= icon('chevron-right') ?>
      </button>
    </form>
<?php
auth_shell_end();
page_foot(['auth.js']);

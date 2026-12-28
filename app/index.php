<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/layout.php';

$me = require_login();
if (!$me['has_pin'] || !empty($_SESSION['must_set_pin'])) {
    redirect('pin.php');
}

page_head('Urlaube', 'page-app');
?>
<div class="app" data-csrf="<?= e(csrf_token()) ?>">
  <div class="world-bg" id="world-bg" aria-hidden="true" hidden></div>
  <aside class="sidebar" id="sidebar" aria-label="Urlaube">
    <div class="sidebar__top">
      <a class="brand" href="index.php"><span class="brand-mark"><?= icon('luggage') ?></span><span>Packliste</span></a>
      <button class="icon-btn sidebar__close" type="button" data-action="sidebar-close" aria-label="Seitenleiste schließen"><?= icon('x') ?></button>
    </div>
    <button class="fam-chip" type="button" data-action="family" id="fam-chip" hidden></button>
    <button class="btn btn--primary btn--block" type="button" data-action="trip-new"><?= icon('plus') ?><span>Neuer Urlaub</span></button>
    <nav class="trip-nav" id="trip-nav" aria-label="Deine Urlaube">
      <div class="skeleton-list" aria-hidden="true"><span></span><span></span><span></span></div>
    </nav>
    <div class="sidebar__foot">
      <button class="user-chip" type="button" data-action="user-menu" aria-haspopup="menu" aria-expanded="false" id="user-chip">
        <span class="avatar avatar--sm" data-name="<?= e($me['display_name']) ?>"></span>
        <span class="user-chip__text"><strong><?= e($me['display_name']) ?></strong><small>&nbsp;</small></span>
        <?= icon('ellipsis', 'icon icon--sm') ?>
      </button>
      <div class="menu" id="user-menu" role="menu" hidden>
        <a role="menuitem" href="hilfe.php"><?= icon('book-open') ?>Hilfe &amp; Anleitung</a>
        <button role="menuitem" type="button" data-action="templates"><?= icon('bookmark') ?>Vorlagen verwalten</button>
        <button role="menuitem" type="button" data-action="password"><?= icon('key-round') ?>PIN ändern</button>
        <button role="menuitem" type="button" data-action="family"><?= icon('users') ?>Familie verwalten</button>
        <button role="menuitem" type="button" data-action="redeem"><?= icon('ticket') ?>Einladungscode einlösen</button>
        <?php if ($me['is_admin']): ?>
        <button role="menuitem" type="button" data-action="operator"><?= icon('shield') ?>Betreiber-Bereich</button>
        <?php endif; ?>
        <form method="post" action="logout.php"><input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
          <button role="menuitem" type="submit"><?= icon('log-out') ?>Abmelden</button>
        </form>
      </div>
      <button class="sidebar__ver" type="button" data-action="changelog" title="Was ist neu?">Version <?= e(APP_VERSION) ?></button>
      <?= legal_foot() ?>
    </div>
  </aside>
  <div class="scrim" data-action="sidebar-close" hidden></div>

  <main class="main" id="main" tabindex="-1">
    <header class="mobilebar">
      <button class="icon-btn" type="button" data-action="sidebar-open" aria-label="Urlaube anzeigen"><?= icon('menu') ?></button>
      <span class="mobilebar__title" id="mobile-title">Packliste</span>
    </header>
    <div id="view" class="view" aria-live="polite"></div>
  </main>

  <aside class="drawer" id="drawer" aria-label="Eintrag bearbeiten" inert>
    <div class="drawer__inner" id="drawer-body"></div>
  </aside>
</div>

<dialog class="dialog" id="dialog"><form method="dialog" class="dialog__form" id="dialog-form" novalidate></form></dialog>
<div class="toasts" id="toasts" role="status" aria-live="polite"></div>
<?php
page_foot(['pdf-viewer.js', 'qrcode.js', 'app.js']);

<?php
declare(strict_types=1);

// Operator of this installation and its legal pages (shown in the footer and on the sign-in pages).
const IMPRINT_URL = 'https://brand-itc.de/impressum/';
const PRIVACY_URL = 'https://brand-itc.de/datenschutz/';
const OPERATOR_NAME = 'Brand IT-Consulting · Julian Brand';

/** Impressum and Datenschutz links, with the operator note when $withOperator. */
function legal_foot(bool $withOperator = true): string
{
    $links = '<a href="' . e(IMPRINT_URL) . '" target="_blank" rel="noopener">Impressum</a>'
        . '<a href="' . e(PRIVACY_URL) . '" target="_blank" rel="noopener">Datenschutz</a>';
    $op = $withOperator ? '<span class="legal__op">Betreiber: ' . e(OPERATOR_NAME) . '</span>' : '';
    return '<footer class="legal">' . $op . $links . '</footer>';
}

function page_head(string $title, string $bodyClass = ''): void
{
    // Scripts only from this app: even if a text were not escaped somewhere, it could not run code.
    // blob:/wasm: PDF viewer; inline styles are used for progress bars and colours.
    header("Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; "
        . "connect-src 'self' blob:; worker-src 'self' blob:; frame-src blob:; object-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    ?><!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f6f1e7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#11181a" media="(prefers-color-scheme: dark)">
<title><?= e($title) ?> · Packliste</title>
<link rel="preload" href="assets/fonts/geist-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/bricolage-grotesque-latin-standard-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="icon" href="assets/app-icons/favicon-32.png" sizes="32x32" type="image/png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="assets/app-icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Packliste">
<meta name="application-name" content="Packliste">
<meta name="format-detection" content="telephone=no">
<link rel="stylesheet" href="<?= e(asset('app.css')) ?>">
</head>
<body class="<?= e($bodyClass) ?>">
<?= icon_sprite() ?>
<?php
}

function page_foot(array $scripts = []): void
{
    foreach ($scripts as $s) {
        echo '<script src="' . e(asset($s)) . '" defer></script>' . "\n";
    }
    echo "</body>\n</html>\n";
}

function auth_shell_start(string $title, string $lead): void
{
    ?>
<main class="auth">
  <section class="auth__art" aria-hidden="true">
    <div class="tag-art">
      <div class="tag-art__hole"></div>
      <div class="tag-art__string"></div>
      <p class="tag-art__label">Packliste</p>
      <p class="tag-art__route"><span>ZUHAUSE</span><?= icon('plane', 'icon icon--sm') ?><span>URLAUB</span></p>
      <ul class="tag-art__ticks">
        <li><?= icon('check', 'icon icon--xs') ?> Badesachen</li>
        <li><?= icon('check', 'icon icon--xs') ?> Ladekabel</li>
        <li><?= icon('check', 'icon icon--xs') ?> Kuscheltier</li>
        <li class="is-open">Sonnencreme</li>
      </ul>
    </div>
  </section>
  <section class="auth__panel">
    <div class="auth__brand"><span class="brand-mark"><?= icon('luggage') ?></span> Packliste <span class="auth__ver">v<?= e(APP_VERSION) ?></span></div>
    <h1 class="auth__title"><?= e($title) ?></h1>
    <p class="auth__lead"><?= e($lead) ?></p>
<?php
}

function auth_shell_end(): void
{
    echo '    ' . legal_foot() . "\n  </section>\n</main>\n";
}

<?php
declare(strict_types=1);

function db_connect(array $c): PDO
{
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $c['db_host'],
        (int) ($c['db_port'] ?? 3306),
        $c['db_name']
    );
    return new PDO($dsn, $c['db_user'], $c['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $pdo = db_connect(config());
    }
    return $pdo;
}

/** Table name with configured prefix. */
function t(string $name): string
{
    $prefix = config()['db_prefix'] ?? '';
    return '`' . $prefix . $name . '`';
}

function q(string $sql, array $params = []): PDOStatement
{
    $sql = preg_replace_callback('/\{(\w+)\}/', fn($m) => t($m[1]), $sql);
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function schema_sql(string $prefix): array
{
    $p = fn(string $n) => '`' . $prefix . $n . '`';
    return [
        "CREATE TABLE IF NOT EXISTS {$p('users')} (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(60) NOT NULL UNIQUE,
            display_name VARCHAR(100) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            is_admin TINYINT(1) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS {$p('trips')} (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            destination VARCHAR(150) NULL,
            start_date DATE NULL,
            end_date DATE NULL,
            notes TEXT NULL,
            theme VARCHAR(20) NOT NULL DEFAULT 'sea',
            created_by INT UNSIGNED NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT {$p('fk_trips_user')} FOREIGN KEY (created_by) REFERENCES {$p('users')}(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS {$p('categories')} (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            trip_id INT UNSIGNED NOT NULL,
            name VARCHAR(100) NOT NULL,
            kind ENUM('person','thing') NOT NULL DEFAULT 'thing',
            icon VARCHAR(40) NOT NULL DEFAULT 'package',
            sort INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX (trip_id),
            CONSTRAINT {$p('fk_cat_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS {$p('items')} (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            category_id INT UNSIGNED NOT NULL,
            name VARCHAR(150) NOT NULL,
            quantity VARCHAR(30) NULL,
            notes TEXT NULL,
            packed TINYINT(1) NOT NULL DEFAULT 0,
            sort INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX (category_id),
            CONSTRAINT {$p('fk_item_cat')} FOREIGN KEY (category_id) REFERENCES {$p('categories')}(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS {$p('item_details')} (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            item_id INT UNSIGNED NOT NULL,
            text VARCHAR(200) NOT NULL,
            done TINYINT(1) NOT NULL DEFAULT 0,
            sort INT NOT NULL DEFAULT 0,
            INDEX (item_id),
            CONSTRAINT {$p('fk_detail_item')} FOREIGN KEY (item_id) REFERENCES {$p('items')}(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
}

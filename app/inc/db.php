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
        migrate($pdo, config()['db_prefix'] ?? '');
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

const SCHEMA_VERSION = 33;

/**
 * Incremental migrations. Key = target schema version.
 * Fresh installs run schema_sql() (v1) and then every migration.
 */
function migrations(string $prefix): array
{
    $p = fn(string $n) => '`' . $prefix . $n . '`';
    return [
        2 => [
            "ALTER TABLE {$p('trips')}
                ADD COLUMN home_address VARCHAR(255) NULL AFTER notes,
                ADD COLUMN house_address VARCHAR(255) NULL AFTER home_address,
                ADD COLUMN departure_time TIME NULL AFTER house_address,
                ADD COLUMN checkin_time TIME NULL AFTER departure_time,
                ADD COLUMN route_distance_m INT UNSIGNED NULL AFTER checkin_time,
                ADD COLUMN route_duration_s INT UNSIGNED NULL AFTER route_distance_m,
                ADD COLUMN route_from VARCHAR(64) NULL AFTER route_duration_s,
                ADD COLUMN route_to VARCHAR(64) NULL AFTER route_from,
                ADD COLUMN route_error VARCHAR(255) NULL AFTER route_to,
                ADD COLUMN route_key CHAR(40) NULL AFTER route_error,
                ADD COLUMN stay_days SMALLINT UNSIGNED NULL AFTER end_date",
            "ALTER TABLE {$p('items')}
                ADD COLUMN per_day TINYINT(1) NOT NULL DEFAULT 0 AFTER quantity,
                ADD COLUMN extra TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER per_day",
            "CREATE TABLE IF NOT EXISTS {$p('geocache')} (
                qhash CHAR(40) PRIMARY KEY,
                query VARCHAR(255) NOT NULL,
                lat DECIMAL(10,7) NULL,
                lon DECIMAL(10,7) NULL,
                label VARCHAR(255) NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('documents')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NULL,
                kind VARCHAR(20) NOT NULL DEFAULT 'other',
                title VARCHAR(150) NOT NULL,
                person VARCHAR(100) NULL,
                valid_until DATE NULL,
                notes TEXT NULL,
                file_name VARCHAR(255) NULL,
                stored_name CHAR(64) NULL,
                mime VARCHAR(100) NULL,
                size INT UNSIGNED NULL,
                uploaded_by INT UNSIGNED NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_doc_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_doc_user')} FOREIGN KEY (uploaded_by) REFERENCES {$p('users')}(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        3 => [
            "ALTER TABLE {$p('items')}
                ADD COLUMN to_buy TINYINT(1) NOT NULL DEFAULT 0 AFTER packed,
                ADD COLUMN forgotten TINYINT(1) NOT NULL DEFAULT 0 AFTER to_buy",
            "ALTER TABLE {$p('trips')} ADD COLUMN budget DECIMAL(10,2) NULL AFTER checkin_time",
            "CREATE TABLE IF NOT EXISTS {$p('templates')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                kind ENUM('person','thing') NOT NULL DEFAULT 'thing',
                icon VARCHAR(40) NOT NULL DEFAULT 'package',
                items_json MEDIUMTEXT NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('forgot_memory')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(150) NOT NULL,
                name_key VARCHAR(150) NOT NULL UNIQUE,
                category VARCHAR(100) NULL,
                times INT UNSIGNED NOT NULL DEFAULT 1,
                last_trip VARCHAR(150) NULL,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('todos')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                phase ENUM('before','return') NOT NULL DEFAULT 'before',
                text VARCHAR(200) NOT NULL,
                days_before SMALLINT NULL,
                done TINYINT(1) NOT NULL DEFAULT 0,
                sort INT NOT NULL DEFAULT 0,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_todo_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('expenses')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                spent_on DATE NOT NULL,
                amount DECIMAL(10,2) NOT NULL,
                category VARCHAR(30) NOT NULL DEFAULT 'other',
                text VARCHAR(150) NULL,
                paid_by VARCHAR(100) NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_exp_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('weather_cache')} (
                ckey CHAR(40) PRIMARY KEY,
                payload MEDIUMTEXT NOT NULL,
                fetched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        4 => [
            "CREATE TABLE IF NOT EXISTS {$p('meals')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                day_no SMALLINT UNSIGNED NOT NULL,
                slot ENUM('morning','noon','afternoon','evening') NOT NULL,
                title VARCHAR(150) NOT NULL DEFAULT '',
                notes TEXT NULL,
                eat_out TINYINT(1) NOT NULL DEFAULT 0,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY {$p('uq_meal_slot')} (trip_id, day_no, slot),
                CONSTRAINT {$p('fk_meal_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('local_shop')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                meal_id INT UNSIGNED NULL,
                text VARCHAR(150) NOT NULL,
                bought TINYINT(1) NOT NULL DEFAULT 0,
                sort INT NOT NULL DEFAULT 0,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_lshop_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_lshop_meal')} FOREIGN KEY (meal_id) REFERENCES {$p('meals')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('activities')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                day_no SMALLINT UNSIGNED NULL,
                slot ENUM('day','morning','noon','afternoon','evening') NOT NULL DEFAULT 'day',
                title VARCHAR(150) NOT NULL,
                notes TEXT NULL,
                bad_weather TINYINT(1) NOT NULL DEFAULT 0,
                done TINYINT(1) NOT NULL DEFAULT 0,
                sort INT NOT NULL DEFAULT 0,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_act_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        5 => [
            "ALTER TABLE {$p('trips')}
                ADD COLUMN key_pickup VARCHAR(255) NULL AFTER checkin_time,
                ADD COLUMN key_pickup_note VARCHAR(255) NULL AFTER key_pickup,
                ADD COLUMN persons_closed TINYINT(1) NOT NULL DEFAULT 0 AFTER key_pickup_note",
            "ALTER TABLE {$p('activities')}
                ADD COLUMN start_time TIME NULL AFTER slot,
                ADD COLUMN end_time TIME NULL AFTER start_time",
            "ALTER TABLE {$p('meals')} ADD COLUMN meal_time TIME NULL AFTER slot",
            "ALTER TABLE {$p('users')}
                ADD COLUMN pin_hash VARCHAR(255) NULL AFTER password_hash,
                ADD COLUMN login_fails SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER pin_hash,
                ADD COLUMN locked_until DATETIME NULL AFTER login_fails",
            "CREATE TABLE IF NOT EXISTS {$p('auth_tokens')} (
                selector CHAR(24) PRIMARY KEY,
                validator_hash CHAR(64) NOT NULL,
                user_id INT UNSIGNED NOT NULL,
                expires_at DATETIME NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX (user_id),
                CONSTRAINT {$p('fk_token_user')} FOREIGN KEY (user_id) REFERENCES {$p('users')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        // Families: every trip, template, memory entry and document belongs to one family.
        6 => [
            "CREATE TABLE IF NOT EXISTS {$p('families')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('family_members')} (
                family_id INT UNSIGNED NOT NULL,
                user_id INT UNSIGNED NOT NULL,
                role ENUM('admin','member') NOT NULL DEFAULT 'member',
                joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (family_id, user_id),
                INDEX (user_id),
                CONSTRAINT {$p('fk_fm_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_fm_user')} FOREIGN KEY (user_id) REFERENCES {$p('users')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('invites')} (
                code CHAR(12) PRIMARY KEY,
                family_id INT UNSIGNED NULL,
                note VARCHAR(100) NULL,
                created_by INT UNSIGNED NULL,
                max_uses SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                uses SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                expires_at DATETIME NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX (family_id),
                CONSTRAINT {$p('fk_inv_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_inv_user')} FOREIGN KEY (created_by) REFERENCES {$p('users')}(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "ALTER TABLE {$p('users')} ADD COLUMN last_family_id INT UNSIGNED NULL AFTER is_admin",
            "ALTER TABLE {$p('trips')} ADD COLUMN family_id INT UNSIGNED NULL AFTER id, ADD INDEX (family_id),
                ADD CONSTRAINT {$p('fk_trip_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE",
            "ALTER TABLE {$p('templates')} ADD COLUMN family_id INT UNSIGNED NULL AFTER id, ADD INDEX (family_id),
                ADD CONSTRAINT {$p('fk_tpl_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE",
            "ALTER TABLE {$p('documents')} ADD COLUMN family_id INT UNSIGNED NULL AFTER id, ADD INDEX (family_id),
                ADD CONSTRAINT {$p('fk_doc_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE",
            "ALTER TABLE {$p('forgot_memory')} ADD COLUMN family_id INT UNSIGNED NULL AFTER id, DROP INDEX name_key,
                ADD UNIQUE KEY {$p('uq_mem')} (family_id, name_key),
                ADD CONSTRAINT {$p('fk_mem_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE",
            // Existing data becomes the first family (only if there already are users).
            "INSERT INTO {$p('families')} (id, name)
                SELECT 1, CONCAT('Familie ', display_name) FROM {$p('users')} ORDER BY is_admin DESC, id LIMIT 1",
            "INSERT INTO {$p('family_members')} (family_id, user_id, role)
                SELECT 1, id, IF(is_admin = 1, 'admin', 'member') FROM {$p('users')} WHERE EXISTS (SELECT 1 FROM {$p('families')} WHERE id = 1)",
            "UPDATE {$p('users')} SET last_family_id = 1 WHERE EXISTS (SELECT 1 FROM {$p('families')} f WHERE f.id = 1)",
            "UPDATE {$p('trips')} SET family_id = 1 WHERE family_id IS NULL AND EXISTS (SELECT 1 FROM {$p('families')} f WHERE f.id = 1)",
            "UPDATE {$p('templates')} SET family_id = 1 WHERE family_id IS NULL AND EXISTS (SELECT 1 FROM {$p('families')} f WHERE f.id = 1)",
            "UPDATE {$p('documents')} SET family_id = 1 WHERE family_id IS NULL AND EXISTS (SELECT 1 FROM {$p('families')} f WHERE f.id = 1)",
            "UPDATE {$p('forgot_memory')} SET family_id = 1 WHERE family_id IS NULL AND EXISTS (SELECT 1 FROM {$p('families')} f WHERE f.id = 1)",
            "UPDATE {$p('meta')} SET k = CONCAT(k, ':1') WHERE k IN ('vault_hash', 'vault_fails', 'vault_locked_until')",
        ],
        // Desired arrival: the departure is calculated backwards from it.
        7 => [
            "ALTER TABLE {$p('trips')} ADD COLUMN arrive_by TIME NULL AFTER checkin_time",
        ],
        // The cash feature (Kasse) was removed in 1.6.0: drop its data for good.
        8 => [
            "DROP TABLE IF EXISTS {$p('expenses')}",
            "ALTER TABLE {$p('trips')} DROP COLUMN budget",
        ],
        // Trips shared by several families (see inc/trips.php): packing lists and to-dos belong to one family.
        9 => [
            "CREATE TABLE IF NOT EXISTS {$p('trip_families')} (
                trip_id INT UNSIGNED NOT NULL,
                family_id INT UNSIGNED NOT NULL,
                home_address VARCHAR(255) NULL,
                departure_time TIME NULL,
                arrive_by TIME NULL,
                persons_closed TINYINT(1) NOT NULL DEFAULT 0,
                route_distance_m INT UNSIGNED NULL,
                route_duration_s INT UNSIGNED NULL,
                route_from VARCHAR(64) NULL,
                route_to VARCHAR(64) NULL,
                route_error VARCHAR(255) NULL,
                route_key CHAR(40) NULL,
                joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (trip_id, family_id),
                INDEX (family_id),
                CONSTRAINT {$p('fk_tf_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_tf_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('trip_invites')} (
                code CHAR(12) PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                created_by INT UNSIGNED NULL,
                max_uses SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                uses SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                expires_at DATETIME NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_tinv_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_tinv_user')} FOREIGN KEY (created_by) REFERENCES {$p('users')}(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "ALTER TABLE {$p('categories')} ADD COLUMN family_id INT UNSIGNED NULL AFTER trip_id, ADD INDEX (family_id),
                ADD CONSTRAINT {$p('fk_cat_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE",
            "ALTER TABLE {$p('todos')} ADD COLUMN family_id INT UNSIGNED NULL AFTER trip_id, ADD INDEX (family_id),
                ADD CONSTRAINT {$p('fk_todo_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE",
            "UPDATE {$p('categories')} c JOIN {$p('trips')} t ON t.id = c.trip_id SET c.family_id = t.family_id",
            "UPDATE {$p('todos')} x JOIN {$p('trips')} t ON t.id = x.trip_id SET x.family_id = t.family_id",
        ],
        // Shared trips: categories marked as common, and a common shopping list before departure.
        10 => [
            "ALTER TABLE {$p('categories')} ADD COLUMN shared TINYINT(1) NOT NULL DEFAULT 0 AFTER icon",
            "ALTER TABLE {$p('local_shop')} ADD COLUMN phase ENUM('local','before') NOT NULL DEFAULT 'local' AFTER meal_id",
        ],
        // Common categories can be split into one section per family (items.family_id, NULL = for everyone).
        11 => [
            "ALTER TABLE {$p('categories')} ADD COLUMN by_family TINYINT(1) NOT NULL DEFAULT 0 AFTER shared",
            "ALTER TABLE {$p('items')} ADD COLUMN family_id INT UNSIGNED NULL AFTER category_id, ADD INDEX (family_id),
                ADD CONSTRAINT {$p('fk_item_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE SET NULL",
        ],
        // Optional separate children's menu of a meal (kids_title NULL = none) with its own ingredients.
        12 => [
            "ALTER TABLE {$p('meals')} ADD COLUMN kids_title VARCHAR(150) NULL AFTER title",
            "ALTER TABLE {$p('local_shop')} ADD COLUMN kids TINYINT(1) NOT NULL DEFAULT 0 AFTER meal_id",
        ],
        // To-dos can be common to all families of a trip. The common shopping list before departure (1.8) is gone:
        // every family shops for itself; what was on that list becomes common to-dos.
        13 => [
            "ALTER TABLE {$p('todos')} ADD COLUMN shared TINYINT(1) NOT NULL DEFAULT 0 AFTER family_id",
            "INSERT INTO {$p('todos')} (trip_id, family_id, shared, phase, text, done, sort)
                SELECT s.trip_id, t.family_id, EXISTS (SELECT 1 FROM {$p('trip_families')} x WHERE x.trip_id = t.id), 'before', CONCAT('Besorgen: ', s.text), s.bought, 1000 + s.sort
                FROM {$p('local_shop')} s JOIN {$p('trips')} t ON t.id = s.trip_id WHERE s.phase = 'before'",
            "DELETE FROM {$p('local_shop')} WHERE phase = 'before'",
            "ALTER TABLE {$p('local_shop')} DROP COLUMN phase",
        ],
        // Department chosen by hand for grouping the shopping list (NULL = assigned by name, see inc/shop.php).
        14 => [
            "ALTER TABLE {$p('local_shop')} ADD COLUMN dept VARCHAR(20) NULL AFTER text",
        ],
        // Day/week schedule: type of an entry (outing, nap, groceries, shopping, other).
        15 => [
            "ALTER TABLE {$p('activities')} ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'trip' AFTER slot",
        ],
        // Stores of a trip; entries of both shopping lists can belong to one and be marked as an offer (price, valid from/until).
        16 => [
            "CREATE TABLE IF NOT EXISTS {$p('stores')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                name VARCHAR(60) NOT NULL,
                UNIQUE KEY {$p('uq_store')} (trip_id, name),
                CONSTRAINT {$p('fk_store_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            ...array_map(fn($table) => "ALTER TABLE {$p($table)}
                ADD COLUMN store_id INT UNSIGNED NULL,
                ADD COLUMN offer TINYINT(1) NOT NULL DEFAULT 0,
                ADD COLUMN offer_price DECIMAL(8,2) NULL,
                ADD COLUMN offer_from DATE NULL,
                ADD COLUMN offer_until DATE NULL,
                ADD CONSTRAINT {$p('fk_' . $table . '_store')} FOREIGN KEY (store_id) REFERENCES {$p('stores')}(id) ON DELETE SET NULL", ['local_shop', 'items']),
        ],
        // Who takes part in an entry of the schedule (categories of kind 'person'); no rows = everyone.
        17 => [
            "CREATE TABLE IF NOT EXISTS {$p('activity_persons')} (
                activity_id INT UNSIGNED NOT NULL,
                category_id INT UNSIGNED NOT NULL,
                PRIMARY KEY (activity_id, category_id),
                INDEX (category_id),
                CONSTRAINT {$p('fk_ap_activity')} FOREIGN KEY (activity_id) REFERENCES {$p('activities')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_ap_category')} FOREIGN KEY (category_id) REFERENCES {$p('categories')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        // Family members without a packing list of their own can take part in schedule entries, too.
        18 => [
            "CREATE TABLE IF NOT EXISTS {$p('activity_users')} (
                activity_id INT UNSIGNED NOT NULL,
                user_id INT UNSIGNED NOT NULL,
                PRIMARY KEY (activity_id, user_id),
                INDEX (user_id),
                CONSTRAINT {$p('fk_au_activity')} FOREIGN KEY (activity_id) REFERENCES {$p('activities')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_au_user')} FOREIGN KEY (user_id) REFERENCES {$p('users')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        // A family can arrive later or leave earlier than the common dates of the trip (NULL = like the trip).
        19 => array_map(fn($table) => "ALTER TABLE {$p($table)} ADD COLUMN own_start DATE NULL, ADD COLUMN own_end DATE NULL", ['trips', 'trip_families']),
        // Whole trips kept as templates (see inc/copy.php).
        20 => [
            "CREATE TABLE IF NOT EXISTS {$p('trip_templates')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                family_id INT UNSIGNED NOT NULL,
                name VARCHAR(150) NOT NULL,
                data_json MEDIUMTEXT NOT NULL,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY {$p('uq_trip_tpl')} (family_id, name),
                CONSTRAINT {$p('fk_ttpl_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        // Budget (see inc/budget.php). Families deliberately without foreign key: entries outlive a family leaving the trip.
        21 => [
            "CREATE TABLE IF NOT EXISTS {$p('budget_entries')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                kind ENUM('expense','deposit','settlement') NOT NULL DEFAULT 'expense',
                family_id INT UNSIGNED NOT NULL,
                family_name VARCHAR(100) NOT NULL,
                to_family_id INT UNSIGNED NULL,
                to_family_name VARCHAR(100) NULL,
                person VARCHAR(100) NULL,
                spent_on DATE NOT NULL,
                text VARCHAR(150) NULL,
                amount DECIMAL(10,2) NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_budget_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "ALTER TABLE {$p('trips')} ADD COLUMN budget_mode ENUM('split','kitty') NOT NULL DEFAULT 'split', ADD COLUMN budget_shares TEXT NULL",
        ],
        // Documents can have a link, e.g. to the guest portal, with or without a file.
        22 => [
            "ALTER TABLE {$p('documents')} ADD COLUMN url VARCHAR(500) NULL AFTER notes",
        ],
        // Who takes part in a meal (like activity_persons/_users); no rows = everyone.
        23 => [
            "CREATE TABLE IF NOT EXISTS {$p('meal_persons')} (
                meal_id INT UNSIGNED NOT NULL,
                category_id INT UNSIGNED NOT NULL,
                PRIMARY KEY (meal_id, category_id),
                INDEX (category_id),
                CONSTRAINT {$p('fk_mp_meal')} FOREIGN KEY (meal_id) REFERENCES {$p('meals')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_mp_category')} FOREIGN KEY (category_id) REFERENCES {$p('categories')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS {$p('meal_users')} (
                meal_id INT UNSIGNED NOT NULL,
                user_id INT UNSIGNED NOT NULL,
                PRIMARY KEY (meal_id, user_id),
                INDEX (user_id),
                CONSTRAINT {$p('fk_mu_meal')} FOREIGN KEY (meal_id) REFERENCES {$p('meals')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_mu_user')} FOREIGN KEY (user_id) REFERENCES {$p('users')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        24 => [
            // Own entry types ("Art") for the day plan, per trip; chosen in the activity dialog.
            "CREATE TABLE IF NOT EXISTS {$p('activity_kinds')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                name VARCHAR(40) NOT NULL,
                icon VARCHAR(40) NOT NULL DEFAULT 'tag',
                sort INT NOT NULL DEFAULT 0,
                INDEX (trip_id),
                CONSTRAINT {$p('fk_ak_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        25 => [
            // Own length of a meal in the schedule (minutes); NULL = the slot's suggested default.
            "ALTER TABLE {$p('meals')} ADD COLUMN duration SMALLINT UNSIGNED NULL DEFAULT NULL AFTER meal_time",
        ],
        26 => [
            // Secret token for the read-only calendar subscription feed (cal.php); NULL = no link created yet.
            "ALTER TABLE {$p('trips')} ADD COLUMN cal_token CHAR(32) NULL DEFAULT NULL",
        ],
        27 => [
            // Which families have ticked off an entry (see "Ticks" in inc/trips.php). Entries packed so far stay done for everyone.
            "CREATE TABLE IF NOT EXISTS {$p('item_checks')} (
                item_id INT UNSIGNED NOT NULL,
                family_id INT UNSIGNED NOT NULL,
                PRIMARY KEY (item_id, family_id),
                INDEX (family_id),
                CONSTRAINT {$p('fk_ic_item')} FOREIGN KEY (item_id) REFERENCES {$p('items')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_ic_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "INSERT IGNORE INTO {$p('item_checks')} (item_id, family_id)
                SELECT i.id, IF(c.shared = 1 AND c.by_family = 1 AND i.family_id IS NOT NULL, i.family_id, c.family_id)
                FROM {$p('items')} i JOIN {$p('categories')} c ON c.id = i.category_id WHERE i.packed = 1 AND c.family_id IS NOT NULL",
            "INSERT IGNORE INTO {$p('item_checks')} (item_id, family_id)
                SELECT i.id, tf.family_id FROM {$p('items')} i JOIN {$p('categories')} c ON c.id = i.category_id
                JOIN (SELECT trip_id, family_id FROM {$p('trip_families')} UNION SELECT id, family_id FROM {$p('trips')} WHERE family_id IS NOT NULL) tf ON tf.trip_id = c.trip_id
                WHERE i.packed = 1 AND c.shared = 1 AND (c.by_family = 0 OR i.family_id IS NULL)",
        ],
        28 => [
            // Colour of an own entry type ("#rrggbb"); NULL = neutral like the built-in "Eigener Eintrag".
            "ALTER TABLE {$p('activity_kinds')} ADD COLUMN color CHAR(7) NULL DEFAULT NULL AFTER icon",
        ],
        // Archive of both shopping lists: day of the purchase, or the day something was ordered for (at most one is set).
        // Entries of {local_shop} ticked off before this version stay in the archive without a date.
        29 => array_map(fn($table) => "ALTER TABLE {$p($table)} ADD COLUMN bought_on DATE NULL, ADD COLUMN ordered_for DATE NULL", ['local_shop', 'items']),
        30 => [
            // Wi-Fi of the accommodation (see inc/wifi.php); password NULL = open network.
            "ALTER TABLE {$p('trips')} ADD COLUMN wifi_ssid VARCHAR(32) NULL, ADD COLUMN wifi_password VARCHAR(64) NULL, ADD COLUMN wifi_hidden TINYINT(1) NOT NULL DEFAULT 0",
        ],
        31 => [
            // What was really paid back when the amount was rounded (see inc/budget.php); NULL = exactly the amount.
            "ALTER TABLE {$p('budget_entries')} ADD COLUMN refunded DECIMAL(10,2) NULL AFTER amount",
        ],
        // Offers a family keeps in mind for a trip; they are on none of the shopping lists until taken over.
        32 => [
            "CREATE TABLE IF NOT EXISTS {$p('offers')} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                trip_id INT UNSIGNED NOT NULL,
                family_id INT UNSIGNED NOT NULL,
                text VARCHAR(150) NOT NULL,
                store_id INT UNSIGNED NULL,
                offer_price DECIMAL(8,2) NULL,
                offer_from DATE NULL,
                offer_until DATE NULL,
                CONSTRAINT {$p('fk_offer_trip')} FOREIGN KEY (trip_id) REFERENCES {$p('trips')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_offer_family')} FOREIGN KEY (family_id) REFERENCES {$p('families')}(id) ON DELETE CASCADE,
                CONSTRAINT {$p('fk_offer_store')} FOREIGN KEY (store_id) REFERENCES {$p('stores')}(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ],
        // Offers are common to all families of a trip, like the stores.
        33 => [
            "ALTER TABLE {$p('offers')} DROP FOREIGN KEY {$p('fk_offer_family')}, DROP COLUMN family_id",
        ],
    ];
}

/** Small key/value settings (stored in the meta table). */
function setting(string $key): ?string
{
    $v = q('SELECT v FROM {meta} WHERE k = ?', [$key])->fetchColumn();
    return $v === false ? null : (string) $v;
}

function set_setting(string $key, ?string $value): void
{
    if ($value === null) {
        q('DELETE FROM {meta} WHERE k = ?', [$key]);
    } else {
        q('REPLACE INTO {meta} (k, v) VALUES (?, ?)', [$key, $value]);
    }
}

function schema_version(PDO $pdo, string $prefix): int
{
    $pdo->exec('CREATE TABLE IF NOT EXISTS `' . $prefix . 'meta` (k VARCHAR(40) PRIMARY KEY, v VARCHAR(255) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $v = $pdo->query('SELECT v FROM `' . $prefix . "meta` WHERE k = 'schema_version'")->fetchColumn();
    return $v === false ? 1 : (int) $v;
}

/** Bring the database up to SCHEMA_VERSION. Cheap when nothing to do. */
function migrate(PDO $pdo, string $prefix): void
{
    $current = schema_version($pdo, $prefix);
    if ($current >= SCHEMA_VERSION) {
        return;
    }
    // Several devices may open the app right after an update: only one request migrates, the others wait for it.
    $lock = $pdo->quote(substr(sha1(__DIR__ . $prefix), 0, 32));
    $pdo->query("SELECT GET_LOCK($lock, 30)")->fetchColumn();
    try {
        $current = schema_version($pdo, $prefix);
        foreach (migrations($prefix) as $version => $statements) {
            if ($version <= $current) {
                continue;
            }
            foreach ($statements as $sql) {
                $pdo->exec($sql);
            }
            $pdo->prepare('REPLACE INTO `' . $prefix . "meta` (k, v) VALUES ('schema_version', ?)")->execute([(string) $version]);
        }
    } finally {
        $pdo->query("SELECT RELEASE_LOCK($lock)")->fetchColumn();
    }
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

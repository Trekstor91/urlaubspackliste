<?php
declare(strict_types=1);

function seed_example_trip(PDO $pdo, string $prefix, int $uid): void
{
    $start = new DateTimeImmutable('+30 days');
    $pdo->prepare('INSERT INTO `' . $prefix . 'trips` (name, destination, start_date, end_date, notes, theme, created_by) VALUES (?,?,?,?,?,?,?)')
        ->execute([
            'Sommer an der Ostsee',
            'Usedom',
            $start->format('Y-m-d'),
            $start->modify('+13 days')->format('Y-m-d'),
            'Ferienwohnung ab 15 Uhr. Strandkorb ist vorreserviert.',
            'sea',
            $uid,
        ]);
    $tripId = (int) $pdo->lastInsertId();

    $data = [
        ['Laura', 'person', 'user', [
            ['Medikamente', null, 'Vor der Abreise beim Hausarzt Rezept holen.', ['Ibuprofen 400', 'Nasenspray', 'Allergietabletten']],
            ['Sonnenbrille', null, null, []],
            ['Kleider', '4', null, []],
        ]],
        ['Julian', 'person', 'user', [
            ['Badehose', '2', null, []],
            ['Wanderschuhe', null, null, []],
            ['Socken', '1', null, [], 1, 1],
            ['Buch', null, null, ['Krimi vom Nachttisch']],
        ]],
        ['Felix', 'person', 'user', [
            ['Schlafanzug', '3', null, []],
            ['Unterhosen', '1', null, [], 1, 1],
            ['Kuscheltier', null, 'Ohne den Hasen schläft er nicht!', []],
            ['Sonnenhut', null, null, []],
        ]],
        ['Spielzeug', 'thing', 'gamepad-2', [
            ['Sandspielzeug', null, null, ['Eimer', 'Schaufel', 'Förmchen']],
            ['Kartenspiele', null, null, ['UNO', 'Skip-Bo']],
        ]],
        ['Technik', 'thing', 'laptop', [
            ['Ladekabel', null, null, ['USB-C', 'Lightning', 'Smartwatch']],
            ['Powerbank', null, null, []],
            ['Kamera', null, 'Speicherkarte leeren!', []],
        ]],
        ['Lebensmittel', 'thing', 'apple', [
            ['Snacks für die Fahrt', null, null, ['Reiswaffeln', 'Äpfel', 'Brezeln']],
            ['Wasserflaschen', '4', null, []],
            ['Kaffee', null, 'Die Ferienwohnung hat eine Filtermaschine.', []],
        ]],
    ];

    $catSt = $pdo->prepare('INSERT INTO `' . $prefix . 'categories` (trip_id, name, kind, icon, sort) VALUES (?,?,?,?,?)');
    $itemSt = $pdo->prepare('INSERT INTO `' . $prefix . 'items` (category_id, name, quantity, per_day, extra, notes, sort) VALUES (?,?,?,?,?,?,?)');
    $detSt = $pdo->prepare('INSERT INTO `' . $prefix . 'item_details` (item_id, text, sort) VALUES (?,?,?)');

    foreach ($data as $ci => [$name, $kind, $icon, $items]) {
        $catSt->execute([$tripId, $name, $kind, $icon, $ci]);
        $catId = (int) $pdo->lastInsertId();
        foreach ($items as $ii => $it) {
            [$iname, $qty, $notes, $details] = $it;
            $itemSt->execute([$catId, $iname, $qty, $it[4] ?? 0, $it[5] ?? 0, $notes, $ii]);
            $itemId = (int) $pdo->lastInsertId();
            foreach ($details as $di => $text) {
                $detSt->execute([$itemId, $text, $di]);
            }
        }
    }
}

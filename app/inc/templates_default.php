<?php
declare(strict_types=1);

/*
 * Standard templates that every family gets automatically (once).
 * Item fields: name, quantity, per_day (quantity counts per travel day), extra (spare pieces), notes, details (sub-checklist).
 * A family can delete or overwrite them; "Standardvorlagen wiederherstellen" adds missing ones again.
 */

function tpl_item(string $name, ?string $qty = null, array $details = [], ?string $notes = null, int $perDay = 0, int $extra = 0): array
{
    return ['name' => $name, 'quantity' => $qty, 'per_day' => $perDay, 'extra' => $extra, 'notes' => $notes, 'details' => $details];
}

function default_templates(): array
{
    $docs = ['Personalausweis / Reisepass', 'Führerschein', 'EC- und Kreditkarte', 'Krankenversicherungskarte', 'Bargeld'];
    return [
        ['name' => 'Mann', 'kind' => 'person', 'icon' => 'user', 'items' => [
            tpl_item('Unterhosen', '1', [], null, 1, 1),
            tpl_item('Socken', '1', [], null, 1, 1),
            tpl_item('T-Shirts / Poloshirts', '5'),
            tpl_item('Hemd für abends', '1'),
            tpl_item('Lange Hose / Jeans', '2'),
            tpl_item('Kurze Hose', '2'),
            tpl_item('Pullover / Sweatjacke', '1'),
            tpl_item('Regenjacke'),
            tpl_item('Schlafanzug', '1'),
            tpl_item('Badehose', '1'),
            tpl_item('Schuhe', null, ['Sneaker', 'Sandalen / Badelatschen']),
            tpl_item('Gürtel'),
            tpl_item('Kulturbeutel', null, ['Zahnbürste & Zahnpasta', 'Deo', 'Duschgel & Shampoo', 'Rasierer & Klingen / Ladekabel', 'Rasierschaum & After Shave', 'Kamm / Haarwachs', 'Nagelknipser']),
            tpl_item('Sonnenbrille'),
            tpl_item('Cap / Sonnenhut'),
            tpl_item('Geldbörse & Dokumente', null, $docs),
            tpl_item('Handy, Ladekabel & Kopfhörer'),
            tpl_item('Persönliche Medikamente', null, [], 'Für die ganze Reise plus ein paar Tage Reserve.'),
            tpl_item('Buch / E-Reader'),
        ]],
        ['name' => 'Frau', 'kind' => 'person', 'icon' => 'user', 'items' => [
            tpl_item('Unterwäsche', '1', [], null, 1, 1),
            tpl_item('BHs', '3'),
            tpl_item('Socken', '1', [], null, 1, 1),
            tpl_item('Tops / T-Shirts', '5'),
            tpl_item('Bluse / Oberteil für abends', '1'),
            tpl_item('Kleider / Röcke', '2'),
            tpl_item('Lange Hose / Jeans', '2'),
            tpl_item('Shorts', '1'),
            tpl_item('Leggings', '1'),
            tpl_item('Strickjacke / Pullover', '1'),
            tpl_item('Regenjacke'),
            tpl_item('Schlafanzug / Nachthemd', '1'),
            tpl_item('Bikini / Badeanzug', '2'),
            tpl_item('Strandkleid / Pareo'),
            tpl_item('Schuhe', null, ['Sneaker', 'Sandalen', 'Badeschuhe']),
            tpl_item('Kulturbeutel', null, ['Zahnbürste & Zahnpasta', 'Deo', 'Duschgel, Shampoo & Spülung', 'Gesichtspflege & Bodylotion', 'Make-up & Abschminktücher', 'Haarbürste, Haargummis & Spangen', 'Föhn / Glätteisen', 'Rasierer', 'Hygieneartikel für die Periode', 'Nagelfeile & Pinzette']),
            tpl_item('Schmuck'),
            tpl_item('Sonnenbrille'),
            tpl_item('Sonnenhut'),
            tpl_item('Handtasche / Strandtasche'),
            tpl_item('Geldbörse & Dokumente', null, $docs),
            tpl_item('Handy, Ladekabel & Kopfhörer'),
            tpl_item('Persönliche Medikamente', null, [], 'Für die ganze Reise plus ein paar Tage Reserve – ggf. auch Verhütungsmittel.'),
            tpl_item('Buch / E-Reader'),
        ]],
        ['name' => 'Kleinkind', 'kind' => 'person', 'icon' => 'baby', 'items' => [
            tpl_item('Windeln', '6', [], 'Für die ersten Tage reicht ein Vorrat – vor Ort lassen sich Windeln meist nachkaufen.', 1),
            tpl_item('Feuchttücher', '2'),
            tpl_item('Bodys / Unterhemden', '1', [], null, 1, 2),
            tpl_item('T-Shirts', '1', [], 'Kleinkinder kleckern – lieber ein paar mehr.', 1, 2),
            tpl_item('Socken / Strumpfhosen', '1', [], null, 1, 2),
            tpl_item('Hosen', '5'),
            tpl_item('Pullover / Sweatjacke', '2'),
            tpl_item('Schlafanzug', '2'),
            tpl_item('Schlafsack'),
            tpl_item('Matschhose & Regenjacke'),
            tpl_item('Mütze & Sonnenhut', null, ['Sonnenhut mit Nackenschutz', 'Mütze für kühle Abende']),
            tpl_item('Schuhe', null, ['Lauflernschuhe / Sandalen', 'Hausschuhe / Stoppersocken']),
            tpl_item('Badewindeln', '5'),
            tpl_item('Badeanzug / UV-Shirt', '1'),
            tpl_item('Wickeltasche', null, ['Wickelunterlage', 'Wundschutzcreme', 'Windelbeutel', 'Wechselkleidung']),
            tpl_item('Pflege', null, ['Kinderzahnbürste & Kinderzahnpasta', 'Kindershampoo / Waschgel', 'Sonnencreme LSF 50+', 'Haarbürste', 'Nagelschere', 'Fieberthermometer']),
            tpl_item('Kinder-Reiseapotheke', null, ['Fiebersaft / Fieberzäpfchen', 'Nasentropfen für Kinder', 'Elektrolytpulver', 'Wund- und Heilsalbe', 'Pflaster', 'Insektenschutz für Kinder'], 'Medikamente und Dosierung vorher mit der Kinderarztpraxis abklären.'),
            tpl_item('Essen & Trinken', null, ['Trinklernbecher / Flasche', 'Lätzchen', 'Kindergeschirr & Löffel', 'Snacks & Quetschies', 'Milchpulver / Brei (falls nötig)']),
            tpl_item('Schnuller', '2', ['Schnullerkette']),
            tpl_item('Kuscheltier / Schmusetuch', null, [], 'Das Lieblingsteil nicht vergessen!'),
            tpl_item('Spielzeug & Bücher', null, ['Bilderbücher', 'Badespielzeug', 'Sandspielzeug']),
            tpl_item('Buggy / Trage', null, ['Regenverdeck', 'Sonnensegel / Sonnenschirm']),
            tpl_item('Kindersitz fürs Auto'),
            tpl_item('Reisebett', null, [], 'Bei der Unterkunft nachfragen – oft ist eines vorhanden.'),
            tpl_item('Dokumente', null, ['Kinderreisepass / Personalausweis', 'Krankenversicherungskarte', 'Impfpass', 'Gelbes U-Heft']),
        ]],
        ['name' => 'Reiseapotheke', 'kind' => 'thing', 'icon' => 'pill', 'items' => [
            tpl_item('Schmerz- und Fiebermittel'),
            tpl_item('Mittel gegen Durchfall'),
            tpl_item('Mittel gegen Übelkeit / Reisekrankheit'),
            tpl_item('Allergietabletten'),
            tpl_item('Nasenspray'),
            tpl_item('Pflaster & Blasenpflaster'),
            tpl_item('Desinfektionsmittel'),
            tpl_item('Wund- und Heilsalbe'),
            tpl_item('Insektenschutz & Mückenstich-Gel'),
            tpl_item('Sonnencreme & After-Sun'),
            tpl_item('Pinzette / Zeckenkarte'),
            tpl_item('Fieberthermometer'),
        ]],
        ['name' => 'Dokumente & Geld', 'kind' => 'thing', 'icon' => 'id-card', 'items' => [
            tpl_item('Personalausweise / Reisepässe'),
            tpl_item('Führerschein & Fahrzeugschein'),
            tpl_item('Buchungsbestätigungen', null, ['Unterkunft', 'Flug / Fähre / Bahn', 'Mietwagen']),
            tpl_item('Krankenversicherungskarten & Auslandsreise-Versicherung'),
            tpl_item('EC- und Kreditkarten'),
            tpl_item('Bargeld'),
            tpl_item('Impfpässe'),
            tpl_item('Notfallnummern (Kartensperre 116 116)'),
        ]],
        ['name' => 'Technik', 'kind' => 'thing', 'icon' => 'laptop', 'items' => [
            tpl_item('Ladekabel', null, ['Handys', 'Smartwatch', 'Tablet']),
            tpl_item('Ladegerät mit mehreren USB-Anschlüssen'),
            tpl_item('Powerbank'),
            tpl_item('Kopfhörer'),
            tpl_item('Tablet mit heruntergeladenen Filmen'),
            tpl_item('Kamera & Speicherkarte'),
            tpl_item('Reiseadapter (bei Reisen ins Ausland prüfen)'),
            tpl_item('Mehrfachsteckdose'),
        ]],
        ['name' => 'Strand & Baden', 'kind' => 'thing', 'icon' => 'umbrella', 'items' => [
            tpl_item('Strandtücher', '1 pro Person'),
            tpl_item('Sonnencreme', null, ['LSF 30–50 für Erwachsene', 'LSF 50+ für Kinder']),
            tpl_item('Strandmuschel / Sonnenschirm'),
            tpl_item('Strandtasche'),
            tpl_item('Kühltasche & Kühlakkus'),
            tpl_item('Sandspielzeug'),
            tpl_item('Schwimmflügel / Schwimmhilfe'),
            tpl_item('Taucherbrille / Schnorchel'),
            tpl_item('Wasserdichte Handyhülle'),
        ]],
        ['name' => 'Autofahrt', 'kind' => 'thing', 'icon' => 'car', 'items' => [
            tpl_item('Snacks & Getränke'),
            tpl_item('Spiele & Hörbücher für die Kinder'),
            tpl_item('Kissen & Decke'),
            tpl_item('Feuchttücher & Küchenrolle'),
            tpl_item('Müllbeutel'),
            tpl_item('Spucktüten'),
            tpl_item('Warnwesten (eine pro Person)'),
            tpl_item('Vignette / Mautbox (je nach Land)'),
            tpl_item('Handyhalterung & Ladekabel fürs Auto'),
        ]],
        ['name' => 'Ferienwohnung', 'kind' => 'thing', 'icon' => 'house', 'items' => [
            tpl_item('Bettwäsche & Handtücher (falls nicht inklusive)'),
            tpl_item('Geschirrtücher'),
            tpl_item('Spülmittel & Schwamm'),
            tpl_item('Spülmaschinen-Tabs'),
            tpl_item('Waschmittel'),
            tpl_item('Müllbeutel'),
            tpl_item('Toilettenpapier & Küchenrolle'),
            tpl_item('Gewürze, Salz & Öl'),
            tpl_item('Kaffee / Tee & Filter'),
            tpl_item('Wäscheklammern'),
        ]],
    ];
}

/** Adds the standard templates a family does not have (by name). Returns the number added. */
function install_default_templates(int $fid): int
{
    $have = array_column(q('SELECT name FROM {templates} WHERE family_id = ?', [$fid])->fetchAll(), 'name');
    $added = 0;
    foreach (default_templates() as $t) {
        if (in_array($t['name'], $have, true)) {
            continue;
        }
        q('INSERT INTO {templates} (family_id, name, kind, icon, items_json) VALUES (?,?,?,?,?)',
            [$fid, $t['name'], $t['kind'], $t['icon'], json_encode($t['items'], JSON_UNESCAPED_UNICODE)]);
        $added++;
    }
    return $added;
}

/** Gives a family the standard templates once (existing and new families alike). */
function ensure_default_templates(int $fid): void
{
    if (setting('tpl_defaults:' . $fid) === null) {
        install_default_templates($fid);
        set_setting('tpl_defaults:' . $fid, '1');
    }
}

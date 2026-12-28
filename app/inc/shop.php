<?php
declare(strict_types=1);

/*
 * Departments of a supermarket for grouping the shopping list at the destination, in the order one usually walks.
 * An entry is assigned by its name (shop_dept); families can overrule that per entry (local_shop.dept).
 */
const SHOP_DEPTS = [
    'produce'   => 'Obst & Gemüse',
    'bakery'    => 'Brot & Backwaren',
    'chilled'   => 'Milch, Käse & Eier',
    'meat'      => 'Fleisch, Wurst & Fisch',
    'frozen'    => 'Tiefkühl',
    'pantry'    => 'Nudeln, Reis & Vorrat',
    'spices'    => 'Gewürze, Öl & Soßen',
    'sweets'    => 'Süßes & Snacks',
    'drinks'    => 'Getränke',
    'household' => 'Drogerie & Haushalt',
    'other'     => 'Sonstiges',
];

// "=x" matches the whole word only, "~x" only at the end of a word, everything else anywhere.
const SHOP_WORDS = [
    'produce' => 'apfel äpfel birne banane orange mandarine clementine zitrone limette traube beere kirsche pfirsich nektarine aprikose pflaume melone ananas mango kiwi avocado obst gemüse salat rucola spinat tomate gurke paprika zucchini aubergine karotte möhre kartoffel zwiebel knoblauch lauch porree =sellerie brokkoli blumenkohl ~kohl kohlrabi kürbis champignon pilze radieschen spargel fenchel ingwer petersilie basilikum schnittlauch dill minze rosmarin koriander kräuter =mais maiskolben =bohnen süßkartoffel feigen',
    'bakery' => 'brot brötchen semmel baguette ciabatta toast croissant brezel laugen kuchen fladen wrap tortilla =buns burgerbuns hefezopf',
    'chilled' => 'milch butter margarine käse mozzarella feta parmesan gouda emmentaler camembert halloumi quark joghurt jogurt skyr sahne schmand =creme =crème fraîche fraiche frischkäse =ei eier ricotta mascarpone pudding hefe tofu hummus kartoffelsalat nudelsalat krautsalat pizzateig blätterteig hafermilch sojamilch mandelmilch',
    'meat' => 'fleisch hack hähnchen huhn hühnchen pute rind schwein steak schnitzel filet kotelett speck schinken salami wurst würstchen bratwürste würste bacon gulasch lachs fisch forelle garnele krabben shrimps scampi matjes hering aufschnitt frikadelle mett leberkäse cevapcici chicken nackensteak',
    'frozen' => 'tiefkühl =tk ~vanilleeis ~schokoeis ~erdbeereis tiefgekühlt gefroren fischstäbchen pommes =eis eiscreme speiseeis wassereis eiswürfel tiefkühlpizza =pizza kroketten',
    'pantry' => 'nudel spaghetti penne fusilli tagliatelle makkaroni pasta lasagne =reis basmatireis milchreis risotto couscous bulgur quinoa mehl zucker haferflocken müsli cornflakes grieß linsen kichererbsen kidneybohnen bohnen passiert tomatenmark dosentomaten konserve =dose thunfisch kokosmilch mais-dose dosenmais backpulver vanillezucker marmelade honig nutella erdnussbutter schokocreme nussnougat aufstrich brühe suppe gnocchi spätzle knödel paniermehl semmelbrösel stärke rosinen oliven gewürzgurke',
    'spices' => 'salz pfeffer gewürz oregano zimt curry paprikapulver kurkuma muskat chili ~öl essig soße sauce ketchup senf mayo mayonnaise remoulade pesto sojasoße dressing tzatziki',
    'sweets' => 'schoko keks chips flips gummibär bonbon süßigkeit lakritz riegel nüsse erdnüsse mandeln cashew popcorn salzstange cracker waffel marshmallow kaugummi lolli snack',
    'drinks' => 'wasser saft schorle limo cola fanta sprite =bier ~bier wein sekt prosecco kaffee espresso ~tee kakao sirup getränk aperol =rum gin vodka wodka eistee energy',
    'household' => 'toilettenpapier klopapier küchenrolle taschentücher spülmittel spülmaschine tabs waschmittel müllbeutel müllsack alufolie frischhaltefolie backpapier gefrierbeutel schwamm seife shampoo duschgel zahnpasta zahnbürste sonnencreme windel feuchttücher pflaster kohleanzünder grillkohle anzünder holzkohle streichhölzer feuerzeug batterie kerze serviette pappteller mückenspray deo filtertüten kaffeefilter grillschale',
];
/** Fixed terms that would otherwise go by their last word. */
const SHOP_PHRASES = [
    'passierte tomate' => 'pantry', 'gehackte tomate' => 'pantry', 'geschälte tomate' => 'pantry', 'stückige tomate' => 'pantry',
    'grüne bohnen' => 'produce', 'tk beeren' => 'frozen', 'tk gemüse' => 'frozen', 'tk obst' => 'frozen', 'crème fraîche' => 'chilled', 'creme fraiche' => 'chilled',
];

/**
 * Department for a line such as "500 g Spaghetti". In German the last part names the thing (Apfelsaft is a juice),
 * so the match ending last wins; of several ending there, the longest (Kokosmilch before Milch).
 */
function shop_dept(string $text): string
{
    static $rules = null;
    if ($rules === null) {
        $rules = [];
        foreach (SHOP_WORDS as $dept => $words) {
            foreach (explode(' ', $words) as $w) {
                $re = match ($w[0]) {
                    '=' => '(?<!\pL)' . preg_quote(substr($w, 1), '/') . '(?!\pL)',
                    '~' => preg_quote(substr($w, 1), '/') . '(?!\pL)',
                    default => preg_quote($w, '/'),
                };
                $rules[] = ['/' . $re . '/u', $dept];
            }
        }
        foreach (SHOP_PHRASES as $w => $dept) $rules[] = ['/' . preg_quote($w, '/') . '/u', $dept];
    }
    // Remarks do not name the thing: "Tomaten (für den Salat)", "Milch für Kakao", "Brot, 2 Stück"
    $t = preg_replace('/\(.*?\)|\s+(für|zum|zur|mit|ohne|oder|aus|à)\s.*$|,.*$/u', '', mb_strtolower(trim($text))) ?? '';
    $best = ['other', 0, 0];
    foreach ($rules as [$re, $dept]) {
        if (!preg_match_all($re, $t, $m, PREG_OFFSET_CAPTURE)) continue;
        [$hit, $pos] = end($m[0]);
        $end = $pos + strlen($hit);
        if ($end > $best[1] || ($end === $best[1] && strlen($hit) > $best[2])) $best = [$dept, $end, strlen($hit)];
    }
    return $best[0];
}

/** Stores of a trip, by name. They are common to all families taking part. */
function stores_for(int $tripId): array
{
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name']],
        q('SELECT id, name FROM {stores} WHERE trip_id = ? ORDER BY name, id', [$tripId])->fetchAll());
}

/** Offers a family has noted for a trip, not (yet) on a shopping list. */
function offers_for(int $tripId, int $fid): array
{
    return array_map(fn($r) => [
        'id' => (int) $r['id'], 'text' => $r['text'], 'store_id' => $r['store_id'] !== null ? (int) $r['store_id'] : null,
        'offer' => ['price' => $r['offer_price'] !== null ? (float) $r['offer_price'] : null, 'from' => $r['offer_from'], 'until' => $r['offer_until']],
    ], q('SELECT * FROM {offers} WHERE trip_id = ? AND family_id = ? ORDER BY id', [$tripId, $fid])->fetchAll());
}

/** Store, offer and archive dates of an entry of {local_shop} or {items}, as sent to the app. */
function purchase_shape(array $r): array
{
    return [
        'store_id' => $r['store_id'] !== null ? (int) $r['store_id'] : null,
        'offer' => $r['offer'] ? ['price' => $r['offer_price'] !== null ? (float) $r['offer_price'] : null, 'from' => $r['offer_from'], 'until' => $r['offer_until']] : null,
        'bought_on' => $r['bought_on'],
        'ordered_for' => $r['ordered_for'],
    ];
}

/** "Angebot 1,99 € · 27.12.–31.12." for the PDF, or '' if the entry is no offer. */
function offer_text(array $r): string
{
    if (!$r['offer']) return '';
    $d = fn(string $v) => (new DateTimeImmutable($v))->format('j.n.');
    $when = match (true) {
        $r['offer_from'] && $r['offer_until'] => $r['offer_from'] === $r['offer_until'] ? 'am ' . $d($r['offer_from']) : $d($r['offer_from']) . '–' . $d($r['offer_until']),
        (bool) $r['offer_from'] => 'ab ' . $d($r['offer_from']),
        (bool) $r['offer_until'] => 'bis ' . $d($r['offer_until']),
        default => '',
    };
    return 'Angebot' . ($r['offer_price'] !== null ? ' ' . number_format((float) $r['offer_price'], 2, ',', '.') . ' €' : '') . ($when ? ' · ' . $when : '');
}

// Cosmetics-Katalog (v5.3.0). Jeder Monats-Pass hat genau 6 eigene
// Cosmetics auf den Stufen 5/10/15/20/25/30 (Nutzerdesign 2026-10-09: "ich
// muesste lediglich 6 neue Cosmetics pro Monat erstellen"). Spaeter kommen
// Shop-Cosmetics (source: 'shop') dazu, alte Pass-Cosmetics wandern in den
// rotierenden Shop.
//
// Neuen Monat anlegen: 6 Eintraege mit passMonth 'YYYY-MM' + tier 5..30
// hinzufuegen und die passenden CSS-Klassen bauen: Borders/Frames in
// public/cosmetics.css (Klasse = "cos-" + id bzw. "pframe-" + id), Themes
// als html[data-theme="<themeKey>"] in public/style.css (+ Animation in
// public/theme-fx.js). Hat ein Monat (noch) keine Cosmetics, gibt es auf
// diesen Stufen stattdessen Coins (FALLBACK_COSMETIC_COINS in progression.js).

// Seit v6.3.0 (Nutzerdesign 2026-11-06) zusaetzlich 2 Profilbilder pro
// Monat: Stufe 13 = simpel (refined), Stufe 22 = besser (fancy) - type
// 'avatar', Bild public/avatars/<id>.svg. Ein Monat hat damit 8 Cosmetics.
// Aufbau pro Monat (Nutzerdesign 2026-10-09):
//   Stufe  5 / 20 = Profilbild-Rahmen (border)  - simpel / fancy
//   Stufe 10 / 25 = Profil-Rahmen um alle Widgets (frame) - simpel / fancy
//                   (fancy: kurze Einzeichnen-Animation + optionaler
//                   Profil-Hintergrund, im Editor ein-/ausschaltbar)
//   Stufe 15 / 30 = App-Theme (theme) - simpel mit Akzenten / fancy mit
//                   Animation (Einstellung: Aus / Nur bei Benutzung / Immer)
// Rahmen sieht jeder auf dem Profil, das Theme ist rein persoenlich.
// Seltenheiten (Nutzerdesign 2026-10-09): Basic (gratis, z.B. die Grund-
// Themes) -> Refined -> Fancy -> Animated. Pass: Stufe 5/10/15 Refined,
// 20/25 Fancy, 30 Animated. Shop-Preise nach Seltenheit x Typ.
const RARITIES = ['basic', 'refined', 'fancy', 'animated', 'animatedplus'];
// icon (v5.28.0, App-Icon-Skins): bewusst guenstig - Spass-Kauf (Nutzeridee)
// avatar (v6.1.0): eigenes Profilbild statt Riot-Icon. Kategorie steht, die
// Bilder entwirft der Nutzer spaeter. Eintrag: { id: 'avatar-...', type:
// 'avatar', name, rarity, source: 'shop' } + Bild public/avatars/<id>.svg
// (quadratisch, 256x256). Preise vorlaeufig.
const PRICES = {
  basic: { border: 0, frame: 0, theme: 0, icon: 0, avatar: 0 },
  refined: { border: 500, frame: 650, theme: 900, icon: 250, avatar: 400 },
  fancy: { border: 1000, frame: 1300, theme: 1600, icon: 500, avatar: 800 },
  animated: { border: 1600, frame: 1900, theme: 2400, avatar: 1300 },
  // Animated+ (v5.20.0): bisher nur Themes; Border/Rahmen-Preise fuer spaeter
  animatedplus: { border: 2600, frame: 3000, theme: 4000, avatar: 2000 }
};
const priceOf = c => (PRICES[c.rarity] || PRICES.refined)[c.type] || 0;

const COSMETICS = [
  // ----- Shop (v5.19.0): zeitlose, bunt gemischte Cosmetics (Designs aus
  // theme-lab/shop-*.html). Jahreszeiten gehoeren dem Monats-Pass. Jedes
  // Animated-Teil hat ein eigenes Easter Egg. Darstellung: shop-cosmetics.js
  // (Borders/Rahmen) und shop-scenes.js (Themes). -----
  { id: 'theme-shop-abyss', type: 'theme', name: 'Deep Abyss', rarity: 'animated', source: 'shop', themeKey: 'abyss', animated: true },
  { id: 'theme-shop-neon', type: 'theme', name: 'Neon City', rarity: 'animated', source: 'shop', themeKey: 'neon', animated: true },
  { id: 'border-shop-storm', type: 'border', name: 'Storm Crown', rarity: 'animated', source: 'shop' },
  { id: 'border-shop-obsidian', type: 'border', name: 'Obsidian Crown', rarity: 'animated', source: 'shop' },
  { id: 'frame-shop-arcane', type: 'frame', name: 'Arcane Circuit', rarity: 'animated', source: 'shop' },
  { id: 'theme-shop-starfall', type: 'theme', name: 'Starfall', rarity: 'fancy', source: 'shop', themeKey: 'starfall', animated: true },
  { id: 'theme-shop-koi', type: 'theme', name: 'Koi Garden', rarity: 'fancy', source: 'shop', themeKey: 'koi', animated: true },
  { id: 'border-shop-dragonfire', type: 'border', name: 'Dragonfire Ring', rarity: 'fancy', source: 'shop' },
  { id: 'border-shop-gyro', type: 'border', name: 'Gyro Orbit', rarity: 'fancy', source: 'shop' },
  { id: 'border-shop-chemtech', type: 'border', name: 'Chemtech', rarity: 'fancy', source: 'shop' },
  { id: 'frame-shop-void', type: 'frame', name: 'Void Rift', rarity: 'fancy', source: 'shop' },
  { id: 'frame-shop-clock', type: 'frame', name: 'Clockwork', rarity: 'fancy', source: 'shop' },
  { id: 'frame-shop-filigree', type: 'frame', name: 'Golden Filigree', rarity: 'fancy', source: 'shop' },
  { id: 'theme-shop-desert', type: 'theme', name: 'Desert Dusk', rarity: 'refined', source: 'shop', themeKey: 'desert' },
  { id: 'theme-shop-forest', type: 'theme', name: 'Emerald Forest', rarity: 'refined', source: 'shop', themeKey: 'forest' },
  { id: 'border-shop-ember', type: 'border', name: 'Ember Ring', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-frost', type: 'border', name: 'Frost Rim', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-moonlit', type: 'border', name: 'Moonlit Ring', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-thorn', type: 'border', name: 'Thorn Ring', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-runestone', type: 'border', name: 'Runestone Ring', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-compass', type: 'border', name: 'Compass Ring', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-iron', type: 'frame', name: 'Iron Frame', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-ivy', type: 'frame', name: 'Ivy Frame', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-rune', type: 'frame', name: 'Rune Frame', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-gilded', type: 'frame', name: 'Gilded Frame', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-marble', type: 'frame', name: 'Marble Frame', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-bamboo', type: 'frame', name: 'Bamboo Frame', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-plain', type: 'border', name: 'Plain Ring', rarity: 'basic', source: 'shop' },
  { id: 'border-shop-ash', type: 'border', name: 'Ash Ring', rarity: 'basic', source: 'shop' },
  { id: 'border-shop-silver', type: 'border', name: 'Silver Ring', rarity: 'basic', source: 'shop' },
  { id: 'frame-shop-slate', type: 'frame', name: 'Slate Frame', rarity: 'basic', source: 'shop' },
  { id: 'frame-shop-oak', type: 'frame', name: 'Oak Frame', rarity: 'basic', source: 'shop' },
  { id: 'frame-shop-paper', type: 'frame', name: 'Paper Frame', rarity: 'basic', source: 'shop' },
  // ----- Shop II (v5.20.0): zweite Welle aus theme-lab/ (alle vom Nutzer
  // abgenommen). Animated+ = neue, extrem seltene Stufe ueber Animated: nur
  // ab und zu ein auffaelliges, aufwendiges Teil (Magma Heart+ = Messlatte).
  // devChoice = "Developer's Choice": Hommage-Kits an die Lieblingsspiele des
  // Entwicklers (Theme + Border + Rahmen, jedes Teil mit eigenem Easter Egg).
  // Darstellung: shop-cosmetics-2.js (Borders/Rahmen), shop-scenes-2.js (Themes). -----
  { id: 'theme-shop-magmaplus', type: 'theme', name: 'Magma Heart+', rarity: 'animatedplus', source: 'shop', themeKey: 'magmaplus', animated: true },
  { id: 'theme-shop-magma', type: 'theme', name: 'Magma Heart', rarity: 'animated', source: 'shop', themeKey: 'magma', animated: true },
  { id: 'theme-dev-cyberpunk', type: 'theme', name: 'Neon Overdrive', rarity: 'animated', source: 'shop', themeKey: 'cyberpunk', animated: true, devChoice: true },
  { id: 'border-dev-optic', type: 'border', name: 'Optic Scan', rarity: 'animated', source: 'shop', devChoice: true },
  { id: 'frame-dev-netrunner', type: 'frame', name: 'Netrunner HUD', rarity: 'animated', source: 'shop', devChoice: true },
  { id: 'border-shop-lantern', type: 'border', name: 'Spirit Lantern', rarity: 'animated', source: 'shop' },
  { id: 'frame-shop-dragon', type: 'frame', name: 'Celestial Dragon', rarity: 'animated', source: 'shop' },
  { id: 'frame-shop-kraken', type: 'frame', name: 'Kraken', rarity: 'animated', source: 'shop' },
  { id: 'frame-shop-phoenix', type: 'frame', name: 'Phoenix', rarity: 'animated', source: 'shop' },
  { id: 'theme-shop-aurora', type: 'theme', name: 'Aurora', rarity: 'fancy', source: 'shop', themeKey: 'aurora', animated: true },
  { id: 'theme-shop-lanterns', type: 'theme', name: 'Lantern Festival', rarity: 'fancy', source: 'shop', themeKey: 'lanterns', animated: true },
  { id: 'theme-shop-skyisles', type: 'theme', name: 'Sky Isles', rarity: 'fancy', source: 'shop', themeKey: 'skyisles', animated: true },
  { id: 'border-shop-hexprism', type: 'border', name: 'Hextech Prism', rarity: 'fancy', source: 'shop' },
  { id: 'border-shop-bubble', type: 'border', name: 'Bubble Ring', rarity: 'fancy', source: 'shop' },
  { id: 'frame-shop-vines', type: 'frame', name: 'Runic Vines', rarity: 'fancy', source: 'shop' },
  { id: 'theme-shop-cherry', type: 'theme', name: 'Cherry Blossom Night', rarity: 'refined', source: 'shop', themeKey: 'cherry' },
  { id: 'theme-shop-arctic', type: 'theme', name: 'Arctic Shore', rarity: 'refined', source: 'shop', themeKey: 'arctic' },
  { id: 'border-shop-pearl', type: 'border', name: 'Pearl Ring', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-sunburst', type: 'border', name: 'Sunburst Ring', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-circuit', type: 'frame', name: 'Circuit Board', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-kintsugi', type: 'frame', name: 'Kintsugi', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-origami', type: 'frame', name: 'Origami', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-carved', type: 'frame', name: 'Carved Wood', rarity: 'refined', source: 'shop' },
  { id: 'frame-shop-mosaic', type: 'frame', name: 'Mosaic', rarity: 'refined', source: 'shop' },
  { id: 'border-shop-bronze', type: 'border', name: 'Bronze Ring', rarity: 'basic', source: 'shop' },
  { id: 'frame-shop-linen', type: 'frame', name: 'Linen Frame', rarity: 'basic', source: 'shop' },
  { id: 'frame-shop-night', type: 'frame', name: 'Night Frame', rarity: 'basic', source: 'shop' },
  // ----- App-Icon-Skins (v5.28.0, Nutzeridee): aendern Taskleisten- und
  // Tray-Icon live (electron-main.js applyAppIcon). Statisch, Designs aus
  // theme-lab/shop-app-icons.html, Bilder in public/app-icons/<id>.png -----
  { id: 'icon-shop-golden', type: 'icon', name: 'Golden Pony', rarity: 'refined', source: 'shop' },
  { id: 'icon-shop-pixel', type: 'icon', name: 'Pixel Pony', rarity: 'refined', source: 'shop' },
  { id: 'icon-shop-sunset', type: 'icon', name: 'Sunset Pony', rarity: 'refined', source: 'shop' },
  { id: 'icon-shop-lowpoly', type: 'icon', name: 'Low-Poly Pony', rarity: 'refined', source: 'shop' },
  { id: 'icon-shop-coin', type: 'icon', name: 'Lucky Coin', rarity: 'refined', source: 'shop' },
  { id: 'icon-shop-neon', type: 'icon', name: 'Neon Pony', rarity: 'fancy', source: 'shop' },
  { id: 'icon-shop-crystal', type: 'icon', name: 'Crystal Core', rarity: 'fancy', source: 'shop' },
  { id: 'icon-shop-galaxy', type: 'icon', name: 'Galaxy Pony', rarity: 'fancy', source: 'shop' },
  { id: 'icon-shop-crest', type: 'icon', name: 'Royal Crest', rarity: 'fancy', source: 'shop' },
  { id: 'icon-shop-unicorn', type: 'icon', name: 'Secretly a Unicorn', rarity: 'fancy', source: 'shop' },
  // ----- Basic (v5.17.0): zu jedem Grund-Theme eine schlichte Border + ein
  // schlichter Rahmen in dessen Farben. Hat jeder (base: true), frei
  // kombinierbar mit jedem Theme (Nutzerwunsch: alles mit allem). -----
  { id: 'icon-base-classic', type: 'icon', name: 'Classic 3TP', rarity: 'basic', base: true },
  { id: 'border-base-classic', type: 'border', name: 'Classic Ring', rarity: 'basic', base: true },
  { id: 'frame-base-classic', type: 'frame', name: 'Classic Frame', rarity: 'basic', base: true },
  { id: 'border-base-graphite', type: 'border', name: 'Graphite Ring', rarity: 'basic', base: true },
  { id: 'frame-base-graphite', type: 'frame', name: 'Graphite Frame', rarity: 'basic', base: true },
  { id: 'border-base-light', type: 'border', name: 'Light Ring', rarity: 'basic', base: true },
  { id: 'frame-base-light', type: 'frame', name: 'Light Frame', rarity: 'basic', base: true },
  { id: 'border-base-hextech', type: 'border', name: 'Hextech Ring', rarity: 'basic', base: true },
  { id: 'frame-base-hextech', type: 'frame', name: 'Hextech Frame', rarity: 'basic', base: true },
  { id: 'border-base-arcane', type: 'border', name: 'Arcane Ring', rarity: 'basic', base: true },
  { id: 'frame-base-arcane', type: 'frame', name: 'Arcane Frame', rarity: 'basic', base: true },
  { id: 'border-base-noxus', type: 'border', name: 'Noxus Ring', rarity: 'basic', base: true },
  { id: 'frame-base-noxus', type: 'frame', name: 'Noxus Frame', rarity: 'basic', base: true },
  { id: 'border-base-freljord', type: 'border', name: 'Freljord Ring', rarity: 'basic', base: true },
  { id: 'frame-base-freljord', type: 'frame', name: 'Freljord Frame', rarity: 'basic', base: true },
  { id: 'border-base-ionia', type: 'border', name: 'Ionia Ring', rarity: 'basic', base: true },
  { id: 'frame-base-ionia', type: 'frame', name: 'Ionia Frame', rarity: 'basic', base: true },

  // ----- Oktober 2026: Halloween (schwarz / grau / orange) -----
  // passUntil (Nutzerwunsch 2026-11-04): fuer November gab es keinen neuen
  // Pass, die Oktober-Belohnungen laufen im November-Pass weiter
  { id: 'border-2026-10-pumpkin', type: 'border', name: 'Pumpkin Ring', rarity: 'refined', passMonth: '2026-10', passUntil: '2026-11', tier: 5 },
  { id: 'frame-2026-10-cobweb', type: 'frame', name: 'Cobweb', rarity: 'refined', passMonth: '2026-10', passUntil: '2026-11', tier: 10 },
  { id: 'theme-2026-10-hallows', type: 'theme', name: 'All Hallows', rarity: 'refined', passMonth: '2026-10', passUntil: '2026-11', tier: 15, themeKey: 'hallows' },
  { id: 'border-2026-10-haunted', type: 'border', name: "Widow's Nest", rarity: 'fancy', passMonth: '2026-10', passUntil: '2026-11', tier: 20 },
  { id: 'frame-2026-10-manor', type: 'frame', name: 'Ectoplasm Manor', rarity: 'fancy', passMonth: '2026-10', passUntil: '2026-11', tier: 25, hasBackground: true },
  { id: 'theme-2026-10-haunted', type: 'theme', name: 'Haunted Night', rarity: 'animated', passMonth: '2026-10', passUntil: '2026-11', tier: 30, themeKey: 'haunted', animated: true },

  // ----- Dezember 2026 (v6.4.0): Stufen 5-15 Winter, 20-30 Weihnachten -----
  { id: 'border-2026-12-frost', type: 'border', name: 'Frost Ring', rarity: 'refined', passMonth: '2026-12', tier: 5 },
  { id: 'frame-2026-12-snowdrift', type: 'frame', name: 'Snowdrift', rarity: 'refined', passMonth: '2026-12', tier: 10 },
  { id: 'avatar-pass-2026-12-snow', type: 'avatar', name: 'Snow Pony', rarity: 'refined', passMonth: '2026-12', tier: 13 },
  { id: 'theme-2026-12-village', type: 'theme', name: 'Winter Village', rarity: 'refined', passMonth: '2026-12', tier: 15, themeKey: 'village' },
  { id: 'border-2026-12-garland', type: 'border', name: 'Garland Ring', rarity: 'fancy', passMonth: '2026-12', tier: 20 },
  { id: 'avatar-pass-2026-12-yule', type: 'avatar', name: 'Yule Steed', rarity: 'fancy', passMonth: '2026-12', tier: 22, animated: true },
  { id: 'frame-2026-12-fireside', type: 'frame', name: 'Fireside', rarity: 'fancy', passMonth: '2026-12', tier: 25, hasBackground: true },
  { id: 'theme-2026-12-christmas', type: 'theme', name: 'Christmas Eve', rarity: 'animated', passMonth: '2026-12', tier: 30, themeKey: 'christmas', animated: true },
  // Januar 2027: Lunar New Year (Nutzerwahl 2026-12-11, Entwuerfe
  // theme-lab/2027-01-spring.html + 2027-01-dragon.html abgenommen)
  { id: 'border-2027-01-envelope', type: 'border', name: 'Red Envelope', rarity: 'refined', passMonth: '2027-01', tier: 5 },
  { id: 'frame-2027-01-papercut', type: 'frame', name: 'Paper Cut', rarity: 'refined', passMonth: '2027-01', tier: 10 },
  { id: 'avatar-pass-2027-01-lucky', type: 'avatar', name: 'Lucky Pony', rarity: 'refined', passMonth: '2027-01', tier: 13 },
  { id: 'theme-2027-01-courtyard', type: 'theme', name: 'Spring Courtyard', rarity: 'refined', passMonth: '2027-01', tier: 15, themeKey: 'courtyard' },
  { id: 'border-2027-01-coil', type: 'border', name: 'Golden Coil', rarity: 'fancy', passMonth: '2027-01', tier: 20 },
  { id: 'avatar-pass-2027-01-jade', type: 'avatar', name: 'Jade Steed', rarity: 'fancy', passMonth: '2027-01', tier: 22, animated: true },
  { id: 'frame-2027-01-crest', type: 'frame', name: 'Dragon Crest', rarity: 'fancy', passMonth: '2027-01', tier: 25, hasBackground: true },
  { id: 'theme-2027-01-dragon', type: 'theme', name: 'Dragon Parade', rarity: 'animated', passMonth: '2027-01', tier: 30, themeKey: 'dragon', animated: true },

  // ----- Profilbilder (v6.3.0) - Bilder: public/avatars/<id>.svg, erzeugt
  // von theme-lab/avatars/build-avatars.js. Pass: Stufe 13 simpel, 22 besser.
  { id: 'avatar-pass-2026-11-pumpkin', type: 'avatar', name: 'Pumpkin Pony', rarity: 'refined', passMonth: '2026-11', tier: 13 },
  { id: 'avatar-pass-2026-11-haunted', type: 'avatar', name: 'Phantom Steed', rarity: 'fancy', passMonth: '2026-11', tier: 22, animated: true },
  { id: 'avatar-shop-golden', type: 'avatar', name: 'Golden Mane', rarity: 'refined', source: 'shop' },
  { id: 'avatar-shop-crimson', type: 'avatar', name: 'Crimson Charger', rarity: 'refined', source: 'shop' },
  { id: 'avatar-shop-meadow', type: 'avatar', name: 'Meadow Pony', rarity: 'refined', source: 'shop' },
  { id: 'avatar-shop-tide', type: 'avatar', name: 'Tidecaller', rarity: 'refined', source: 'shop' },
  { id: 'avatar-shop-dusk', type: 'avatar', name: 'Lavender Dusk', rarity: 'refined', source: 'shop' },
  { id: 'avatar-shop-hextech', type: 'avatar', name: 'Hextech Steed', rarity: 'fancy', source: 'shop' },
  { id: 'avatar-shop-ember', type: 'avatar', name: 'Ember Mare', rarity: 'fancy', source: 'shop' },
  { id: 'avatar-shop-galaxy', type: 'avatar', name: 'Starborn Unicorn', rarity: 'fancy', source: 'shop' },
  { id: 'avatar-shop-crowned', type: 'avatar', name: 'Royal Pony', rarity: 'fancy', source: 'shop' },
  { id: 'avatar-shop-prism', type: 'avatar', name: 'Prism Pony', rarity: 'animated', source: 'shop', animated: true },
  { id: 'avatar-shop-cyber', type: 'avatar', name: 'Neon Runner', rarity: 'animated', source: 'shop', animated: true }
];

const byId = new Map(COSMETICS.map(c => [c.id, c]));

function getCosmetic(id) {
  return byId.get(id) || null;
}

// Liegt c im Pass dieses Monats? passUntil = letzter Monat, falls ein Pass
// verlaengert wurde
const passLastMonth = c => c.passUntil || c.passMonth;
const inPass = (c, month) => !!c.passMonth && month >= c.passMonth && month <= passLastMonth(c);

function passCosmetic(month, tier) {
  return COSMETICS.find(c => inPass(c, month) && c.tier === tier) || null;
}

module.exports = { COSMETICS, RARITIES, PRICES, priceOf, getCosmetic, passCosmetic, passLastMonth, inPass };

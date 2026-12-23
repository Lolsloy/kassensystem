// Erzeugt public/icons und src/lib/icons.json aus Microsofts Fluent Emoji (MIT) und den eigenen Zeichnungen in own-icons.mjs.
// Bewusst nicht dabei: Alkohol und Schwein. Neue Icons: Namen unten ergänzen, dann `npm run icons`.
import { createRequire } from 'node:module'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { own } from './own-icons.mjs'
const { icons, width = 32, height = 32 } = createRequire(import.meta.url)('@iconify-json/fluent-emoji/icons.json')
const wanted = {
  'cup-with-straw': 'Becher Cola Softdrink Limo', 'beverage-box': 'Saft Eistee Trinkpäckchen', 'potable-water': 'Wasser',
  'hot-beverage': 'Kaffee Tee Kakao', 'teacup-without-handle': 'Tee', teapot: 'Teekanne Tee', 'bubble-tea': 'Bubble Tea', 'glass-of-milk': 'Milch', 'baby-bottle': 'Flasche', ice: 'Eiswürfel',
  hamburger: 'Burger', 'hot-dog': 'Hotdog Wurst', 'french-fries': 'Pommes', pizza: 'Pizza', sandwich: 'Sandwich Toast', 'stuffed-flatbread': 'Döner Kebab Dürüm Pide', burrito: 'Wrap Burrito', taco: 'Taco', 'meat-on-bone': 'Fleisch Grill', 'poultry-leg': 'Hähnchen', 'cut-of-meat': 'Steak', pretzel: 'Brezel', 'baguette-bread': 'Baguette', bread: 'Brot', croissant: 'Croissant', bagel: 'Bagel', 'cheese-wedge': 'Käse', cooking: 'Spiegelei Ei', 'steaming-bowl': 'Suppe Nudeln', 'pot-of-food': 'Suppe Eintopf', spaghetti: 'Nudeln Pasta', 'green-salad': 'Salat', 'curry-rice': 'Curry Reis', sushi: 'Sushi', 'ear-of-corn': 'Mais', potato: 'Kartoffel', popcorn: 'Popcorn Snack', 'takeout-box': 'Asia Box',
  waffle: 'Waffel', pancakes: 'Pfannkuchen Crêpe', doughnut: 'Donut', cookie: 'Keks', cupcake: 'Muffin Cupcake', shortcake: 'Kuchen Torte', 'birthday-cake': 'Torte Geburtstag', pie: 'Kuchen Pie', 'chocolate-bar': 'Schokolade Riegel', candy: 'Bonbon Süßigkeit', lollipop: 'Lutscher', 'soft-ice-cream': 'Softeis Eis', 'ice-cream': 'Eis', 'shaved-ice': 'Slush Eis', custard: 'Pudding', 'honey-pot': 'Honig',
  'red-apple': 'Apfel', banana: 'Banane', strawberry: 'Erdbeere', grapes: 'Trauben', watermelon: 'Melone', tangerine: 'Orange', lemon: 'Zitrone', cherries: 'Kirschen', pineapple: 'Ananas', peach: 'Pfirsich',
  falafel: 'Falafel', 'cooked-rice': 'Reis', 'shallow-pan-of-food': 'Pfanne Paella Reis Biryani', flatbread: 'Fladenbrot Pita', dumpling: 'Manti Teigtasche', olive: 'Oliven', avocado: 'Avocado Guacamole', tomato: 'Tomate', cucumber: 'Gurke', carrot: 'Karotte', eggplant: 'Aubergine', 'bell-pepper': 'Paprika', 'hot-pepper': 'Chili Peperoni Scharf', onion: 'Zwiebel', garlic: 'Knoblauch', 'leafy-green': 'Salat Gemüse', broccoli: 'Brokkoli', mushroom: 'Pilze Champignon', peanuts: 'Erdnüsse Nüsse', chestnut: 'Maroni Kastanien', egg: 'Ei', butter: 'Butter', salt: 'Salz Gewürz', 'canned-food': 'Dose Konserve', jar: 'Glas Marmelade', fish: 'Fisch', 'fried-shrimp': 'Garnele', shrimp: 'Garnele', 'bento-box': 'Bento Box Menü', 'rice-ball': 'Reisbällchen', oden: 'Spieße', dango: 'Dango Mochi', 'moon-cake': 'Mondkuchen Maamoul Gebäck', 'fortune-cookie': 'Glückskeks', fondue: 'Fondue Käse', mango: 'Mango', coconut: 'Kokosnuss', 'kiwi-fruit': 'Kiwi', melon: 'Honigmelone', pear: 'Birne', 'green-apple': 'Apfel grün', blueberries: 'Heidelbeeren', lime: 'Limette', mate: 'Mate Tee', 'bowl-with-spoon': 'Müsli Schüssel', chopsticks: 'Stäbchen Asia', 'crescent-moon': 'Mond Ramadan',
  't-shirt': 'T-Shirt Kleidung', ticket: 'Ticket Karte', 'admission-tickets': 'Eintritt Karten', 'wrapped-gift': 'Geschenk', 'teddy-bear': 'Teddy Spielzeug', balloon: 'Ballon', bouquet: 'Blumen', candle: 'Kerze', books: 'Bücher', 'shopping-bags': 'Tasche', package: 'Paket', star: 'Stern', fire: 'Scharf Angebot', snowflake: 'Kalt Winter', sunflower: 'Blume', label: 'Preisschild', 'money-with-wings': 'Geld', 'party-popper': 'Party', 'convenience-store': 'Laden Stand', 'fork-and-knife': 'Besteck Essen', 'red-heart': 'Herz',
}
const dir = new URL('../public/icons/', import.meta.url)
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
const out = {}
const list = Object.entries(wanted)
const at = list.findIndex(([k]) => k === 'red-apple')
list.splice(at, 0, ...Object.entries(own).map(([k, o]) => [k, o.tags]))
for (const [name, tags] of list) {
  const i = own[name] ?? icons[name]
  if (!i) { console.warn('fehlt:', name); continue }
  const id = name.replace(/\W/g, '')
  const body = i.body.replace(/id="([^"]+)"/g, `id="${id}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${id}$1)`).replace(/href="#([^"]+)"/g, `href="#${id}$1"`)
  writeFileSync(new URL(name + ".svg", dir), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${i.width ?? width} ${i.height ?? height}">${body}</svg>`)
  out[name] = tags
}
writeFileSync(new URL('../src/lib/icons.json', import.meta.url), JSON.stringify(out))
console.log(Object.keys(out).length, 'Icons')

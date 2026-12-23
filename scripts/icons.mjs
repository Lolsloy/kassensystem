// Erzeugt public/icons und src/lib/icons.json aus Microsofts Fluent Emoji (MIT). Neue Icons: Namen unten ergänzen, dann `npm run icons`.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
const { icons, width = 32, height = 32 } = createRequire(import.meta.url)('@iconify-json/fluent-emoji/icons.json')
const wanted = {
  'cup-with-straw': 'Becher Cola Softdrink Limo', 'beverage-box': 'Saft Eistee Trinkpäckchen', 'tumbler-glass': 'Glas Wasser Whisky', 'tropical-drink': 'Cocktail Saft', 'potable-water': 'Wasser',
  'hot-beverage': 'Kaffee Tee Kakao', 'teacup-without-handle': 'Tee Punsch', teapot: 'Teekanne Tee', 'bubble-tea': 'Bubble Tea', 'glass-of-milk': 'Milch', 'beer-mug': 'Bier', 'clinking-beer-mugs': 'Bier', 'wine-glass': 'Wein Glühwein', 'cocktail-glass': 'Cocktail', 'bottle-with-popping-cork': 'Sekt Flasche', 'baby-bottle': 'Flasche', ice: 'Eiswürfel',
  hamburger: 'Burger', 'hot-dog': 'Hotdog Wurst', 'french-fries': 'Pommes', pizza: 'Pizza', sandwich: 'Sandwich Toast', 'stuffed-flatbread': 'Döner Kebab', burrito: 'Wrap Burrito', taco: 'Taco', 'meat-on-bone': 'Fleisch Grill', 'poultry-leg': 'Hähnchen', 'cut-of-meat': 'Steak', bacon: 'Speck', pretzel: 'Brezel', 'baguette-bread': 'Baguette', bread: 'Brot', croissant: 'Croissant', bagel: 'Bagel', 'cheese-wedge': 'Käse', cooking: 'Spiegelei Ei', 'steaming-bowl': 'Suppe Nudeln', 'pot-of-food': 'Suppe Eintopf', spaghetti: 'Nudeln Pasta', 'green-salad': 'Salat', 'curry-rice': 'Curry Reis', sushi: 'Sushi', 'ear-of-corn': 'Mais', potato: 'Kartoffel', popcorn: 'Popcorn Snack', 'takeout-box': 'Asia Box',
  waffle: 'Waffel', pancakes: 'Pfannkuchen Crêpe', doughnut: 'Donut', cookie: 'Keks', cupcake: 'Muffin Cupcake', shortcake: 'Kuchen Torte', 'birthday-cake': 'Torte Geburtstag', pie: 'Kuchen Pie', 'chocolate-bar': 'Schokolade Riegel', candy: 'Bonbon Süßigkeit', lollipop: 'Lutscher', 'soft-ice-cream': 'Softeis Eis', 'ice-cream': 'Eis', 'shaved-ice': 'Slush Eis', custard: 'Pudding', 'honey-pot': 'Honig',
  'red-apple': 'Apfel', banana: 'Banane', strawberry: 'Erdbeere', grapes: 'Trauben', watermelon: 'Melone', tangerine: 'Orange', lemon: 'Zitrone', cherries: 'Kirschen', pineapple: 'Ananas', peach: 'Pfirsich',
  't-shirt': 'T-Shirt Kleidung', ticket: 'Los Ticket Tombola', 'admission-tickets': 'Eintritt Karten', 'wrapped-gift': 'Geschenk', 'teddy-bear': 'Teddy Spielzeug', balloon: 'Ballon', bouquet: 'Blumen', candle: 'Kerze', books: 'Bücher', 'shopping-bags': 'Tasche', package: 'Paket', star: 'Stern', fire: 'Scharf Angebot', snowflake: 'Kalt Winter', 'christmas-tree': 'Weihnachten', sunflower: 'Blume', label: 'Preisschild', 'money-with-wings': 'Geld', 'party-popper': 'Party', 'convenience-store': 'Laden Stand', 'fork-and-knife': 'Besteck Essen', 'red-heart': 'Herz',
}
const dir = new URL('../public/icons/', import.meta.url)
mkdirSync(dir, { recursive: true })
const out = {}
for (const [name, tags] of Object.entries(wanted)) {
  const i = icons[name]
  if (!i) { console.warn('fehlt:', name); continue }
  const id = name.replace(/\W/g, '')
  const body = i.body.replace(/id="([^"]+)"/g, `id="${id}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${id}$1)`).replace(/href="#([^"]+)"/g, `href="#${id}$1"`)
  writeFileSync(new URL(name + ".svg", dir), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${i.width ?? width} ${i.height ?? height}">${body}</svg>`)
  out[name] = tags
}
writeFileSync(new URL('../src/lib/icons.json', import.meta.url), JSON.stringify(out))
console.log(Object.keys(out).length, 'Icons')

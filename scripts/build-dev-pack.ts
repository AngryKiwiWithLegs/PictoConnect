// Builds content/packs/dev-core/pack.json from Microsoft Fluent Emoji (flat, MIT).
// These are development placeholders so the bridge can run end to end before
// the tutor's own picture library is imported. Run: npm run pack:dev

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateClb } from '../packages/core/src/clb';
import { estimateTasks } from '../packages/core/src/taskTags';
import type { Asset, Concept, ContentPack } from '../packages/core/src/types';

const require = createRequire(import.meta.url);
const icons = require('@iconify-json/fluent-emoji-flat/icons.json') as {
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
};

type Row = [icon: string, label: string, words: string[], concept: Concept, scenes: string[], actions?: string[]];

// label is the circle target name; words are what the picture may stand for.
const ROWS: Row[] = [
  // food and drink
  ['potable-water', 'water', ['water'], 'object', ['food', 'home']],
  ['glass-of-milk', 'milk', ['milk'], 'object', ['food']],
  ['cup-with-straw', 'cup', ['cup', 'drink', 'juice'], 'object', ['food'], ['drink']],
  ['hot-beverage', 'coffee', ['coffee', 'tea'], 'object', ['food']],
  ['bread', 'bread', ['bread'], 'object', ['food', 'shopping']],
  ['red-apple', 'apple', ['apple', 'fruit'], 'object', ['food', 'shopping']],
  ['banana', 'banana', ['banana', 'fruit'], 'object', ['food', 'shopping']],
  ['cooked-rice', 'rice', ['rice'], 'object', ['food']],
  ['egg', 'egg', ['egg'], 'object', ['food']],
  ['pizza', 'pizza', ['pizza'], 'object', ['food']],
  ['sandwich', 'sandwich', ['sandwich'], 'object', ['food']],
  ['fish', 'fish', ['fish'], 'object', ['food']],
  ['carrot', 'carrot', ['carrot', 'vegetable'], 'object', ['food', 'shopping']],
  ['potato', 'potato', ['potato'], 'object', ['food', 'shopping']],
  ['poultry-leg', 'chicken', ['chicken', 'meat'], 'object', ['food']],
  ['green-salad', 'salad', ['salad'], 'object', ['food']],
  ['pot-of-food', 'food', ['food', 'soup', 'cook'], 'object', ['food', 'home'], ['cook']],
  ['fork-and-knife-with-plate', 'plate', ['eat', 'meal', 'lunch', 'dinner', 'breakfast', 'plate'], 'action', ['food']],
  ['spoon', 'spoon', ['spoon'], 'object', ['food']],
  // home
  ['house', 'house', ['house', 'home'], 'place', ['home']],
  ['door', 'door', ['door'], 'object', ['home']],
  ['key', 'key', ['key'], 'object', ['home']],
  ['bed', 'bed', ['bed'], 'object', ['home']],
  ['person-in-bed', 'person', ['sleep', 'rest'], 'action', ['home', 'clinic']],
  ['toilet', 'toilet', ['toilet', 'bathroom', 'washroom'], 'object', ['home', 'school']],
  ['shower', 'shower', ['shower'], 'object', ['home']],
  ['soap', 'soap', ['soap', 'wash'], 'object', ['home'], ['wash']],
  ['toothbrush', 'toothbrush', ['toothbrush', 'brush'], 'object', ['home'], ['brush']],
  ['television', 'television', ['television', 'tv'], 'object', ['home']],
  ['mobile-phone', 'phone', ['phone', 'cellphone'], 'object', ['home', 'school']],
  ['telephone-receiver', 'phone', ['call'], 'action', ['home']],
  ['laptop', 'computer', ['computer', 'laptop'], 'object', ['school', 'work']],
  ['envelope', 'letter', ['letter', 'mail', 'email'], 'object', ['home']],
  // school and work
  ['school', 'school', ['school'], 'place', ['school']],
  ['teacher', 'teacher', ['teacher'], 'person', ['school']],
  ['student', 'student', ['student'], 'person', ['school']],
  ['books', 'book', ['book'], 'object', ['school']],
  ['open-book', 'book', ['read'], 'action', ['school']],
  ['pencil', 'pencil', ['pencil', 'pen'], 'object', ['school']],
  ['writing-hand', 'hand', ['write'], 'action', ['school']],
  ['backpack', 'backpack', ['backpack', 'schoolbag'], 'object', ['school']],
  ['office-building', 'building', ['office', 'work', 'building'], 'place', ['work']],
  ['alarm-clock', 'clock', ['clock', 'time', 'alarm'], 'object', ['time']],
  ['spiral-calendar', 'calendar', ['calendar', 'date', 'appointment', 'day'], 'object', ['time', 'clinic']],
  // people
  ['man', 'man', ['man'], 'person', ['people']],
  ['woman', 'woman', ['woman'], 'person', ['people']],
  ['boy', 'boy', ['boy'], 'person', ['people']],
  ['girl', 'girl', ['girl'], 'person', ['people']],
  ['baby', 'baby', ['baby'], 'person', ['people']],
  ['child', 'child', ['child', 'kid'], 'person', ['people']],
  ['people-hugging', 'people', ['family', 'hug'], 'person', ['people']],
  ['waving-hand', 'hand', ['hello', 'hi', 'bye', 'goodbye', 'wave'], 'action', ['people']],
  ['handshake', 'hands', ['meet', 'friend', 'greet'], 'action', ['people']],
  ['thumbs-up', 'hand', ['good', 'ok', 'great'], 'feeling', ['people']],
  ['thumbs-down', 'hand', ['bad'], 'feeling', ['people']],
  // clinic and body
  ['hospital', 'hospital', ['hospital'], 'place', ['clinic']],
  ['health-worker', 'doctor', ['doctor', 'nurse'], 'person', ['clinic']],
  ['stethoscope', 'stethoscope', ['stethoscope', 'checkup'], 'object', ['clinic']],
  ['pill', 'pill', ['pill', 'medicine', 'medication', 'tablet'], 'object', ['clinic']],
  ['syringe', 'needle', ['needle', 'injection', 'shot', 'vaccine'], 'object', ['clinic']],
  ['thermometer', 'thermometer', ['thermometer', 'temperature'], 'object', ['clinic']],
  ['face-with-thermometer', 'face', ['sick', 'fever', 'ill'], 'feeling', ['clinic']],
  ['face-with-head-bandage', 'face', ['hurt', 'injury', 'headache'], 'feeling', ['clinic']],
  ['nauseated-face', 'face', ['nausea', 'vomit'], 'feeling', ['clinic']],
  ['adhesive-bandage', 'bandage', ['bandage'], 'object', ['clinic']],
  ['ambulance', 'ambulance', ['ambulance', 'emergency'], 'object', ['clinic', 'emergency']],
  ['sos-button', 'help', ['help'], 'action', ['clinic', 'emergency']],
  ['glasses', 'glasses', ['glasses'], 'object', ['clothes']],
  ['tooth', 'tooth', ['tooth', 'dentist'], 'body', ['clinic', 'body']],
  ['ear', 'ear', ['ear', 'hear', 'listen'], 'body', ['body'], ['hear', 'listen']],
  ['eye', 'eye', ['eye', 'see', 'look'], 'body', ['body'], ['see', 'look']],
  ['nose', 'nose', ['nose', 'smell'], 'body', ['body'], ['smell']],
  ['mouth', 'mouth', ['mouth'], 'body', ['body']],
  ['leg', 'leg', ['leg'], 'body', ['body']],
  ['foot', 'foot', ['foot'], 'body', ['body']],
  ['hand-with-fingers-splayed', 'hand', ['hand', 'finger'], 'body', ['body']],
  ['drop-of-blood', 'blood', ['blood'], 'body', ['clinic', 'body']],
  // transport and places
  ['bus', 'bus', ['bus'], 'object', ['transport']],
  ['bus-stop', 'bus stop', ['bus stop', 'station'], 'place', ['transport']],
  ['automobile', 'car', ['car'], 'object', ['transport']],
  ['taxi', 'taxi', ['taxi', 'cab'], 'object', ['transport']],
  ['bicycle', 'bicycle', ['bicycle', 'bike'], 'object', ['transport']],
  ['train', 'train', ['train'], 'object', ['transport']],
  ['airplane', 'airplane', ['airplane', 'plane', 'fly'], 'object', ['transport'], ['fly']],
  ['person-walking', 'person', ['walk'], 'action', ['transport']],
  ['person-running', 'person', ['run'], 'action', ['transport']],
  ['stop-sign', 'stop sign', ['stop sign', 'stop'], 'object', ['transport']],
  ['world-map', 'map', ['map'], 'object', ['transport']],
  ['round-pushpin', 'pin', ['address', 'location'], 'object', ['transport']],
  ['ticket', 'ticket', ['ticket'], 'object', ['transport']],
  // shopping and money
  ['convenience-store', 'store', ['store', 'shop'], 'place', ['shopping']],
  ['shopping-cart', 'cart', ['cart', 'shopping', 'buy'], 'object', ['shopping'], ['buy']],
  ['shopping-bags', 'bag', ['bag'], 'object', ['shopping']],
  ['money-bag', 'money', ['money'], 'object', ['shopping']],
  ['dollar-banknote', 'dollar', ['dollar', 'cash'], 'object', ['shopping']],
  ['credit-card', 'card', ['card', 'credit card', 'pay'], 'object', ['shopping'], ['pay']],
  // clothes and weather
  ['t-shirt', 'shirt', ['shirt', 't-shirt', 'clothes'], 'object', ['clothes']],
  ['running-shoe', 'shoe', ['shoe'], 'object', ['clothes']],
  ['jeans', 'pants', ['pants', 'jeans'], 'object', ['clothes']],
  ['coat', 'coat', ['coat', 'jacket'], 'object', ['clothes', 'weather']],
  ['socks', 'sock', ['sock'], 'object', ['clothes']],
  ['gloves', 'glove', ['glove'], 'object', ['clothes', 'weather']],
  ['umbrella', 'umbrella', ['umbrella'], 'object', ['weather']],
  ['sun', 'sun', ['sun', 'sunny'], 'object', ['weather']],
  ['cloud-with-rain', 'rain', ['rain'], 'object', ['weather']],
  ['snowflake', 'snow', ['snow'], 'object', ['weather']],
  // feelings
  ['grinning-face', 'face', ['happy'], 'feeling', ['feelings']],
  ['crying-face', 'face', ['sad', 'cry'], 'feeling', ['feelings']],
  ['tired-face', 'face', ['tired'], 'feeling', ['feelings']],
  ['worried-face', 'face', ['worried', 'scared', 'afraid'], 'feeling', ['feelings']],
  ['angry-face', 'face', ['angry'], 'feeling', ['feelings']],
  ['red-heart', 'heart', ['love', 'like'], 'feeling', ['feelings']],
  // animals
  ['dog', 'dog', ['dog'], 'object', ['animals']],
  ['cat', 'cat', ['cat'], 'object', ['animals']],
  // actions (the plan: "words that can be shown in a picture come first: ...demonstrable actions before abstract words" — more
  // concrete verbs depicted as someone actually doing them, not just a
  // related object; same already-licensed Fluent Emoji source, no new
  // import pipeline needed)
  ['person-swimming', 'person', ['swim'], 'action', ['sports']],
  ['man-dancing', 'person', ['dance'], 'action', ['people']],
  ['man-biking', 'person', ['cycle', 'ride'], 'action', ['sports', 'transport']],
  ['man-climbing', 'person', ['climb'], 'action', ['sports']],
  ['woman-cook', 'cook', ['cook'], 'action', ['food', 'home']],
  ['clapping-hands', 'hands', ['clap'], 'action', ['people']],
  ['person-in-lotus-position', 'person', ['sit'], 'action', ['home']],
  ['man-standing', 'person', ['stand'], 'action', ['home']],
  ['building-construction', 'building', ['build'], 'action', ['work']],
  ['paintbrush', 'paintbrush', ['draw', 'paint'], 'action', ['school']],
  // feelings (abstract — the plan: "abstract words... are shown with a scene plus an expression plus a sentence, without forcing an animation")
  ['thinking-face', 'face', ['think'], 'feeling', ['feelings']],
  ['rolling-on-the-floor-laughing', 'face', ['laugh'], 'feeling', ['feelings']],
];

const FULL: { x: number; y: number; w: number; h: number } = { x: 0.06, y: 0.06, w: 0.88, h: 0.88 };

function svgFor(name: string): string {
  const icon = icons.icons[name];
  if (!icon) throw new Error(`Fluent Emoji has no icon named "${name}"`);
  const w = icon.width ?? icons.width ?? 32;
  const h = icon.height ?? icons.height ?? 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${icon.body}</svg>`;
}

const ids = new Set<string>();
const assets: Asset[] = ROWS.map(([icon, label, words, concept, scenes, actions]) => {
  if (ids.has(icon)) throw new Error(`duplicate asset ${icon}`);
  ids.add(icon);
  return {
    id: icon,
    kind: 'image',
    label,
    words,
    concept,
    ...(actions ? { actions } : {}),
    scenes,
    targets: [{ label, box: FULL }],
    source: { origin: 'Microsoft Fluent Emoji (flat), via @iconify-json/fluent-emoji-flat', license: 'MIT', author: 'Microsoft Corporation' },
    styleVersion: 'dev-fluent-flat',
    review: 'approved',
    svg: svgFor(icon),
    clb: estimateClb({ label, concept, scenes }),
    tasks: estimateTasks(scenes),
  };
});

const pack: ContentPack = {
  id: 'dev-core',
  version: '0.1.0',
  name: 'Development placeholders (Fluent Emoji)',
  note: 'Placeholders for development only. Replace with the tutor library and reviewed pictures before real use.',
  assets,
};

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'content', 'packs', 'dev-core');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'pack.json'), JSON.stringify(pack) + '\n');
console.log(`dev-core: ${assets.length} assets -> ${join(outDir, 'pack.json')}`);

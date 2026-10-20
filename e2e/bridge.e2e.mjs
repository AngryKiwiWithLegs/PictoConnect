// Two phones in one browser: tutor and learner, through the real relay and a
// mock AI provider. See e2e/README.md for how to run it.
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Needs Playwright: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

const APP = process.env.APP_URL ?? 'http://localhost:8081';
const OUT = process.argv[2] ?? 'e2e/screenshots';
await import('node:fs').then((fs) => fs.mkdirSync(OUT, { recursive: true }));
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const log = (...a) => console.log('•', ...a);
const assert = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); log('ok', msg); };

const browser = await chromium.launch();
const tutorCtx = await browser.newContext(phone);
const learnerCtx = await browser.newContext(phone);
const tutor = await tutorCtx.newPage();
const learner = await learnerCtx.newPage();
const errors = [];
for (const [name, p] of [['tutor', tutor], ['learner', learner]]) {
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
}
const id = (p, testId) => p.locator(`[data-testid="${testId}"]`).first();
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

await tutor.goto(APP);
await id(tutor, 'role-tutor').click();
await shot(tutor, '01-tutor-home');
await id(tutor, 'start-session').click();
await id(tutor, 'room-code').waitFor();
const room = (await id(tutor, 'room-code').innerText()).trim();
assert(/^\d{4}$/.test(room), `tutor got room code ${room}`);
await shot(tutor, '02-tutor-lobby');

await learner.goto(APP);
await id(learner, 'role-learner').click();
await shot(learner, '03-learner-home');
await id(learner, 'join').click();
for (const d of room) await id(learner, `key-${d}`).click();
await id(learner, 'canvas').waitFor();
log('learner joined');

await id(tutor, 'sentence-input').waitFor({ timeout: 5000 });
assert(true, 'tutor switched to the session automatically when the learner joined');

// 1. simple sentence -> picture + highlight on both phones
await id(tutor, 'sentence-input').fill('This is my cup.');
await id(tutor, 'send').click();
await learner.getByLabel('picture: cup').waitFor({ timeout: 5000 });
assert(true, 'learner sees the cup picture');
const hl = await learner.locator('[data-testid="sentence"]').innerText();
assert(/cup/.test(hl), `learner sees English: "${hl.replace(/\s+/g, ' ')}"`);
await tutor.waitForTimeout(800);
await shot(tutor, '04-tutor-cup');
await shot(learner, '05-learner-cup');

// 2. learner answers yes -> tutor sees it
await id(learner, 'respond-yes').click();
await id(tutor, 'hint-yes').waitFor({ timeout: 5000 });
assert(true, 'tutor sees the learner ✓');

// 3. learner taps the picture -> tap reaches tutor (circle flash, no assertion on animation)
await id(learner, 'picture').click();

// 4. idiom: rules show a runner, the AI layer removes it on both phones
await id(tutor, 'sentence-input').fill("Sorry, I'm running late.");
await id(tutor, 'send').click();
await learner.getByLabel('picture: person').waitFor({ timeout: 5000 });
assert(true, 'fast layer first shows the runner picture');
await learner.getByLabel('no picture').waitFor({ timeout: 8000 });
assert(true, 'AI layer replaced it with "no picture" on the learner phone');
await tutor.getByLabel('no picture').waitFor({ timeout: 3000 });
await shot(learner, '06-learner-idiom-no-picture');

// 5. question + Didn't get it -> tutor gets the hint, learner sees fewer words
await id(tutor, 'sentence-input').fill('Do you want water or milk?');
await id(tutor, 'send').click();
await learner.getByLabel(/picture: (water|milk)/).waitFor({ timeout: 5000 });
await learner.waitForTimeout(900);
await id(learner, 'respond-lost').click();
await id(tutor, 'hint-lost').waitFor({ timeout: 5000 });
assert(true, 'tutor sees Didn\'t get it with "slower, simpler"');
const focus = (await learner.locator('[data-testid="sentence"]').innerText()).replace(/\s+/g, ' ').trim();
assert(focus.split(' ').length <= 3, `learner now sees fewer words: "${focus}"`);
await shot(tutor, '07-tutor-lost');
await shot(learner, '08-learner-lost');

// 6. swap picture
const before = await learner.locator('[data-testid="picture"]').getAttribute('aria-label');
await id(tutor, 'swap').click();
await learner.waitForTimeout(600);
const after = await learner.locator('[data-testid="picture"]').getAttribute('aria-label');
assert(before !== after, `swap changed the learner picture: ${before} -> ${after}`);

// 7. drawing syncs
const box = await id(learner, 'canvas').boundingBox();
await learner.mouse.move(box.x + 30, box.y + 30);
await learner.mouse.down();
for (let i = 1; i <= 10; i++) await learner.mouse.move(box.x + 30 + i * 15, box.y + 30 + i * 6);
await learner.mouse.up();
await tutor.waitForFunction(() => document.querySelectorAll('[data-testid="canvas"] polyline').length > 0, null, { timeout: 5000 });
assert(true, 'learner drawing appears on the tutor phone');
await id(learner, 'ask').click();
await id(tutor, 'asked').waitFor({ timeout: 5000 });
assert(true, 'learner "?" appears on the tutor phone');
await shot(tutor, '09-tutor-drawing');

// 8. cards saved on the learner phone only
await id(learner, 'exit').click();
await id(learner, 'cards').waitFor();
const badge = await id(learner, 'cards').innerText();
assert(Number(badge) === 2, `learner has ${badge} cards after the session`);
await id(learner, 'cards').click();
await learner.waitForTimeout(500);
await shot(learner, '10-learner-cards');
const cardWords = (await learner.locator('body').innerText()).split(/\s+/).filter(Boolean);
assert(!cardWords.includes('run'), `no card for the idiom picture the AI withdrew (cards: ${cardWords.join(' ')})`);
assert(cardWords.includes('milk') && !cardWords.includes('water'), 'swapped card shows milk with the milk picture');
const stored = await learner.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('@pictoconnect.lexicon') || '{}')));
assert(stored.includes('cup'), `learner lexicon on the learner phone: ${stored.join(', ')}`);
const tutorStored = await tutor.evaluate(() => localStorage.getItem('@pictoconnect.lexicon'));
assert(!tutorStored || tutorStored === '{}', 'tutor phone stored no learner lexicon');

// 9. help card
await learner.goBack().catch(() => {});
await learner.goto(APP);
await id(learner, 'say').click();
await id(learner, 'help-card').waitFor();
await shot(learner, '11-learner-help-card');

const relevant = errors.filter((e) => !/favicon|AudioContext|play\(\) failed|NotAllowedError|speechSynthesis/i.test(e));
console.log(relevant.length ? `\nPage errors:\n${relevant.join('\n')}` : '\nno page errors');
await browser.close();

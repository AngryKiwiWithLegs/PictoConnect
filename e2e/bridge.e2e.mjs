// One lesson on one phone: the web build, the real relay and a mock AI provider.
// See e2e/README.md for how to run it.
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Needs Playwright: npm i -D --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const APP = process.env.APP_URL ?? 'http://localhost:8081';
const OUT = process.argv[2] ?? 'e2e/screenshots';
await import('node:fs').then((fs) => fs.mkdirSync(OUT, { recursive: true }));
const assert = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); console.log('• ok', msg); };

const browser = await chromium.launch();
const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errors = [];
phone.setDefaultTimeout(6000);
phone.on('pageerror', (e) => errors.push(e.message));
phone.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
const id = (testId) => phone.locator(`[data-testid="${testId}"]`).first();
const shot = (name) => phone.screenshot({ path: `${OUT}/${name}.png` });
const picture = () => id('picture').getAttribute('aria-label');
const say = async (sentence) => { await id('sentence-input').fill(sentence); await id('send').click(); };
const stored = (key) => phone.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), `@pictoconnect.${key}`);

try {
  // 1. First run: consent, then the wordless demo, then home.
  await phone.goto(APP);
  await id('consent-allow').click();
  for (let i = 0; i < 20 && !(await id('start-session').isVisible()); i++) {
    await id('onboarding-stage').click({ timeout: 2000 }).catch(() => {});
    await phone.waitForTimeout(300);
  }
  await id('start-session').waitFor();
  await shot('01-home');

  // 2. A plain sentence gets its picture, and all of its words stay on screen.
  await id('start-session').click();
  await say('This is my cup.');
  await phone.getByLabel('picture: cup').waitFor();
  const sentence = (await id('sentence').innerText()).replace(/\s+/g, ' ').trim();
  assert(sentence === 'This is my cup.', `the whole sentence is shown: "${sentence}"`);
  await id('respond-yes').click();
  await id('hint-yes').waitFor();
  assert(true, '✓ tells the speaker to go on');
  await shot('02-cup');

  // 3. A phrase the built-in list knows never shows a misleading picture.
  await say("Sorry, I'm running late.");
  await phone.getByLabel('no picture').waitFor();
  assert(true, '"running late" shows no picture');

  // 4. A phrase it doesn't know: the AI takes the literal picture back.
  await say('The test was a dog.');
  await phone.getByLabel('picture: dog').waitFor();
  await phone.getByLabel('no picture').waitFor({ timeout: 8000 });
  assert(true, 'the AI removed a picture the rules got wrong');

  // 5. Didn't get it, then another picture for the same sentence.
  await say('Do you want water or milk?');
  await phone.getByLabel('picture: water').waitFor();
  await phone.waitForTimeout(900);
  await id('respond-lost').click();
  await id('hint-lost').waitFor();
  assert((await id('sentence').innerText()).includes('milk'), 'the sentence stays whole after "Didn\'t get it"');
  const before = await picture();
  for (let i = 0; i < 4 && (await picture()) === before; i++) { await id('swap').click(); await phone.waitForTimeout(300); }
  assert((await picture()) !== before, `swap changed the picture: ${before} -> ${await picture()}`);
  await shot('03-question');

  // 6. Point at the right one among three.
  await id('ask-confirm').click();
  await id('confirm-row').waitFor();
  assert((await phone.locator('[data-testid^="confirm-choice-"]').count()) === 3, 'three pictures to choose from');
  await shot('04-point');
  await phone.locator('[data-testid^="confirm-choice-"]').first().click();
  await id('respond-yes').waitFor({ timeout: 5000 });

  // 7. The drawing board, in the learner's colour, and the "?".
  await id('pen-swap').click();
  const box = await id('canvas').boundingBox();
  await phone.mouse.move(box.x + 30, box.y + 20);
  await phone.mouse.down();
  for (let i = 1; i <= 10; i++) await phone.mouse.move(box.x + 30 + i * 15, box.y + 20 + i * 6);
  await phone.mouse.up();
  const line = phone.locator('[data-testid="canvas"] polyline');
  assert((await line.count()) === 1 && (await line.getAttribute('stroke')) === '#E2621B', "the line keeps the learner's colour");
  await id('canvas-undo').click();
  assert((await phone.locator('[data-testid="canvas"] polyline').count()) === 0, 'undo removes it');
  await id('ask').click();
  await id('asked').waitFor();

  // 8. "I want to say" speaks up inside the lesson.
  await id('say-board').click();
  await id('help-card').waitFor();
  await shot('05-say');
  await id('say-I need water.').click();
  await phone.getByLabel('back', { exact: true }).click();
  await id('say-banner').waitFor();
  assert((await id('say-banner').innerText()).includes('I need water.'), 'what the learner said is on the lesson screen');

  // 9. The words are kept on this phone.
  await id('exit').click();
  await id('cards').click();
  await id('word-cup').waitFor();
  await shot('06-my-words');
  assert(Object.keys(await stored('lexicon')).includes('cup'), 'the word list is stored on the phone');
  assert(!(await stored('cards')).some((c) => c.sentence === 'The test was a dog.'), 'no practice card for the picture the AI removed');

  // 10. After "Not now", the app doesn't connect to the server at all.
  const offline = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const sockets = [];
  offline.on('websocket', (ws) => sockets.push(ws.url()));
  await offline.addInitScript(() => {
    localStorage.setItem('@pictoconnect.cloudConsent', 'false');
    localStorage.setItem('@pictoconnect.seenDemo', 'true');
  });
  await offline.goto(APP);
  await offline.getByTestId('start-session').click();
  await offline.getByTestId('sentence-input').fill('This is my cup.');
  await offline.getByTestId('send').click();
  await offline.getByLabel('picture: cup').waitFor();
  assert(!sockets.some((u) => u.endsWith('/ws')), 'without consent the lesson works and never connects');

  const relevant = errors.filter((e) => !/favicon|AudioContext|play\(\) failed|NotAllowedError|speechSynthesis/i.test(e));
  assert(relevant.length === 0, `no page errors${relevant.length ? `:\n${relevant.join('\n')}` : ''}`);
} catch (err) {
  await shot('failed').catch(() => {});
  throw err;
} finally {
  await browser.close();
}

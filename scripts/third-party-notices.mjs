// Prints the licenses of everything the Android app contains: node scripts/third-party-notices.mjs > THIRD-PARTY-NOTICES.txt
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const out = execFileSync('npm', ['ls', '-w', '@pictoconnect/mobile', '--omit=dev', '--all', '--parseable'], { encoding: 'utf8', maxBuffer: 1e8 });
const packages = new Map();
for (const dir of out.split('\n').filter((d) => d.includes('node_modules') && existsSync(join(d, 'package.json')))) {
  const { name, version, license } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (!name || name.startsWith('@pictoconnect/')) continue;
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
  const text = file ? readFileSync(join(dir, file), 'utf8').trim() : `License: ${typeof license === 'string' ? license : license?.type ?? 'see the package page'}`;
  packages.set(`${name} ${version}`, text);
}

const byText = new Map();
for (const [name, text] of [...packages].sort()) byText.set(text, [...(byText.get(text) ?? []), name]);

const rule = '-'.repeat(80);
console.log(`PictoConnect contains the work of others, under these licenses.\n
${rule}\nPictures: Microsoft Fluent Emoji\n
${readFileSync('content/packs/dev-core/ATTRIBUTION.md', 'utf8').split('```')[1].trim()}\n
${rule}\nWord list: New General Service List by Browne, Culligan & Phillips
https://www.newgeneralservicelist.com/, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/
Changes: words were matched to pictures.\n`);
for (const [text, names] of byText) console.log(`${rule}\n${names.join('\n')}\n\n${text}\n`);

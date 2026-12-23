import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fetchWiki } from '../src/wiki.js';

const issues = new URL('../data/issues/', import.meta.url);
const latest = (await readdir(issues)).filter((f) => f.endsWith('.json')).sort().at(-1);
const issue = JSON.parse(await readFile(new URL(latest, issues), 'utf8'));
const wiki = await fetchWiki(issue, { log: console.log });
if (!Object.keys(wiki.sections).length) {
  console.log('위키백과를 읽지 못했습니다. 이번 호는 비교 없이 냅니다.');
} else {
  const dir = new URL('../data/wiki/', import.meta.url);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL(latest, dir), JSON.stringify(wiki));
}

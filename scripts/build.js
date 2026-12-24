import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { frontPage } from '../src/stories.js';
import { brandPage, calendar, collectBrands } from '../src/brands.js';
import { archivePage, brandIndex, feed, issuePage, robots, sectionPage, sitemap } from '../src/pages.js';

const root = new URL('../', import.meta.url);
const real = new URL('data/issues/', root);
const names = existsSync(real) ? (await readdir(real)).filter((f) => f.endsWith('.json')).sort() : [];
const useSample = process.argv.includes('--sample');
if (!names.length && !useSample) {
  console.error('실제 자료가 없습니다. npm run fetch를 먼저 돌리거나, 화면만 볼 때는 npm run build -- --sample');
  process.exit(1);
}
const dir = useSample ? new URL('data/sample/', root) : real;
const files = useSample ? (await readdir(dir)).sort() : names;
const issues = [];
for (const f of files) issues.push(JSON.parse(await readFile(new URL(f, dir), 'utf8')));
for (const issue of issues) {
  const file = new URL(`data/wiki/${issue.week}.json`, root);
  if (useSample || !existsSync(file)) continue;
  const { from, to, sections } = JSON.parse(await readFile(file, 'utf8'));
  for (const s of issue.sections) if (sections[s.key]) s.wiki = { from, to, rows: sections[s.key] };
}
issues.reverse();

const site = (process.env.SITE_URL ?? '').replace(/\/$/, '');
const out = new URL('dist/', root);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const write = async (path, text) => {
  const url = new URL(path, out);
  await mkdir(new URL('./', url), { recursive: true });
  await writeFile(url, text);
};
const urls = [];
const brands = collectBrands(issues);
const links = new Map([...brands.values()].map((b) => [b.id, b.slug]));
for (const [i, issue] of issues.entries()) {
  const stories = frontPage(issue.sections);
  const number = issues.length - i;
  const ctx = { site, issue, number, links };
  await write(`${issue.week}/brands.json`, brandIndex(issue, links));
  if (i === 0) await write('index.html', issuePage({ ...ctx, stories, base: './', path: '' }));
  await write(`${issue.week}/index.html`, issuePage({ ...ctx, stories, base: '../', path: `${issue.week}/` }));
  urls.push([`${issue.week}/`, issue.week]);
  for (const s of issue.sections) {
    await write(`${issue.week}/${s.key}/index.html`, sectionPage({ ...ctx, section: s, base: '../../', path: `${issue.week}/${s.key}/` }));
    urls.push([`${issue.week}/${s.key}/`, issue.week]);
  }
}
for (const brand of brands.values()) {
  const path = `brand/${encodeURIComponent(brand.slug)}/`;
  await write(`${path}index.html`, brandPage({ site, issue: issues[0], number: issues.length, brand, base: '../../' }));
  if (site) await write(`${path}weekly.ics`, calendar({ url: `${site}/${path}`, title: `${brand.name} AI 추천 순위 보기`, week: issues[0].week }));
  urls.push([path, brand.week]);
}
await write('archive/index.html', archivePage({ site, issues, base: '../', path: 'archive/', issue: issues[0] }));
await cp(new URL('src/assets/', root), new URL('assets/', out), { recursive: true });
await cp(new URL('src/demo/', root), new URL('demo/', out), { recursive: true });
if (site) {
  await write('sitemap.xml', sitemap(site, [['', issues[0].week], ...urls]));
  await write('weekly.ics', calendar({ url: `${site}/`, title: 'AI 추천 신문 새 호 보기', week: issues[0].week }));
  await write('robots.txt', robots(site));
  await write('feed.xml', feed(site, issues, frontPage));
}
console.log(`${issues.length}개 호, ${urls.length + 2}쪽`);

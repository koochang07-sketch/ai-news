// 공유 이미지 만들기: 지면마다 1200x630 화면을 크롬으로 찍어 dist/cards에 둔다. build 다음에 돌린다.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { frontPage, storiesFor } from '../src/stories.js';
import { brandCard, collectBrands } from '../src/brands.js';
import { readIssues } from '../src/issues.js';
import { questionCard } from '../src/questions.js';
import { cardHtml, cardPath } from '../src/pages.js';

const run = promisify(execFile);
const chrome = process.env.CHROME ?? 'google-chrome';
const out = new URL('../dist/', import.meta.url);
const work = await mkdtemp(join(tmpdir(), 'cards-'));

const jobs = [];
const issues = await readIssues();
for (const issue of issues) {
  await mkdir(new URL(`cards/${issue.week}/`, out), { recursive: true });
  const [lead] = frontPage(issue.sections);
  jobs.push([cardPath(issue.week), cardHtml({
    issue, kind: lead?.kind ?? '이번 호', title: lead?.title ?? '이번 주 AI가 추천한 이름들',
    rows: issue.sections.find((s) => s.key === lead?.key)?.rankings,
  })]);
  for (const s of issue.sections) {
    const [top] = storiesFor(s).sort((a, b) => b.weight - a.weight);
    jobs.push([cardPath(issue.week, s.key), cardHtml({ issue, kind: s.name, title: top?.title ?? `${s.name}, 큰 변화 없음`, rows: s.rankings })]);
  }
}
await mkdir(new URL('cards/q/', out), { recursive: true });
const asked = new Set();
for (const issue of issues) {
  for (const q of issue.sections.flatMap((s) => s.asked ?? [])) {
    if (!asked.has(q.slug)) jobs.push([cardPath('q', q.slug), questionCard(issue, q)]);
    asked.add(q.slug);
  }
}
await mkdir(new URL('cards/brand/', out), { recursive: true });
for (const brand of collectBrands(issues).values()) jobs.push([cardPath('brand', brand.slug), brandCard(brand)]);

const shoot = async (worker) => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [path, html] = job;
    const page = join(work, `${worker}.html`);
    const png = fileURLToPath(new URL(path, out));
    await writeFile(page, html);
    await run(chrome, ['--headless=new', '--no-sandbox', '--hide-scrollbars', `--user-data-dir=${join(work, `p${worker}`)}`,
      '--window-size=1200,630', '--virtual-time-budget=8000', `--screenshot=${png}`, `file://${page}`], { timeout: 60000 });
    if ((await stat(png)).size < 10000) throw new Error(`공유 이미지가 비었습니다: ${path}`);
    done++;
  }
};
let done = 0;
await Promise.all([1, 2, 3].map(shoot));
await rm(work, { recursive: true, force: true });
console.log(`공유 이미지 ${done}장`);

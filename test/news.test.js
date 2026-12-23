import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient, fetchIssue, pickCategories, trim } from '../src/api.js';
import { agreement, frontPage, moves, storiesFor } from '../src/stories.js';
import { fetchWiki } from '../src/wiki.js';
import { issuePage, sectionPage } from '../src/pages.js';

const r = (id, rank, previous_rank) => ({ id, slug: id, name: id, rank, score: 100 - rank, previous_rank });
const section = (over = {}) => ({
  key: 'shoes', name: '러닝화', week: '2026-12-20', methodology: '7', previousMethodology: '7',
  rankings: [r('B', 1, 4), r('A', 2, 1), r('N', 3, null), r('C', 4, 9)],
  previous: [r('A', 1, null), r('G', 2, null), r('B', 4, null), r('C', 9, null)],
  matrix: {
    surfaces: ['가', '나', '다', '라'].map((name) => ({ model_id: name, name })),
    rows: [
      { name: 'B', cells: [9, 1, 1, 1].map((mentions) => ({ trials: 10, mentions })) },
      { name: 'A', cells: [1, 9, 2, 0].map((mentions) => ({ trials: 10, mentions })) },
      { name: 'C', cells: [0, 0, 9, 1].map((mentions) => ({ trials: 10, mentions })) },
    ],
  },
  domains: [{ domain: 'a.example', responses: 3, models: 2 }, { domain: 'b.example', responses: 8, models: 4 }],
  ...over,
});

test('1위 교체와 사라진 브랜드를 자료대로 쓴다', () => {
  const s = storiesFor(section());
  const lead = s.find((x) => x.kind === '1위 교체');
  assert.match(lead.body, /지난 호 4위에서 이번 호 1위/);
  assert.match(lead.body, /지난 호 1위 A: 이번 호 2위/);
  assert.match(s.find((x) => x.kind === '이름이 사라졌다').title, /^G/);
  assert.match(s.find((x) => x.kind === 'AI가 읽은 곳').title, /b\.example/);
});

test('측정 방법이 바뀐 주에는 순위 변화를 말하지 않는다', () => {
  const s = section({ previousMethodology: '6' });
  assert.equal(moves(s).comparable, false);
  const kinds = storiesFor(s).map((x) => x.kind);
  for (const k of ['1위 교체', '급상승', '이름이 사라졌다']) assert.ok(!kinds.includes(k));
});

test('측정 방식의 소수점만 바뀌면 비교하고, 버전을 모르면 비교하지 않는다', () => {
  assert.equal(moves(section({ methodology: '7.2', previousMethodology: '7.1' })).comparable, true);
  assert.equal(moves(section({ previousMethodology: null })).comparable, false);
  assert.equal(moves(section({ methodology: undefined, previousMethodology: null })).comparable, false);
});

test('분야마다 돌아가며 고른다', () => {
  const c = (key) => ({ key, level: 2, parent_key: key, questions: 8, brands: 20, leaders: [1] });
  const got = pickCategories(['p-baby-a', 'p-baby-b', 'p-baby-c', 'p-car-a', 'q-food-a'].map(c), 4).map((x) => x.key);
  assert.deepEqual(got, ['p-baby-a', 'p-car-a', 'q-food-a', 'p-baby-b']);
});

test('자료를 줄여도 기사는 같다', () => {
  const now = Array.from({ length: 100 }, (_, i) => r(`x${i + 1}`, i + 1, i === 59 ? 1 : i + 2));
  const s = section({ rankings: now, previous: [r('x60', 1, null), r('G', 5, null), r('far', 80, null)] });
  assert.deepEqual(storiesFor(trim(s)), storiesFor(s));
  assert.equal(trim(s).rankings.length, 31);
  assert.deepEqual(trim(s).previous.map((x) => x.id), ['x60', 'G']);
});

test('동률이면 여러 브랜드로 세고, 답변이 없는 AI는 뺀다', () => {
  const a = agreement(section());
  assert.equal(a.of, 4);
  assert.equal(a.agree, 2);
  const s = section();
  for (const row of s.matrix.rows) row.cells[3] = { trials: 0, mentions: 0 };
  assert.equal(agreement(s).of, 3);
});

test('1면은 업종을 돌아가며 싣는다', () => {
  const page = frontPage([section(), section({ key: 'b', name: '선크림' })], 2);
  assert.equal(new Set(page.map((x) => x.key)).size, 2);
});

test('같은 종류의 기사는 1면에 3개까지, 같은 기사는 한 번만', () => {
  const page = frontPage([1, 2, 3, 4, 5].map((n) => section({ key: `k${n}`, name: `업종${n}` })), 9);
  assert.equal(page.filter((x) => x.kind === '1위 교체').length, 3);
  assert.equal(new Set(page.map((x) => x.key + x.kind)).size, page.length);
});

test('브랜드 이름의 HTML은 글자로만 나온다', () => {
  const s = section({ rankings: [r('<img src=x>', 1, 3)] });
  const issue = { week: '2026-12-20', sections: [s] };
  const html = sectionPage({ site: '', issue, number: 1, section: s, base: '', path: '' }) + issuePage({ site: '', issue, number: 1, stories: frontPage([s]), base: '', path: '' });
  assert.ok(!html.includes('<img src=x>'));
  assert.match(html, /출처: <a href="https:\/\/www\.genrank\.com/);
});

test('상위 업종과 하위 업종을 함께 싣지 않는다', () => {
  const c = (key, level, parent_key) => ({ key, level, parent_key, questions: 5, brands: 20, leaders: [{}] });
  assert.deepEqual(pickCategories([c('home', 1, ''), c('vacuum', 2, 'home'), c('chair', 2, 'camp')], 9).map((x) => x.key), ['chair', 'vacuum']);
});

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });

test('한도에 걸리면 기다렸다 다시 읽고, 하루 한도가 끝나면 멈춘다', async () => {
  const waits = [];
  let n = 0;
  const c = createClient({ key: 'k', wait: async (ms) => waits.push(ms), fetchImpl: async () => (n++ ? reply(200, { fine: 1 }) : reply(429, { code: 'RATE_LIMITED', retry_after_seconds: 23 })) });
  assert.deepEqual(await c.get('/models'), { fine: 1 });
  assert.ok(waits.includes(23000));
  const q = createClient({ key: 'k', wait: async () => {}, fetchImpl: async () => reply(429, { code: 'QUOTA_EXCEEDED' }) });
  await assert.rejects(q.get('/models'), { code: 'QUOTA_EXCEEDED' });
  assert.equal(q.calls(), 1);
});

test('한 업종을 못 읽어도 나머지로 신문을 만든다', async () => {
  const categories = ['a', 'b'].map((key) => ({ key, name_ko: key, level: 2, parent_key: '', questions: 3, brands: 20, leaders: [{}] }));
  const client = {
    get: async (p, q) => {
      if (p === '/categories') return { categories };
      if (p.startsWith('/categories/a')) throw Object.assign(new Error('x'), { code: 'NOT_FOUND' });
      if (p.endsWith('/rankings')) return { week_start: q.week ?? '2026-12-20', previous_week: '2026-12-13', methodology_version: '7', total: 1, rankings: [r('B', 1, 1)] };
      if (p.endsWith('/matrix')) return { window: {}, surfaces: [], rows: [] };
      return { domains: [] };
    },
  };
  const issue = await fetchIssue(client);
  assert.deepEqual(issue.sections.map((s) => s.key), ['b']);
  assert.deepEqual(issue.skipped, ['a']);
});

const wikiFetch = (pages, views) => async (url) => {
  const u = String(url);
  if (u.includes('w/api.php')) return { ok: true, status: 200, json: async () => ({ query: pages }) };
  const title = decodeURIComponent(u.split('/user/')[1].split('/')[0]);
  return views[title] ? { ok: true, status: 200, json: async () => ({ items: [{ views: views[title] }, { views: 1 }] }) } : { ok: false, status: 404 };
};

test('위키백과는 분류가 맞는 문서만 세고 동음이의 문서는 뺀다', async () => {
  const names = ['파묘', '하녀', '밀양', '없는 영화'];
  const issue = { week: '2026-12-20', sections: [{ key: 'content-film-korean', name: '한국 영화', rankings: names.map((name, i) => ({ name, rank: i + 1 })) }] };
  const pages = { pages: [
    { title: '파묘', categories: [{ title: '분류:2024년 영화' }] },
    { title: '하녀', pageprops: { disambiguation: '' }, categories: [{ title: '분류:영화' }] },
    { title: '밀양', categories: [{ title: '분류:경상남도의 도시' }] },
    { title: '없는 영화', missing: true },
  ] };
  const wiki = await fetchWiki(issue, { fetchImpl: wikiFetch(pages, { 파묘: 10, 하녀: 5, 밀양: 9 }), wait: async () => {} });
  assert.deepEqual(wiki.sections['content-film-korean'], [{ name: '파묘', title: '파묘', rank: 1, views: 11 }]);
  assert.equal(wiki.from, '2026-12-13');
  assert.equal(wiki.to, '2026-12-19');
});

test('위키백과를 못 읽으면 비교를 싣지 않는다', async () => {
  const issue = { week: '2026-12-20', sections: [{ key: 'content-film-korean', name: '한국 영화', rankings: [{ name: '파묘', rank: 1 }] }] };
  const wiki = await fetchWiki(issue, { fetchImpl: async () => ({ ok: false, status: 503 }), wait: async () => {} });
  assert.deepEqual(wiki.sections, {});
});

test('위키백과 1위가 AI 1위와 다르고 문서가 6개 이상일 때만 기사로 쓴다', () => {
  const section = {
    key: 'x', name: '한국 영화', methodology: '7.2', previousMethodology: '7.2', previous: [], domains: [], matrix: { surfaces: [], rows: [] },
    rankings: [1, 2, 3, 4, 5, 6].map((rank) => ({ id: `${rank}`, name: `영화${rank}`, rank, previous_rank: rank })),
  };
  const rows = [3, 1, 2, 4, 5, 6].map((rank, i) => ({ name: `영화${rank}`, title: `영화${rank}`, rank, views: 200 - i }));
  const kinds = (wiki) => storiesFor({ ...section, wiki }).map((s) => s.kind);
  assert.ok(kinds({ rows }).includes('AI와 사람'));
  assert.ok(!kinds({ rows: rows.slice(0, 5) }).includes('AI와 사람'));
  assert.ok(!kinds(undefined).includes('AI와 사람'));
});

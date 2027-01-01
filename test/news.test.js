import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient, fetchIssue, pickCategories, trim } from '../src/api.js';
import { agreement, findings, frontPage, moves, storiesFor } from '../src/stories.js';
import { fetchWiki } from '../src/wiki.js';
import { brandPage, calendar, collectBrands, history } from '../src/brands.js';
import { fetchQuestions, pickQuestions, questionPage, trimResult, verdict } from '../src/questions.js';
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
  assert.match(lead.body, /지난주 4위에서 이번 주 1위/);
  assert.match(lead.body, /지난주 1위 A: 이번 주 2위/);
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

const ranked = (n) => Array.from({ length: n }, (_, i) => ({ ...r(`b${i + 1}`, i + 1, i + 1), slug: `이름${i + 1}` }));
const plainIssue = (week, over = {}) => ({ week, sections: [section({ week, previousWeek: '2026-12-13', rankings: ranked(30), previous: [], matrix: { surfaces: [], rows: [] }, domains: [], ...over })] });

test('브랜드 지면은 10위 안과 기사에 나온 이름만 만든다', () => {
  assert.deepEqual([...collectBrands([plainIssue('2026-12-20')]).keys()], ranked(10).map((x) => x.id));
  const rankings = ranked(30);
  rankings[17].previous_rank = 40;
  const gone = { ...r('gone', 5, null), slug: '사라진 이름' };
  const brands = collectBrands([plainIssue('2026-12-20', { rankings, previous: [gone] })]);
  assert.ok(brands.size <= 12);
  assert.ok(brands.has('gone'));
  assert.equal(brands.get('gone').slug, '사라진-이름');
});

test('브랜드 주소는 새 호가 나와도 그대로이고 순위가 주마다 쌓인다', () => {
  const old = plainIssue('2026-12-20');
  const next = plainIssue('2026-12-27', { previousWeek: '2026-12-20', rankings: [{ ...r('other', 1, null), slug: '이름1' }, ...ranked(30).slice(1)], previous: [{ ...r('b1', 1, null), slug: '이름1' }] });
  const brands = collectBrands([next, old]);
  assert.equal(brands.get('b1').slug, '이름1');
  assert.notEqual(brands.get('other').slug, '이름1');
  assert.deepEqual(history(brands.get('b2')).map((x) => [x.week, x.rank]), [['2026-12-27', 2], ['2026-12-20', 2], ['2026-12-13', 2]]);
  assert.equal(history(brands.get('b1'))[0].rank, null);
});

test('브랜드 지면에 원본 링크와 측정 주가 있고 이름의 HTML은 글자로 나온다', () => {
  const issue = { week: '2026-12-20', sections: [section({ rankings: [{ ...r('x', 1, 2), name: '<b>x' }, r('A', 2, 1)] })] };
  const brand = collectBrands([issue]).get('x');
  const html = brandPage({ site: 'https://a.example/ai-news', issue, number: 1, brand, base: '../../' });
  assert.ok(!html.includes('<b>x'));
  assert.match(html, /www\.genrank\.com\/ko-kr\/c\/shoes/);
  assert.match(html, /12월 20일 주 측정/);
  assert.match(html, /canonical" href="https:\/\/a\.example\/ai-news\/brand\/x\//);
  assert.match(html, /www\.genrank\.com\/ko-kr\/e\/x"/);
});

test('달력 알림은 다음 화요일 아침부터 매주이고 줄이 75바이트를 넘지 않는다', () => {
  const ics = calendar({ url: `https://a.example/${encodeURIComponent('가나다라마바사아자차카타파하')}/`, title: '긴 이름, 확인', week: '2026-12-20' });
  assert.match(ics, /DTSTART:20261229T000000Z/);
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
});

const answer = (slug, week, picks) => ({
  question: { slug, text: `${slug} 추천해 줘` }, week_start: week,
  models: picks.map((_, i) => ({ model_id: `m${i}`, name: `AI ${i}` })),
  responses: picks.map((names, i) => ({
    model_id: `m${i}`, status: names ? 'ok' : 'error', response_text: '답변 원문',
    entities: (names ?? []).map((name, n) => ({ id: name, name, rank: n + 1 })),
    citations: [{ url: 'https://a.example/1', domain: 'a.example', title: '<i>글' }, { url: 'javascript:alert(1)', domain: 'x', title: 'x' }],
  })),
});

test('질문은 점수순으로 고르고 끝난 질문과 지역 질문은 뺀다', () => {
  const q = (slug, score, over = {}) => ({ slug, status: 'active', region_id: null, weeks_measured: 2, rank: { score }, ...over });
  const list = [q('a', 1), q('b', 9), q('c', 99, { status: 'retired' }), q('d', 98, { region_id: 'seoul' }), q('e', 97, { weeks_measured: 0 }), q('f', 5, { rank: null })];
  assert.deepEqual(pickQuestions(list, 2).map((x) => x.slug), ['b', 'a']);
});

test('질문 답변은 이름과 인용 주소만 남기고 원문은 버린다', () => {
  const q = trimResult(answer('q', '2026-12-20', [['A', 'B'], ['B', 'A'], ['B'], null]));
  assert.ok(!JSON.stringify(q).includes('답변 원문'));
  assert.equal(q.answers.length, 3);
  assert.deepEqual(q.cited.map((c) => [c.url, c.ais.length]), [['https://a.example/1', 3]]);
  assert.deepEqual(q.names.map((x) => [x.name, x.ais]), [['B', 3], ['A', 2]]);
  assert.equal(verdict(q), 'AI 3곳이 모두 꺼낸 이름은 B입니다.');
  assert.match(verdict(trimResult(answer('q', '2026-12-20', [['A'], ['B'], ['C']]))), /하나도 겹치지/);
});

test('인용한 글은 AI마다 돌아가며 싣고, 다섯 밖에서 꺼낸 이름도 센다', () => {
  const raw = answer('q', '2026-12-20', [['A', 'B', 'C', 'D', 'E', 'F'], ['F'], ['G']]);
  raw.responses.forEach((r, i) => { r.citations = [0, 1, 2].map((n) => ({ url: `https://s${i}.example/${n}`, domain: `s${i}.example`, title: '글' })); });
  const q = trimResult(raw);
  assert.deepEqual(q.cited.slice(0, 3).map((c) => c.domain), ['s0.example', 's1.example', 's2.example']);
  assert.deepEqual([q.names[0].name, q.names[0].ais], ['F', 2]);
  assert.equal(q.answers[0].brands.length, 5);
});

test('다른 주의 답변과 답한 AI가 셋이 안 되는 질문은 싣지 않는다', async () => {
  const results = [answer('a', '2026-12-20', [['A'], ['A'], ['B']]), answer('b', '2026-12-13', [['A'], ['A'], ['B']]), answer('c', '2026-12-20', [['A'], ['A']])];
  const client = { get: async (path) => (path.endsWith('/questions') ? { questions: ['a', 'b', 'c'].map((slug) => ({ slug, status: 'active', weeks_measured: 1 })) } : { results }) };
  const { sections } = await fetchQuestions(client, { week: '2026-12-20', sections: [{ key: 'x' }, { key: 'y' }] });
  assert.deepEqual(Object.entries(sections).map(([k, v]) => [k, v.map((x) => x.slug)]), [['x', ['a']]]);
});

test('질문 지면에 원본 링크와 측정 주가 있고 글 제목의 HTML은 글자로 나온다', () => {
  const question = trimResult(answer('q', '2026-12-20', [['A'], ['A'], ['B']]));
  const s = section({ asked: [question] });
  const issue = { week: '2026-12-20', sections: [s] };
  const html = questionPage({ site: 'https://a.example/ai-news', issue, number: 1, section: s, question, base: '../../' });
  assert.ok(!html.includes('<i>글'));
  assert.match(html, /www\.genrank\.com\/ko-kr\/c\/shoes/);
  assert.match(html, /12월 20일 주 측정/);
  assert.match(html, /canonical" href="https:\/\/a\.example\/ai-news\/q\/q\//);
  assert.match(html, /www\.genrank\.com\/ko-kr\/q\/q"/);
  assert.match(sectionPage({ issue, number: 1, section: s, base: '../../', path: 'x/' }), /href="\.\.\/\.\.\/q\/q\/"/);
});

test('첫 호부터 실은 업종을 먼저 싣고 모자라면 채운다', () => {
  const c = (key, questions) => ({ key, level: 2, parent_key: '', questions, brands: 20, leaders: [{}] });
  const list = [c('a', 9), c('b', 8), c('old', 1)];
  assert.deepEqual(pickCategories(list, 2, ['old', '없어진-업종']).map((x) => x.key), ['old', 'a']);
  assert.deepEqual(pickCategories(list, 9, ['old']).map((x) => x.key).sort(), ['a', 'b', 'old']);
});

test('합쳐야 보이는 사실은 센 값만 쓰고 모자라면 싣지 않는다', () => {
  assert.deepEqual(findings({ sections: [section()] }), []);
  const many = (first) => ({ sections: [1, 2, 3, 4, 5].map((i) => section({ key: `s${i}`, ...(first && i < 3 && { rankings: [r('A', 1, 2), r('B', 2, 1)] }) })) });
  const list = findings(many(true), many());
  assert.deepEqual(list.map((f) => [f.n, f.of]), [[5, 5], [2, 5]]);
  assert.deepEqual(list[1].links.map((l) => l.key), ['s1', 's2']);
});

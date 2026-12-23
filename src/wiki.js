// 한국어 위키백과 조회수. AI가 꺼낸 이름과 사람들이 찾아 읽은 이름을 견준다.
// 이름이 같은 다른 문서를 세지 않도록, 문서의 분류가 업종과 맞을 때만 쓴다.
const FIELDS = {
  'content-film-korean': /영화/,
  'content-music-kpop': /음악 그룹|가수|걸 그룹|보이 밴드|보이 그룹|아이돌/,
  'content-tv-kdramas': /드라마|텔레비전/,
  'content-gaming-mobile': /게임/,
  'content-books-business': /책|도서/,
  'places-travel-countries': /나라|국가|회원국/,
  'products-food-beer': /맥주/,
  'products-vehicles-cars': /자동차|승용차/,
  'software-ai-assistants': /챗봇|인공지능|언어 모델/,
  'software-ecommerce-shopping': /전자상거래|쇼핑|기업|웹사이트/,
  'software-entertainment-videostreaming': /스트리밍|주문형|동영상|OTT/,
  'software-lifestyle-navigation': /지도|내비게이션|소프트웨어|웹사이트/,
  'software-productivity-groupware': /소프트웨어|협업|기업/,
  'software-creative-graphics': /소프트웨어|어도비/,
  'services-travel-booking': /여행|기업|웹사이트/,
};
const API = 'https://ko.wikipedia.org/w/api.php';
const VIEWS = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/ko.wikipedia/all-access/user';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shift = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

// 잠시 쉬라는 답(429)이 오면 서버가 알려 준 만큼 기다렸다 다시 읽는다.
async function read(url, fetchImpl, wait) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': 'ai-chucheon-sinmun/1.0 (weekly static site build)' },
      signal: AbortSignal.timeout(30000),
    });
    if (res.status === 404) return null; // 조회 기록이 없는 문서
    if (res.ok) return res.json();
    const after = Number(res.headers?.get('retry-after')) || 0;
    if ((res.status !== 429 && res.status < 500) || attempt === 4 || after > 120) {
      throw new Error(`${new URL(url).host} ${res.status}, 다시 읽기까지 ${after || '모름'}초`);
    }
    await wait(Math.max(after, 10 * attempt) * 1000);
  }
}

// 이름 → 문서 제목. 동음이의 문서와 분류가 맞지 않는 문서는 뺀다.
async function articles(names, pattern, fetchImpl, wait) {
  const pages = new Map();
  const alias = new Map();
  let more = {};
  do {
    const url = new URL(API);
    url.search = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', redirects: '1',
      prop: 'categories|pageprops', ppprop: 'disambiguation', cllimit: 'max', clshow: '!hidden',
      titles: names.join('|'), ...more,
    });
    const body = await read(url, fetchImpl, wait);
    for (const r of [...(body.query?.normalized ?? []), ...(body.query?.redirects ?? [])]) alias.set(r.from, r.to);
    for (const p of body.query?.pages ?? []) {
      const old = pages.get(p.title) ?? { categories: [] };
      pages.set(p.title, {
        missing: p.missing || p.invalid,
        disambiguation: old.disambiguation || p.pageprops?.disambiguation !== undefined,
        categories: [...old.categories, ...(p.categories ?? []).map((c) => c.title)],
      });
    }
    more = body.continue ?? null;
    if (more) await wait(200);
  } while (more);
  const found = new Map();
  for (const name of names) {
    let title = name;
    for (let i = 0; i < 3 && alias.has(title); i++) title = alias.get(title);
    const p = pages.get(title);
    if (p && !p.missing && !p.disambiguation && p.categories.some((c) => pattern.test(c))) found.set(name, title);
  }
  return found;
}

export async function fetchWiki(issue, { fetchImpl = fetch, wait = sleep, log = () => {} } = {}) {
  const from = shift(issue.week, -7);
  const to = shift(issue.week, -1);
  const sections = {};
  for (const s of issue.sections) {
    const pattern = FIELDS[s.key];
    if (!pattern) continue;
    try {
      const top = s.rankings.filter((r) => r.rank <= 30);
      const found = await articles(top.map((r) => r.name), pattern, fetchImpl, wait);
      const rows = [];
      const seen = new Set();
      for (const r of top) {
        const title = found.get(r.name);
        if (!title || seen.has(title)) continue;
        seen.add(title);
        const range = `${from.replaceAll('-', '')}/${to.replaceAll('-', '')}`;
        const body = await read(`${VIEWS}/${encodeURIComponent(title.replaceAll(' ', '_'))}/daily/${range}`, fetchImpl, wait);
        const views = (body?.items ?? []).reduce((sum, i) => sum + i.views, 0);
        if (views) rows.push({ name: r.name, title, rank: r.rank, views });
        await wait(100);
      }
      rows.sort((a, b) => b.views - a.views);
      sections[s.key] = rows;
      log(`위키백과 ${s.name}: 문서 ${rows.length}개`);
    } catch (e) {
      log(`위키백과 건너뜀 ${s.key}: ${e.message}`);
    }
  }
  return { week: issue.week, from, to, sections };
}

// 비교할 만큼 문서가 모인 업종만 쓴다.
export const enough = (rows) => (rows?.length ?? 0) >= 6;

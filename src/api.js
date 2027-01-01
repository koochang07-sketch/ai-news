// GenRank.com API v2 읽기. 키는 환경 변수에서만 읽고, 어디에도 저장하지 않는다.
const BASE = 'https://www.genrank.com/api/v2';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createClient({ key, perMinute = 10, fetchImpl = fetch, wait = sleep }) {
  if (!key) throw new Error('GENRANK_API_KEY가 없습니다.');
  const gap = Math.ceil(60000 / perMinute) + 100;
  let last = 0;
  let calls = 0;

  async function get(path, params = {}) {
    const url = new URL(BASE + path);
    url.searchParams.set('language', 'ko');
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

    for (let attempt = 1; ; attempt++) {
      const since = Date.now() - last;
      if (last && since < gap) await wait(gap - since);
      last = Date.now();
      calls++;
      const res = await fetchImpl(url, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) return res.json();
      const body = await res.json().catch(() => ({}));
      // 하루·한 달 한도가 끝난 것은 기다려도 풀리지 않으므로 바로 멈춘다.
      const retry = body.code !== 'QUOTA_EXCEEDED' && (res.status === 429 || res.status >= 500);
      if (!retry || attempt === 4) {
        const err = new Error(`${path}: ${res.status} ${body.code ?? ''} ${body.error ?? ''}`.trim());
        err.code = body.code;
        throw err;
      }
      const seconds = Number(body.retry_after_seconds) || 2 ** attempt;
      await wait(Math.min(seconds, 90) * 1000);
    }
  }
  return { get, calls: () => calls };
}

// 질문이 많고 브랜드가 충분한 업종부터. 상위 업종과 그 하위 업종은 답이 겹치므로 하나만 싣는다.
// keep는 첫 호부터 실어 온 업종이다. 먼저 싣는다. 업종이 주마다 바뀌면 '내 업종'과 브랜드 기록이 끊긴다.
export function pickCategories(categories, max, keep = []) {
  const kept = keep.map((key) => categories.find((c) => c.key === key && c.leaders?.length)).filter(Boolean).slice(0, max);
  const picked = [];
  const taken = new Set(kept.flatMap((c) => [c.key, c.parent_key]));
  const sorted = categories
    .filter((c) => c.brands >= 10 && c.leaders?.length)
    .sort((a, b) => b.level - a.level || b.questions - a.questions || a.key.localeCompare(b.key));
  for (const c of sorted) {
    if (taken.has(c.key)) {
      if (c.parent_key) taken.add(c.parent_key);
      continue;
    }
    picked.push(c);
    taken.add(c.parent_key);
  }
  // 앞쪽 이름의 분야만 실리지 않도록 분야마다 하나씩 돌아가며 고른다.
  const fields = new Map();
  for (const c of picked) {
    const field = c.key.split('-').slice(0, 2).join('-');
    fields.set(field, [...(fields.get(field) ?? []), c]);
  }
  const mixed = [...kept];
  const size = Math.min(max, kept.length + picked.length);
  for (let i = 0; mixed.length < size; i++) {
    for (const list of fields.values()) if (list[i] && mixed.length < max) mixed.push(list[i]);
  }
  return mixed;
}

// 신문에 쓰는 만큼만 남긴다. GenRank의 순위표 전체를 이 저장소에서 다시 나눠 주지 않기 위해서다.
export function trim(section) {
  const nowIds = new Set(section.rankings.map((r) => r.id));
  const oldFirst = section.previous.find((r) => r.rank === 1)?.id;
  return {
    ...section,
    rankings: section.rankings.filter((r) => r.rank <= 30 || r.id === oldFirst),
    previous: section.previous.filter((r) => r.id === oldFirst || (r.rank <= 20 && !nowIds.has(r.id))),
  };
}

export async function fetchIssue(client, { max = 24, keep = [], log = () => {} } = {}) {
  const { categories } = await client.get('/categories');
  const sections = [];
  const skipped = [];
  for (const c of pickCategories(categories, max, keep)) {
    const path = `/categories/${encodeURIComponent(c.key)}`;
    try {
      const now = await client.get(`${path}/rankings`, { limit: 100 });
      const before = now.previous_week
        ? await client.get(`${path}/rankings`, { limit: 100, week: now.previous_week }).catch((e) => {
            if (e.code === 'WEEK_NOT_MEASURED' || e.code === 'NOT_FOUND') return null;
            throw e;
          })
        : null;
      const matrix = await client.get(`${path}/matrix`, { limit: 15 });
      const citations = await client.get(`${path}/citations`, { limit: 8, urls: 0 });
      sections.push(trim({
        key: c.key,
        name: c.name_ko,
        questions: c.questions,
        week: now.week_start,
        previousWeek: before ? now.previous_week : null,
        methodology: now.methodology_version,
        previousMethodology: before?.methodology_version ?? null,
        total: now.total,
        rankings: now.rankings,
        previous: before?.rankings ?? [],
        matrix: { window: matrix.window, surfaces: matrix.surfaces, rows: matrix.rows },
        domains: citations.domains ?? [],
      }));
      log(`${c.name_ko}: ${now.rankings.length}곳`);
    } catch (e) {
      if (e.code === 'QUOTA_EXCEEDED' || e.code === 'UNAUTHORIZED') throw e;
      skipped.push(c.key);
      log(`건너뜀 ${c.key}: ${e.message}`);
    }
  }
  const week = sections.map((s) => s.week).sort().at(-1);
  if (!week) throw new Error('읽어 온 업종이 없습니다.');
  // 한 호에는 같은 주의 순위만 싣는다.
  const same = sections.filter((s) => s.week === week);
  return { sample: false, week, sections: same, skipped };
}

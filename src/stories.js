import { enough } from './wiki.js';

// 순위 자료에서 기사를 뽑는다. 문장은 모두 정해진 틀이고, 숫자는 자료에 있는 값만 쓴다.
const short = (iso) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일`;
const rate = (c) => (c.trials ? c.mentions / c.trials : 0);

// 측정 방식의 앞자리(7.x)가 같으면 비교할 수 있다고 GenRank API 문서가 정하고 있다.
const major = (v) => (v == null ? null : String(v).split('.')[0]);

export function moves(section) {
  const comparable = major(section.methodology) !== null && major(section.previousMethodology) === major(section.methodology);
  const nowIds = new Set(section.rankings.map((r) => r.id));
  const up = [];
  const down = [];
  const fresh = [];
  if (comparable) {
    for (const r of section.rankings) {
      if (r.previous_rank == null) fresh.push(r);
      else if (r.previous_rank > r.rank) up.push({ ...r, by: r.previous_rank - r.rank });
      else if (r.previous_rank < r.rank) down.push({ ...r, by: r.rank - r.previous_rank });
    }
  }
  const byMove = (a, b) => b.by - a.by || a.rank - b.rank;
  const gone = comparable ? section.previous.filter((r) => !nowIds.has(r.id)) : [];
  return { comparable, up: up.sort(byMove), down: down.sort(byMove), fresh, gone };
}

// AI마다 가장 많이 언급한 브랜드. 언급 비율이 같으면 여러 곳이 될 수 있다.
export function favorites(section) {
  return section.matrix.surfaces.map((s, i) => {
    const cells = section.matrix.rows.map((row) => ({ row, rate: rate(row.cells[i] ?? {}), cell: row.cells[i] }));
    const top = Math.max(0, ...cells.map((c) => c.rate));
    return {
      ai: s.name,
      brands: top ? cells.filter((c) => c.rate === top).map((c) => c.row.name) : [],
      cell: top ? cells.find((c) => c.rate === top).cell : null,
    };
  });
}

export function agreement(section) {
  const favs = favorites(section).filter((f) => f.brands.length);
  const count = new Map();
  for (const f of favs) for (const b of f.brands) count.set(b, (count.get(b) ?? 0) + 1);
  const [brand, agree] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return { brand, agree, of: favs.length, favs };
}

export function storiesFor(section) {
  const out = [];
  const add = (kind, weight, title, body, ids = []) => out.push({ kind, weight, title, body, ids: ids.filter(Boolean), key: section.key, section: section.name });
  const m = moves(section);
  const first = section.rankings[0];
  const idOf = (name) => [...section.rankings, ...section.matrix.rows].find((r) => r.name === name)?.id;

  if (m.comparable && first?.previous_rank > 1) {
    const old = section.previous.find((r) => r.rank === 1);
    const oldNow = old && section.rankings.find((r) => r.id === old.id);
    add('1위 교체', 100 + first.previous_rank,
      `${section.name} 1위 교체, ${first.name}`,
      `${first.name}, 지난주 ${first.previous_rank}위에서 이번 주 1위. ` +
      (old ? `지난주 1위 ${old.name}: ${oldNow ? `이번 주 ${oldNow.rank}위` : '이번 주 100위 밖'}.` : ''), [first.id, old?.id]);
  }
  const climber = m.up.find((r) => r.rank <= 20 && r.rank > 1 && r.by >= 3);
  if (climber) add('급상승', 50 + Math.min(climber.by, 30),
    `${climber.name}, ${section.name} ${climber.by}계단 상승`,
    `지난주 ${climber.previous_rank}위, 이번 주 ${climber.rank}위. 이 업종 20위 안에서 가장 크게 올랐습니다.`, [climber.id]);

  const gone = m.gone.find((r) => r.rank <= 20);
  if (gone) add('이름이 사라졌다', 70 - gone.rank,
    `${gone.name}, ${section.name} 100위 밖으로`,
    `지난주에는 ${gone.rank}위였습니다. 이번 주 상위 100위에는 이름이 없습니다.`, [gone.id]);

  const a = agreement(section);
  if (a.of >= 4 && a.agree === a.of) add('만장일치', 40,
    `AI ${a.of}곳이 모두 같은 이름, ${a.brand}`,
    `${section.name} 질문에서 AI ${a.of}곳이 가장 많이 언급한 브랜드가 같았습니다.`, [idOf(a.brand)]);
  else if (a.of >= 4 && a.agree <= a.of / 3) add('의견이 갈렸다', 60,
    `${section.name}, AI마다 답이 다르다`,
    a.favs.slice(0, 4).map((f) => `${f.ai}: ${f.brands[0]}${f.brands.length > 1 ? ` 외 ${f.brands.length - 1}곳` : ''}`).join(' / '), a.favs.slice(0, 4).map((f) => idOf(f.brands[0])));

  const read = section.wiki?.rows;
  const own = read?.find((r) => r.rank === first?.rank);
  if (enough(read) && own && read[0].rank !== 1 && read[0].views >= 100) add('AI와 사람', 90 + Math.min(read[0].rank, 20),
    `${section.name}, AI는 ${first.name}, 사람들은 ${read[0].name}`,
    `AI 추천 1위는 ${first.name}. 한국어 위키백과 문서가 확인된 ${read.length}개 가운데 ${section.wiki.from ? `${short(section.wiki.from)}~${short(section.wiki.to)}에` : '그 앞 7일 동안'} 가장 많이 읽힌 것은 AI 순위 ${read[0].rank}위 ${read[0].name}입니다(조회 ${read[0].views.toLocaleString('ko')}회, ${first.name} ${own.views.toLocaleString('ko')}회).`, [first.id, idOf(read[0].name)]);

  const d = [...section.domains].sort((x, y) => y.responses - x.responses)[0];
  if (d) add('AI가 읽은 곳', 20,
    `${section.name} 답변이 가장 많이 인용한 곳, ${d.domain}`,
    `답변 ${d.responses}건에서 인용됐습니다. 이 사이트를 인용한 AI는 ${d.by_model?.length ?? d.models}곳입니다.`);
  return out;
}

// 업종을 모두 합쳐야 보이는 사실. 센 값만 쓰고, 셀 것이 모자라면 싣지 않는다.
export function findings(issue, before) {
  const out = [];
  const link = (s) => ({ key: s.key, name: s.name });
  const agreed = issue.sections.map((s) => ({ s, a: agreement(s) })).filter(({ a }) => a.of >= 4);
  if (agreed.length >= 5) {
    const all = agreed.filter(({ a }) => a.agree === a.of);
    const split = agreed.filter(({ a }) => a.agree < a.of).sort((x, y) => x.a.agree / x.a.of - y.a.agree / y.a.of);
    out.push({ n: split.length, of: agreed.length, title: 'AI마다 가장 많이 꺼낸 이름이 갈렸습니다',
      body: `모든 AI가 같은 이름을 꺼낸 업종은 ${all.length}개뿐입니다. AI 한 곳에만 물으면 다른 AI의 1순위를 놓칩니다.`, see: '가장 많이 갈린 곳', links: split.slice(0, 3).map(({ s }) => link(s)) });
  }
  const read = issue.sections.filter((s) => enough(s.wiki?.rows) && s.wiki.rows.some((r) => r.rank === 1)); // AI 1위의 문서가 있어야 견줄 수 있다
  if (read.length >= 5) {
    const apart = read.filter((s) => s.wiki.rows[0].rank !== 1);
    out.push({ n: apart.length, of: read.length, title: '사람들이 가장 많이 읽은 이름은 AI 1위가 아니었습니다',
      body: 'AI 1위의 한국어 위키백과 문서가 있는 업종만 견줬습니다. AI가 먼저 꺼내는 이름과 사람들이 찾아 읽는 이름은 다릅니다.', see: '순서가 가장 먼 곳', links: [...apart].sort((x, y) => y.wiki.rows[0].rank - x.wiki.rows[0].rank).slice(0, 3).map(link) });
  }
  const now = new Map(issue.sections.map((s) => [s.key, s]));
  const fresh = (before?.sections ?? []).filter((s) => moves(s).comparable && s.rankings[0]?.previous_rank > 1 && now.has(s.key));
  if (fresh.length >= 3) {
    const lost = fresh.filter((s) => now.get(s.key).rankings[0]?.id !== s.rankings[0].id);
    out.push({ n: lost.length, of: fresh.length, title: '지난주에 새로 오른 1위가 한 주 만에 내려왔습니다',
      body: `${fresh.length - lost.length}곳은 1위를 지켰습니다. 새로 1위가 되어도 한 주 더 보고 알리는 편이 안전합니다.`, see: lost.length ? '내려온 곳' : '지킨 곳', links: (lost.length ? lost : fresh).slice(0, 3).map(link) });
  }
  return out;
}

// 같은 업종이나 같은 종류의 기사가 1면을 채우지 않도록, 업종은 돌아가며 싣고 한 종류는 3개까지만 싣는다.
export function frontPage(sections, max = 9, perKind = 3) {
  const left = sections.map((s) => storiesFor(s).sort((a, b) => b.weight - a.weight));
  const page = [];
  const kinds = {};
  while (page.length < max) {
    const round = [];
    for (const group of left) {
      const i = group.findIndex((s) => (kinds[s.kind] ?? 0) < perKind);
      if (i >= 0) round.push({ group, story: group[i] });
    }
    if (!round.length) break;
    round.sort((a, b) => b.story.weight - a.story.weight);
    for (const { group, story } of round) {
      if (page.length === max) break;
      if ((kinds[story.kind] ?? 0) >= perKind) continue;
      kinds[story.kind] = (kinds[story.kind] ?? 0) + 1;
      group.splice(group.indexOf(story), 1);
      page.push(story);
    }
  }
  return page;
}

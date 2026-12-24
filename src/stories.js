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

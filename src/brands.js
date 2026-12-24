// 브랜드 지면. 업종마다 10위 안과 기사에 나온 이름만 만든다. 순위 전체를 다시 나눠 주지 않기 위해서다.
import { brandSource, cardHtml, cardPath, change, checkSites, day, esc, layout, masthead, md, siteSearch, source } from './pages.js';
import { frontPage, moves, storiesFor } from './stories.js';
import { enough } from './wiki.js';

const TOP = 10;

const listed = (issue) => {
  const ids = new Set(frontPage(issue.sections).flatMap((s) => s.ids));
  for (const s of issue.sections) {
    for (const r of s.rankings) if (r.rank <= TOP) ids.add(r.id);
    const lead = storiesFor(s).sort((a, b) => b.weight - a.weight)[0];
    for (const id of lead?.ids ?? []) ids.add(id);
  }
  return ids;
};

const address = (r) => String(r.slug ?? '').normalize('NFC').replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 60);

// issues는 새 호부터. 한 번 만든 주소가 바뀌지 않도록 오래된 호부터 이름을 정한다.
export function collectBrands(issues) {
  const brands = new Map();
  const taken = new Set();
  for (const issue of [...issues].reverse()) {
    const ids = listed(issue);
    for (const s of issue.sections) {
      for (const r of [...s.rankings, ...s.previous]) {
        if (!ids.has(r.id) || brands.has(r.id)) continue;
        let slug = address(r);
        if (!slug || taken.has(slug)) slug = `${slug || 'brand'}-${String(r.id).slice(0, 8)}`;
        taken.add(slug);
        brands.set(r.id, { id: r.id, slug, from: r.slug, name: r.name, seen: [] });
      }
    }
  }
  for (const issue of issues) {
    for (const s of issue.sections) {
      const now = new Map(s.rankings.map((r) => [r.id, r]));
      for (const r of s.rankings) brands.get(r.id)?.seen.push({ issue, section: s, now: r });
      // 100위 밖으로 나간 이름은 지난주 순위만 있다.
      if (moves(s).comparable) for (const r of s.previous) if (!now.has(r.id)) brands.get(r.id)?.seen.push({ issue, section: s, before: r });
    }
  }
  for (const b of brands.values()) {
    b.week = b.seen[0].issue.week;
    b.latest = b.seen.filter((x) => x.issue.week === b.week).sort((x, y) => (x.now?.rank ?? 999) - (y.now?.rank ?? 999));
    b.name = (b.latest[0].now ?? b.latest[0].before).name;
  }
  return brands;
}

// 주마다의 순위. 지난주 값은 측정 방법이 같을 때만 쓴다.
export function history(brand) {
  const rows = new Map();
  const put = (week, s, rank) => { const k = `${week} ${s.key}`; if (!rows.has(k)) rows.set(k, { week, section: s.name, rank }); };
  for (const { issue, section: s, now, before } of brand.seen) {
    put(issue.week, s, now?.rank ?? null);
    if (!moves(s).comparable || !s.previousWeek) continue;
    const old = before?.rank ?? now.previous_rank;
    if (old != null) put(s.previousWeek, s, old);
  }
  return [...rows.values()].sort((a, b) => b.week.localeCompare(a.week) || a.section.localeCompare(b.section, 'ko'));
}

const sentence = ({ section: s, now, before }) => {
  if (!now) return `지난주 ${s.name} ${before.rank}위였고, 이번 주 상위 100위에는 없습니다.`;
  if (!moves(s).comparable) return `${s.name}에서 ${now.rank}위입니다. 측정 방법이 바뀌어 지난주와 비교하지 않았습니다.`;
  if (now.previous_rank == null) return `${s.name}에서 ${now.rank}위입니다. 지난주에는 순위에 없던 이름입니다.`;
  if (now.previous_rank === now.rank) return `${s.name}에서 ${now.rank}위, 지난주와 같습니다.`;
  return `${s.name}에서 ${now.rank}위입니다. 지난주에는 ${now.previous_rank}위였습니다.`;
};

const answers = (brand, { section: s }) => {
  const row = s.matrix.rows.find((r) => r.id === brand.id);
  const cells = (row?.cells ?? []).map((c, i) => ({ ...c, ai: s.matrix.surfaces[i]?.name })).filter((c) => c.trials);
  if (!cells.length) return null;
  cells.sort((a, b) => b.mentions / b.trials - a.mentions / a.trials);
  const sum = (k) => cells.reduce((n, c) => n + c[k], 0);
  return { cells, mentions: sum('mentions'), trials: sum('trials') };
};

const block = (brand, item, base) => {
  const { section: s, issue } = item;
  const a = answers(brand, item);
  const rows = s.wiki?.rows;
  const at = enough(rows) ? rows.findIndex((r) => r.name === (item.now?.name ?? '')) : -1;
  const page = `${base}${issue.week}/${encodeURIComponent(s.key)}/`;
  return `<section class="part">
<h2><a href="${page}">${esc(s.name)}</a> ${item.now ? `${item.now.rank}위 ${change(item.now, moves(s).comparable)}` : '100위 밖'}</h2>
${a ? `<h3>답변 ${a.trials}건 가운데 ${a.mentions}건에 나왔습니다</h3>
<ul class="bars">
${a.cells.map((c) => `<li><span>${esc(c.ai)}</span><i style="width:${Math.round((c.mentions / c.trials) * 100)}%"></i><small>답변 ${c.trials}건 중 ${c.mentions}건</small></li>`).join('\n')}
</ul>` : '<p>AI별 답변 수는 이 업종 상위 15개 이름만 싣습니다.</p>'}
${at >= 0 ? `<h3>사람들은 얼마나 찾아 읽었나</h3>
<p>한국어 위키백과 <a href="https://ko.wikipedia.org/wiki/${encodeURIComponent(rows[at].title.replaceAll(' ', '_'))}">${esc(rows[at].title)}</a> 문서 조회 ${rows[at].views.toLocaleString('ko')}회. 이 업종에서 문서가 확인된 ${rows.length}개 가운데 ${at + 1}번째로 많이 읽혔습니다(${md(s.wiki.from)}부터 ${md(s.wiki.to)}까지). AI 추천 순서로는 그중 ${[...rows].sort((x, y) => x.rank - y.rank).findIndex((r) => r === rows[at]) + 1}번째입니다.</p>` : ''}
<p class="from"><a href="${source(s.key)}">GenRank.com 원본</a> · ${md(issue.week)} 주 측정${a && s.matrix.window?.from_week ? `, 답변 수는 ${md(s.matrix.window.from_week)} 주부터 4주` : ''}</p>
</section>`;
};

// 공유 이미지: 순위표에서 이 이름과 바로 위아래 이름을 보여 준다.
export function brandCard(brand) {
  const { issue, section: s, now } = brand.latest[0];
  const at = now ? s.rankings.findIndex((r) => r.rank === now.rank && r.name === now.name) : -1;
  const from = Math.max(0, Math.min(at - 1, s.rankings.length - 3));
  return cardHtml({
    issue, kind: s.name, title: `${brand.name}, ${now ? `AI 추천 ${now.rank}위` : 'AI 추천 100위 밖'}`,
    rows: s.rankings.slice(from, from + 3), mark: at < 0 ? '' : now.name,
  });
}

export function brandPage({ site, issue, number, brand, base }) {
  const path = `brand/${encodeURIComponent(brand.slug)}/`;
  const [main] = brand.latest;
  const old = brand.week !== issue.week;
  const rows = history(brand);
  const sites = checkSites(main.section);
  const place = main.now ? `${main.section.name} AI 추천 ${main.now.rank}위` : `${main.section.name} AI 추천 100위 밖`;
  const share = `${brand.name}, ${place} (${md(brand.week)} 주, 출처: GenRank.com)`;
  const body = `${masthead({ issue, number, base, tag: 'p' })}
<main id="main" class="section brand">
<p class="kind">브랜드 지면</p>
<h1>${esc(brand.name)}, ${esc(place)}</h1>
<p class="intro">${old ? `최근 호에는 이 이름이 없어 ${md(brand.week)} 주 자료를 보여 줍니다. ` : ''}${esc(sentence(main))}</p>
<p class="tools"><button type="button" data-pin="${esc(brand.slug)}" data-store="my-brand" data-name="${esc(brand.name)}" data-what="내 브랜드">내 브랜드로 두기</button>
<button type="button" data-share="${esc(share)}">이 지면 공유</button>
${site ? `<a class="button" href="weekly.ics">매주 화요일 달력 알림</a>` : ''}</p>
<div class="two">
<div>
${brand.latest.map((x) => block(brand, x, base)).join('\n')}
</div>
<div>
${sites.length ? `<section class="part" data-todo="${esc(`${brand.slug} ${brand.week}`)}" data-title="${esc(share)}">
<h2>이번 주에 확인할 곳</h2>
<p>AI가 ${esc(main.section.name)} 질문에 답하며 많이 인용한 사이트입니다. 사이트를 누르면 그 안에서 이 이름을 찾습니다. 제대로 소개돼 있으면 표시하세요.</p>
<ul class="todo">
${sites.map((d) => `<li><label><input type="checkbox" value="${esc(d.domain)}"><span class="sr">${esc(d.domain)}에 소개가 있음</span></label><span><a href="${esc(siteSearch(d.domain, brand.name))}" target="_blank" rel="noopener">${esc(d.domain)}</a><small>답변 ${d.responses}건이 인용</small></span></li>`).join('\n')}
</ul>
<p data-left aria-live="polite"></p>
<button type="button" data-copy>빠진 곳만 복사</button>
</section>` : ''}
<section class="part">
<h2>주마다의 순위</h2>
<table class="weeks"><thead><tr><th scope="col">측정 주</th><th scope="col">업종</th><th scope="col">순위</th></tr></thead><tbody>
${rows.map((r) => `<tr><td>${md(r.week)}</td><td>${esc(r.section)}</td><td>${r.rank ? `${r.rank}위` : '100위 밖'}</td></tr>`).join('\n')}
</tbody></table>
<p class="note">새 호가 나올 때마다 이 주소에 한 줄씩 쌓입니다.</p>
</section>
</div>
</div>
<p><a href="${esc(brandSource(brand.from, main.section.key))}">GenRank.com에서 이 이름의 질문별 순위 보기</a></p>
<p><a href="${base}${brand.week}/${encodeURIComponent(main.section.key)}/">${esc(main.section.name)} 지면 보기</a></p>
<p><a href="${base}">1면으로 돌아가기</a></p>
</main>`;
  return layout({
    site, issue, base, path, body, type: 'article', week: brand.week,
    card: cardPath('brand', brand.slug),
    title: `${brand.name}, AI는 얼마나 추천할까? ${place} | AI 추천 신문`,
    description: `${brand.name}: ${sentence(main)} AI별로 이름이 나온 답변 수와 AI가 인용한 사이트를 ${day(brand.week)} 주 자료로 봅니다.`,
    data: { '@context': 'https://schema.org', '@type': 'WebPage', name: `${brand.name} AI 추천`, about: { '@type': 'Thing', name: brand.name }, dateModified: brand.week, isBasedOn: brandSource(brand.from, main.section.key) },
  });
}

// 달력 알림. 새 호는 월요일이나 화요일 아침에 나오므로 화요일 9시(한국 시간)로 잡는다.
const fold = (line) => {
  let out = '';
  let size = 0;
  for (const c of line) {
    const n = Buffer.byteLength(c);
    if (size + n > 73) { out += '\r\n '; size = 1; }
    out += c;
    size += n;
  }
  return out;
};
export function calendar({ url, title, week }) {
  const first = new Date(Date.parse(`${week}T00:00:00Z`) + 9 * 86400000).toISOString().replace(/[-:]|\.\d+/g, '');
  const text = (t) => t.replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' ');
  return `${['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AI Chucheon Sinmun//KO', 'BEGIN:VEVENT', `UID:${encodeURIComponent(url)}`,
    `DTSTAMP:${week.replaceAll('-', '')}T000000Z`, `DTSTART:${first}`, 'DURATION:PT10M', 'RRULE:FREQ=WEEKLY', `SUMMARY:${text(title)}`,
    `DESCRIPTION:${text(url)}`, `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}

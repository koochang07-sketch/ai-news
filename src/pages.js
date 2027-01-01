import { enough } from './wiki.js';
import { frontQuestions, questionList } from './questions.js';
import { agreement, findings, moves, storiesFor } from './stories.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NAME = 'AI 추천 신문';
export const day = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
};
export const md = (iso) => day(iso).replace(/^\d+년 /, '');
export const source = (key) => key.startsWith('sample-') ? 'https://www.genrank.com/ko-kr' : `https://www.genrank.com/ko-kr/c/${encodeURIComponent(key)}`;

// 질문과 브랜드는 GenRank.com에 저마다 지면이 있다. 예시 자료는 실제 지면이 없으므로 첫 화면으로 잇는다.
const original = (kind) => (slug, key) => slug && !key.startsWith('sample-') ? `https://www.genrank.com/ko-kr/${kind}/${encodeURIComponent(slug)}` : source(key);
export const questionSource = original('q');
export const brandSource = original('e');

export const cardPath = (week, key = 'front') => `cards/${week}/${encodeURIComponent(key)}.png`;

// 공유 이미지로 찍을 1200x630 화면. scripts/cards.js가 크롬으로 찍는다.
export function cardHtml({ issue, kind, title, rows = [], mark }) {
  return `<!doctype html><html lang="ko"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Song+Myung">
<style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;padding:34px 56px;background:#f1f2ed;color:#17211c;font:400 27px/1.45 'Gowun Batang',serif;word-break:keep-all}
header{display:flex;justify-content:space-between;align-items:end;border-bottom:5px solid;padding-bottom:14px}
header b{font:400 50px/1 'Song Myung',serif}
.kind{margin-top:28px;color:#b3261e;font-weight:700}
h1{font:400 58px/1.2 'Song Myung',serif;margin:6px 0 20px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
ol{list-style:none;padding:0;border-top:1px solid #8a938c}
li{padding:7px 0;border-bottom:1px solid #c5cac3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
li b{display:inline-block;min-width:44px;margin-right:12px}
.mark{color:#b3261e;font-weight:700}
footer{position:absolute;right:56px;bottom:20px;font-size:21px}
</style>
<header><b>${NAME}</b><span>${day(issue.week)}</span></header>
<p class="kind">${esc(kind)}</p><h1>${esc(title)}</h1>
<ol>${rows.slice(0, 3).map((r) => `<li${r.name === mark ? ' class="mark"' : ''}><b>${r.rank}</b>${esc(r.name)}</li>`).join('')}</ol>
<footer>출처: GenRank.com</footer></html>`;
}

export function layout({ site, issue, base, path, title, description, body, type = 'website', data, card = cardPath(issue.week), week = issue.week }) {
  const url = site ? `${site}/${path}` : '';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${url ? `<link rel="canonical" href="${esc(url)}">\n<meta property="og:url" content="${esc(url)}">\n<link rel="alternate" type="application/rss+xml" title="${NAME}" href="${esc(site)}/feed.xml">
<meta property="og:image" content="${esc(site)}/${card}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">` : ''}
${issue.sample ? '<meta name="robots" content="noindex">' : ''}
<link rel="icon" href="${base}assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Song+Myung&display=swap">
<link rel="stylesheet" href="${base}assets/style.css">
${data ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">본문으로 가기</a>
${issue.sample ? '<p class="sample">예시 자료로 만든 화면입니다. 브랜드 이름과 숫자는 모두 지어낸 것이며 실제 측정값이 아닙니다.</p>' : ''}
${body}
<footer>
<p><strong>출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a></strong> · 측정 주 ${day(week)} 시작</p>
<p>AI 답변에 브랜드가 얼마나 나왔는지를 셉니다. 품질이나 판매 순위가 아닙니다. 기사 문장은 정해진 틀에 측정값을 넣어 만들며, 협찬이나 광고가 없습니다. 이 사이트의 코드와 디자인은 AI 도구 Claude로 만들었습니다.</p>
${issue.skipped?.length ? `<p>이번 호에는 업종 ${issue.skipped.length}개의 자료를 읽지 못해 싣지 않았습니다.</p>` : ''}
<p><a href="${base}archive/">지난 호 보기</a></p>
</footer>
<script src="${base}assets/app.js" defer></script>
</body>
</html>
`;
}

export const masthead = ({ issue, number, base, tag = 'h1' }) => `<header class="mast">
<p class="ear">제${number}호</p>
<${tag} class="name"><a href="${base}">${NAME}</a></${tag}>
<p class="ear">${day(issue.week)}</p>
</header>`;

const story = (s, base, week, size, extra = '') => `<article class="story ${size}">
<p class="kind">${esc(s.kind)}</p>
<h2><a href="${base}${week}/${encodeURIComponent(s.key)}/">${esc(s.title)}</a></h2>
<p>${esc(s.body)}</p>${extra}
<p class="from"><a href="${source(s.key)}">GenRank.com 원본</a> · ${md(week)} 주 측정</p>
</article>`;

// 브랜드 지면이 있는 이름만 잇는다. links는 브랜드 id → 주소.
const linked = (r, base, links) => (links.has(r.id) ? `<a href="${base}brand/${encodeURIComponent(links.get(r.id))}/">${esc(r.name)}</a>` : esc(r.name));

export const siteSearch = (domain, name) => `https://www.google.com/search?q=${encodeURIComponent(`site:${domain} ${name}`)}`;
// 측정한 곳인 GenRank.com은 브랜드가 소개를 올릴 데가 아니므로 할 일에서 뺀다.
export const checkSites = (s) => s.domains.filter((d) => d.domain !== 'genrank.com').sort((a, b) => b.responses - a.responses).slice(0, 5);

// AI 순서와 사람들이 읽은 순서를 선으로 잇는다. 양쪽에서 앞선 이름 셋씩만 그린다.
export function crossing(s, base, links = new Map()) {
  const rows = s.wiki.rows;
  const byRank = [...rows].sort((a, b) => a.rank - b.rank);
  const chosen = new Set([...byRank.slice(0, 3), ...rows.slice(0, 3)]);
  const left = byRank.filter((r) => chosen.has(r));
  const right = rows.filter((r) => chosen.has(r));
  const h = left.length * 44;
  const y = (i) => i * 44 + 22;
  const name = (r) => linked({ id: s.rankings.find((x) => x.name === r.name)?.id, name: r.name }, base, links);
  const mark = (r) => (r === rows[0] ? ' class="top"' : '');
  return `<figure class="cross">
<div class="heads"><b>AI가 꺼낸 순서</b><b>사람들이 읽은 순서</b></div>
<div class="lanes"><ol>${left.map((r) => `<li${mark(r)}><b>${r.rank}위</b><span>${name(r)}</span></li>`).join('')}</ol>
<svg viewBox="0 0 100 ${h}" preserveAspectRatio="none" aria-hidden="true">${left.map((r, i) => `<line${mark(r)} x1="0" y1="${y(i)}" x2="100" y2="${y(right.indexOf(r))}"/>`).join('')}</svg>
<ol>${right.map((r) => `<li${mark(r)}><span>${esc(r.name)}</span><b>${r.views.toLocaleString('ko')}회</b></li>`).join('')}</ol></div>
<figcaption>왼쪽은 AI 추천 순위, 오른쪽은 한국어 위키백과 조회수(${md(s.wiki.from)}~${md(s.wiki.to)}). 문서가 확인된 ${rows.length}개에서 양쪽 상위 이름만 그렸습니다.</figcaption>
</figure>`;
}

const topFive = (s, base, links) => `<ol class="five">${s.rankings.slice(0, 5).map((r) => `<li><b>${r.rank}</b><span>${linked(r, base, links)}</span>${change(r, moves(s).comparable)}</li>`).join('')}</ol>`;

// 1면의 브랜드 찾기가 읽는 파일. 지면에 이미 나온 30위까지만 담는다.
export const brandIndex = (issue, links = new Map()) => JSON.stringify(issue.sections.map((s) => ({
  key: s.key,
  name: s.name,
  compared: moves(s).comparable,
  brands: s.rankings.filter((r) => r.rank <= 30).map((r) => [r.name, r.rank, r.previous_rank, links.get(r.id)]),
})));

const found = (list, base, week) => list.length ? `<section class="found" aria-labelledby="found-title">
<h2 id="found-title">업종을 모두 합쳐야 보이는 것</h2>
<ol>${list.map((f) => `<li><p class="count"><b>${f.n}</b><span>업종 ${f.of}개 가운데</span></p><div><h3>${esc(f.title)}</h3><p>${esc(f.body)}</p>
<p class="from">${f.links.length ? `${esc(f.see)}: ${f.links.map((l) => `<a href="${base}${week}/${encodeURIComponent(l.key)}/">${esc(l.name)}</a>`).join(', ')} · ` : ''}<a href="https://www.genrank.com/ko-kr">GenRank.com</a> ${md(week)} 주 측정</p></div></li>`).join('\n')}</ol>
</section>` : '';

// 첫 화면에서 눌러 바로 써 볼 이름. 이번 주에 순위가 바뀌었고 지면이 있는 이름만 고른다.
const samples = (stories, issue, links) => {
  const names = stories.map((s) => issue.sections.find((x) => x.key === s.key)?.rankings.find((r) => s.ids[0] === r.id && links.has(r.id))?.name).filter(Boolean);
  const list = [...new Set(names)].slice(0, 3);
  return list.length ? `<p class="try">눌러 보기: ${list.map((n) => `<button type="button" data-try="${esc(n)}">${esc(n)}</button>`).join(' ')}</p>` : '';
};

export function issuePage({ site, issue, before, number, stories, base, path, links = new Map() }) {
  const [lead, ...rest] = stories;
  const changed = issue.sections.filter((s) => moves(s).comparable && s.rankings[0]?.previous_rank > 1).length;
  const compared = issue.sections.filter((s) => moves(s).comparable).length;
  const ais = Math.max(0, ...issue.sections.map((s) => s.matrix.surfaces.length));
  const leadSection = issue.sections.find((s) => s.key === lead?.key);
  const intro = compared
    ? `이번 주에는 지난주와 비교할 수 있는 업종 ${compared}개 가운데 ${changed}개에서 1위가 바뀌었습니다.`
    : '측정 방식이 바뀐 주라 지난주 순위와 비교하지 않았습니다.';
  const body = `${masthead({ issue, number, base })}
<main id="main">
<p class="intro"><strong>AI ${ais}곳에 추천을 물어, 업종 ${issue.sections.length}개에서 지난주와 달라진 이름을 싣는 주간 신문입니다.</strong> ${intro}</p>
<p class="who">내 브랜드가 AI 답변에 나오는지 챙기는 마케팅 담당자와, 업종 기사를 쓰는 기자가 한 주를 시작하며 봅니다.${site ? ` <a href="${base}weekly.ics">매주 화요일 아침 달력 알림 넣기</a>` : ''}</p>
<form class="ask" data-ask="${base}${issue.week}/" data-root="${base}" role="search">
<label for="brand">우리 브랜드는 이번 주 몇 위일까요?</label>
<div><input id="brand" type="search" autocomplete="off" placeholder="브랜드 이름"><button>순위 보기</button></div>
${samples(stories, issue, links)}
<div data-answer aria-live="polite"></div>
</form>
<section class="mine" data-mine aria-live="polite" hidden></section>
<div class="front">
${lead ? story(lead, base, issue.week, 'lead', lead.kind === 'AI와 사람' ? crossing(leadSection, base, links) : topFive(leadSection, base, links)) : ''}
${rest.map((s) => story(s, base, issue.week, '')).join('\n')}
</div>
${found(findings(issue, before), base, issue.week)}
${frontQuestions(issue.sections, base)}
<section class="index" aria-labelledby="index-title">
<h2 id="index-title">업종별 지면</h2>
<label for="find">업종 이름으로 찾기</label>
<input id="find" type="search" autocomplete="off">
<p class="none" data-none hidden>이번 호에 없는 이름입니다. 업종 이름으로 다시 찾아보세요.</p>
<ul data-list>
${issue.sections.map((s) => {
    const first = s.rankings[0];
    return `<li data-key="${esc(s.key)}" data-text="${esc([s.name, ...s.rankings.slice(0, 30).map((r) => r.name)].join(' ').toLowerCase())}"><a href="${base}${issue.week}/${encodeURIComponent(s.key)}/"><span>${esc(s.name)}</span><span class="first">1위 ${esc(first?.name ?? '없음')}</span></a></li>`;
  }).join('\n')}
</ul>
</section>
</main>`;
  return layout({
    site, issue, base, path, body,
    // 첫 화면과 그 호의 주소는 내용이 같아서 제목과 설명을 달리한다.
    title: path ? `${NAME} ${day(issue.week)}호: ${lead?.title ?? '이번 주 추천 변화'}` : `${NAME}: 이번 주 AI가 추천을 바꾼 브랜드`,
    description: path
      ? `이번 주 AI들이 추천을 바꾼 브랜드. ${stories.slice(0, 3).map((s) => s.title).join(' · ')}`
      : `AI ${ais}곳에 추천을 물어 업종 ${issue.sections.length}개에서 지난주와 달라진 브랜드를 매주 싣습니다. 우리 브랜드 순위도 찾아봅니다. 자료 출처: GenRank.com`,
    data: {
      '@context': 'https://schema.org', '@type': path ? 'PublicationIssue' : 'WebSite', name: NAME, ...(path && { issueNumber: number, datePublished: issue.week }),
      ...(site && { url: `${site}/${path}` }), inLanguage: 'ko', isBasedOn: 'https://www.genrank.com/ko-kr',
    },
  });
}

export const change = (r, comparable) => {
  if (!comparable) return '<span class="flat">비교 없음</span>';
  if (r.previous_rank == null) return '<span class="new">새 이름</span>';
  const by = r.previous_rank - r.rank;
  if (by > 0) return `<span class="up">▲ ${by}<span class="sr">계단 상승</span></span>`;
  if (by < 0) return `<span class="down">▼ ${-by}<span class="sr">계단 하락</span></span>`;
  return '<span class="flat">그대로</span>';
};

// 브랜드 이름을 넣으면 순위와, AI가 읽은 사이트에서 직접 확인할 일을 보여 준다.
const check = (s, m, base, links) => {
  const data = {
    section: s.name,
    compared: m.comparable,
    brands: s.rankings.filter((r) => r.rank <= 30).map((r) => [r.name, r.rank, r.previous_rank, links.get(r.id)]),
    root: base,
    sites: checkSites(s).map((d) => [d.domain, d.responses]),
  };
  return `<form class="ask" data-check>
<label for="brand">브랜드 이름을 넣으면 순위와 이번 주에 확인할 사이트가 나옵니다</label>
<div><input id="brand" type="search" autocomplete="off" placeholder="브랜드 이름"><button>확인하기</button></div>
<div data-answer aria-live="polite"></div>
<script type="application/json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
</form>`;
};

const readers = (s, base, links) => {
  const rows = s.wiki?.rows;
  if (!enough(rows)) return '';
  return `<section class="readers" aria-labelledby="t-wiki">
<h2 id="t-wiki">AI가 꺼낸 이름, 사람들이 읽은 이름</h2>
<p>AI 추천 30위 안에서 한국어 위키백과 문서가 확인된 ${rows.length}개를 조회수로 다시 줄 세웠습니다.</p>
<div class="two">${crossing(s, base, links)}
<div><table><thead><tr><th scope="col">조회</th><th scope="col">이름</th><th scope="col">조회수</th><th scope="col">AI 순위</th></tr></thead><tbody>
${rows.slice(0, 10).map((r, i) => `<tr><td>${i + 1}</td><th scope="row"><a href="https://ko.wikipedia.org/wiki/${encodeURIComponent(r.title.replaceAll(' ', '_'))}">${esc(r.name)}</a></th><td>${r.views.toLocaleString('ko')}</td><td>${r.rank}위</td></tr>`).join('\n')}
</tbody></table>
<p class="note">조회수: 위키미디어 공개 자료, ${day(s.wiki.from)}부터 ${day(s.wiki.to)}까지. 관심의 한 가지 표시일 뿐 판매나 품질이 아닙니다.</p></div></div>
</section>`;
};

const origin = (s, issue) => `<p class="from"><a href="${source(s.key)}">GenRank.com 원본</a> · ${md(issue.week)} 주 측정</p>`;

export function sectionPage({ site, issue, number, section: s, base, path, links = new Map() }) {
  const m = moves(s);
  const a = agreement(s);
  const stories = storiesFor(s).sort((x, y) => y.weight - x.weight);
  const lead = stories[0];
  const max = Math.max(1, ...s.domains.map((d) => d.responses));
  const domains = [...s.domains].sort((x, y) => y.responses - x.responses);
  const share = `${s.name}, AI는 뭘 추천할까? 이번 주 1~3위: ${s.rankings.slice(0, 3).map((r) => r.name).join(', ')} (출처: GenRank.com)`;
  const body = `${masthead({ issue, number, base, tag: 'p' })}
<main id="main" class="section" data-section="${esc(s.key)}">
<p class="kind">${esc(s.name)}</p>
<h1>${esc(lead?.title ?? `${s.name}, 큰 변화 없음`)}</h1>
<p class="intro">${esc(lead?.body ?? '지난주와 순위가 거의 같습니다.')}</p>
<p class="tools"><button type="button" data-pin="${esc(s.key)}" data-name="${esc(s.name)}">내 업종으로 두기</button>
<button type="button" data-share="${esc(share)}">이 지면 공유</button></p>
${questionList(s, base)}
${check(s, m, base, links)}
<div class="columns">
<section aria-labelledby="t-rank">
<h2 id="t-rank">이번 주 순위</h2>
<table class="rank"><thead><tr><th scope="col">순위</th><th scope="col">브랜드</th><th scope="col">지난주보다</th></tr></thead><tbody>
${s.rankings.slice(0, 15).map((r) => `<tr><td>${r.rank}</td><th scope="row">${linked(r, base, links)}</th><td>${change(r, m.comparable)}</td></tr>`).join('\n')}
</tbody></table>
${origin(s, issue)}
${m.gone.length ? `<h3>지난주 20위 안에 있다가 100위 밖으로 나간 이름</h3><p>${m.gone.slice(0, 8).map((r) => `${linked(r, base, links)}(지난주 ${r.rank}위)`).join(', ')}</p>` : ''}
</section>
<section aria-labelledby="t-ai">
<h2 id="t-ai">AI마다 가장 많이 꺼낸 이름</h2>
<p>${a.of ? (a.agree === a.of ? `AI ${a.of}곳의 답이 같습니다.` : `AI ${a.of}곳 가운데 ${a.agree}곳이 가장 많이 꺼낸 이름은 ${esc(a.brand)}입니다.`) : '비교할 답변이 아직 없습니다.'}</p>
<dl class="ais">
${a.favs.map((f) => `<div${f.brands.includes(a.brand) ? ' class="same"' : ''}><dt>${esc(f.ai)}</dt><dd>${esc(f.brands.slice(0, 2).join(', '))}${f.brands.length > 2 ? ` 외 ${f.brands.length - 2}곳` : ''}<small>답변 ${f.cell.trials}건 중 ${f.cell.mentions}건</small></dd></div>`).join('\n')}
</dl>
<p class="note">이번 주 상위 ${s.matrix.rows.length}개 브랜드 안에서, 최근 4주 답변을 비교했습니다.</p>
${origin(s, issue)}
</section>
<section aria-labelledby="t-src">
<h2 id="t-src">AI가 읽은 곳</h2>
${domains.length ? `<p>우리 브랜드 이야기가 이 사이트들에 있는지부터 확인해 보세요.</p>
<ol class="sources">
${domains.map((d) => `<li><a href="https://${esc(d.domain)}" rel="nofollow noopener">${esc(d.domain)}</a><i style="width:${Math.round((d.responses / max) * 100)}%"></i><small>답변 ${d.responses}건</small></li>`).join('\n')}
</ol>` : '<p>인용한 사이트가 없습니다.</p>'}
${origin(s, issue)}
</section>
</div>
${readers(s, base, links)}
<p><a href="${source(s.key)}">GenRank.com에서 질문과 답변 원문 보기</a></p>
<p><a href="${base}">1면으로 돌아가기</a></p>
</main>`;
  return layout({
    site, issue, base, path, body, type: 'article',
    card: cardPath(issue.week, s.key),
    title: `${s.name} AI 추천 순위 ${day(issue.week)}호 | ${NAME}`,
    description: share,
    data: { '@context': 'https://schema.org', '@type': 'Article', headline: lead?.title ?? s.name, datePublished: issue.week, isBasedOn: source(s.key), publisher: { '@type': 'Organization', name: NAME } },
  });
}

export function archivePage({ site, issues, base, path, issue }) {
  return layout({
    site, issue, base, path, title: `지난 호 | ${NAME}`, description: `${NAME} 지난 호 모음`,
    body: `${masthead({ issue, number: issues.length, base, tag: 'p' })}<main id="main"><h1>지난 호</h1><ul class="archive">${issues.map((i, n) => `<li><a href="${base}${i.week}/">제${issues.length - n}호, ${day(i.week)}</a></li>`).join('')}</ul></main>`,
  });
}
export const sitemap = (site, urls) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(([p, d]) => `<url><loc>${esc(`${site}/${p}`)}</loc><lastmod>${d}</lastmod></url>`).join('')}</urlset>`;
export const robots = (site) => `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`;
export const feed = (site, issues, front) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${NAME}</title><link>${esc(site)}/</link><description>이번 주 AI들이 추천을 바꾼 브랜드</description>${issues.slice(0, 20).map((i) => `<item><title>${esc(front(i.sections)[0]?.title ?? i.week)}</title><link>${esc(site)}/${i.week}/</link><guid>${esc(site)}/${i.week}/</guid><pubDate>${new Date(`${i.week}T00:00:00Z`).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;

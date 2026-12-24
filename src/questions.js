// 질문 지면: 같은 질문에 AI마다 무엇을 먼저 꺼냈는지, 무엇을 읽고 답했는지 보여 준다.
import { cardHtml, cardPath, esc, layout, masthead, md, questionSource, source } from './pages.js';

// 순위 점수가 높은 질문부터. 지역이 붙은 질문과 끝난 질문은 뺀다.
export const pickQuestions = (questions, max) => questions
  .filter((q) => q.status === 'active' && !q.region_id && q.weeks_measured > 0)
  .sort((a, b) => (b.rank?.score ?? 0) - (a.rank?.score ?? 0) || a.slug.localeCompare(b.slug))
  .slice(0, max);

// 답변 원문은 저장하지 않는다. 꺼낸 이름 다섯과 인용한 글의 주소만 남긴다.
export function trimResult({ question, week_start: week, models, responses }) {
  const names = new Map(models.map((m) => [m.model_id, m.name]));
  const ok = responses.filter((r) => r.status === 'ok' && r.entities?.length);
  const cited = new Map();
  for (const r of ok) {
    for (const url of new Set((r.citations ?? []).map((c) => c.url))) {
      const c = r.citations.find((x) => x.url === url);
      if (!/^https?:\/\//.test(url)) continue;
      const row = cited.get(url) ?? { url, domain: c.domain, title: c.title || c.domain, ais: [] };
      row.ais.push(names.get(r.model_id) ?? r.model_id);
      cited.set(url, row);
    }
  }
  // 여러 AI가 읽은 글이 먼저, 나머지는 AI마다 하나씩 돌아가며 싣는다.
  const all = [...cited.values()];
  const turn = new Map();
  for (const c of all) {
    c.turn = turn.get(c.ais[0]) ?? 0;
    turn.set(c.ais[0], c.turn + 1);
  }
  all.sort((a, b) => b.ais.length - a.ais.length || a.turn - b.turn);
  return {
    slug: question.slug,
    text: question.text,
    week,
    names: tally(ok).slice(0, 8),
    answers: ok.map((r) => ({
      ai: names.get(r.model_id) ?? r.model_id,
      brands: [...r.entities].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).slice(0, 5).map((e) => ({ id: e.id, name: e.name })),
    })),
    cited: all.slice(0, 8).map(({ turn: _, ...c }) => c),
  };
}

export async function fetchQuestions(client, issue, { each = 3, log = () => {} } = {}) {
  const wanted = [];
  for (const s of issue.sections) {
    try {
      const { questions } = await client.get(`/categories/${encodeURIComponent(s.key)}/questions`, { limit: 200 });
      wanted.push(...pickQuestions(questions, each).map((q) => [q.slug, s.key]));
    } catch (e) {
      if (e.code === 'QUOTA_EXCEEDED' || e.code === 'UNAUTHORIZED') throw e;
      log(`건너뜀 ${s.key}: ${e.message}`);
    }
  }
  const home = new Map(wanted.toReversed()); // 두 업종에 걸친 질문은 앞 업종에만 싣는다.
  const slugs = [...home.keys()].reverse();
  const sections = {};
  for (let i = 0; i < slugs.length; i += 20) {
    const { results } = await client.get('/questions/results', { slugs: slugs.slice(i, i + 20).join(',') });
    for (const r of results) {
      const q = trimResult(r);
      // 한 호에는 같은 주의 답변만 싣고, 견줄 AI가 셋은 있어야 지면을 만든다.
      if (q.week === issue.week && q.answers.length >= 3) (sections[home.get(q.slug)] ??= []).push(q);
    }
    log(`질문 ${Math.min(i + 20, slugs.length)}/${slugs.length}`);
  }
  return { week: issue.week, sections };
}

// 답변 전체에서 이름마다 꺼낸 AI 수. 같으면 앞에서 꺼낸 쪽이 먼저다.
function tally(responses) {
  const rows = new Map();
  for (const r of responses) {
    for (const [id, e] of new Map(r.entities.toReversed().map((x) => [x.id, x]))) {
      const row = rows.get(id) ?? { id, name: e.name, ais: 0, place: 0 };
      row.ais++;
      row.place += e.rank ?? 99;
      rows.set(id, row);
    }
  }
  return [...rows.values()]
    .sort((a, b) => b.ais - a.ais || a.place / a.ais - b.place / b.ais)
    .map(({ place, ...row }) => row);
}

export function verdict(q) {
  const [top] = q.names;
  const all = q.answers.length;
  if (top.ais === 1) return `AI ${all}곳이 꺼낸 이름이 하나도 겹치지 않았습니다.`;
  if (top.ais === all) {
    const n = q.names.filter((x) => x.ais === all).length; // names는 여덟까지만 담는다.
    return `AI ${all}곳이 모두 꺼낸 이름은 ${top.name}${n === 1 ? '' : n === 8 ? ' 등 8개 이상' : ` 등 ${n}개`}입니다.`;
  }
  return `AI ${all}곳 가운데 ${top.ais}곳이 ${top.name}의 이름을 꺼냈습니다.`;
}

export const questionPath = (q) => `q/${encodeURIComponent(q.slug)}/`;

export const questionList = (s, base) => (s.asked?.length ? `<section class="asked" aria-labelledby="t-asked">
<h2 id="t-asked">AI에게 물은 말</h2>
<ul>${s.asked.map((q) => `<li><a href="${base}${questionPath(q)}">${esc(q.text)}</a><small>${esc(verdict(q))}</small></li>`).join('')}</ul>
</section>` : '');

// 1면에는 답이 모인 질문과 갈린 질문을 셋씩, 업종이 겹치지 않게 싣는다. 병원은 추천처럼 읽히지 않게 1면에서 뺀다.
export function frontQuestions(sections, base) {
  const full = sections.filter((s) => !s.key.includes('healthcare')).flatMap((s) => (s.asked ?? []).filter((q) => q.answers.length >= 5).slice(0, 1).map((q) => ({ s, q, share: q.names[0].ais / q.answers.length })));
  const list = (title, rows) => (rows.length ? `<div><h3>${title}</h3><ul>${rows.slice(0, 3).map(({ s, q }) => `<li><a href="${base}${questionPath(q)}">${esc(q.text)}</a><small>${esc(verdict(q))} ${esc(s.name)}</small></li>`).join('')}</ul></div>` : '');
  const same = list('답이 모인 질문', full.filter((x) => x.share === 1));
  const split = list('답이 갈린 질문', full.filter((x) => x.share < 0.5).sort((a, b) => a.share - b.share));
  return same || split ? `<section class="asked" aria-labelledby="t-asked"><h2 id="t-asked">AI에게 이렇게 물었습니다</h2><div class="two">${same}${split}</div></section>` : '';
}

export function questionPage({ site, issue, number, section: s, question: q, base, links = new Map() }) {
  const rows = q.names;
  const all = q.answers.length;
  const name = (b) => (links.has(b.id) ? `<a href="${base}brand/${encodeURIComponent(links.get(b.id))}/">${esc(b.name)}</a>` : esc(b.name));
  const shared = new Set(rows.filter((r) => r.ais > 1).map((r) => r.id));
  const others = s.asked.filter((x) => x !== q);
  const share = `"${q.text}" ${verdict(q)} (${md(q.week)} 주, 출처: GenRank.com)`;
  const body = `${masthead({ issue, number, base, tag: 'p' })}
<main id="main" class="section question">
<p class="kind"><a href="${base}${issue.week}/${encodeURIComponent(s.key)}/">${esc(s.name)}</a> 질문</p>
<h1>“${esc(q.text)}”</h1>
<p class="intro">${esc(verdict(q))}</p>
<p class="tools"><button type="button" data-share="${esc(share)}">이 지면 공유</button></p>
<h2>AI마다 먼저 꺼낸 이름</h2>
<div class="answers">
${q.answers.map((a) => `<section><h3>${esc(a.ai)}</h3><ol>${a.brands.map((b) => `<li${shared.has(b.id) ? ' class="same"' : ''}>${name(b)}</li>`).join('')}</ol></section>`).join('\n')}
</div>
<p class="note">답변 한 번에서 앞에 나온 다섯까지입니다. 여섯째부터 나온 이름은 여기 없어도 아래 ‘AI 몇 곳’에는 셉니다. 여러 AI가 꺼낸 이름은 굵게 적었습니다.</p>
<div class="two">
<section class="part"><h2>여러 AI가 꺼낸 이름</h2>
${shared.size ? `<ol class="bars">${rows.filter((r) => r.ais > 1).slice(0, 8).map((r) => `<li>${name(r)}<i style="width:${Math.round((r.ais / all) * 100)}%"></i><small>AI ${all}곳 중 ${r.ais}곳</small></li>`).join('')}</ol>` : '<p>두 곳 이상이 함께 꺼낸 이름이 없습니다.</p>'}
</section>
<section class="part"><h2>AI가 읽고 답한 글</h2>
${q.cited.length ? `<p>이 질문에서 추천받고 싶다면, 이 글들이 우리 브랜드를 다루는지 먼저 보세요.</p>
<ul class="cited">${q.cited.map((c) => `<li><a href="${esc(c.url)}" rel="nofollow noopener">${esc(c.title)}</a><small>${esc(c.domain)} · ${c.ais.length > 1 ? `AI ${c.ais.length}곳이 인용` : `인용한 AI: ${esc(c.ais[0])}`}</small></li>`).join('')}</ul>` : '<p>인용한 글이 없습니다.</p>'}
</section>
</div>
${others.length ? `<h2>같은 업종의 다른 질문</h2><ul class="others">${others.map((x) => `<li><a href="${base}${questionPath(x)}">${esc(x.text)}</a></li>`).join('')}</ul>` : ''}
<p class="from"><a href="${questionSource(q.slug, s.key)}">GenRank.com에서 이 질문의 답변 원문 보기</a> · <a href="${source(s.key)}">업종 원본</a> · ${md(q.week)} 주 측정</p>
<p><a href="${base}${issue.week}/${encodeURIComponent(s.key)}/">${esc(s.name)} 지면 보기</a> · <a href="${base}">1면으로 돌아가기</a></p>
</main>`;
  return layout({
    site, issue, base, path: questionPath(q), body, type: 'article', week: q.week,
    card: cardPath('q', q.slug),
    title: `${q.text} AI ${all}곳의 답 | AI 추천 신문`,
    description: share,
    data: { '@context': 'https://schema.org', '@type': 'WebPage', name: q.text, description: verdict(q), dateModified: q.week, inLanguage: 'ko', isBasedOn: questionSource(q.slug, s.key) },
  });
}

export const questionCard = (issue, q) => cardHtml({
  issue, kind: 'AI에게 물은 말', title: q.text,
  rows: q.names.slice(0, 5).map((r) => ({ ...r, rank: `AI ${r.ais}곳` })),
});

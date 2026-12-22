// API 키 없이 화면을 볼 때 쓰는 예시 자료. 브랜드 이름은 모두 지어낸 것이다.
import { mkdir, writeFile } from 'node:fs/promises';

let seed = 20261220;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const A = ['가온', '누리', '다솜', '라온', '마루', '바름', '새담', '아람', '이음', '초롱', '하람', '윤슬', '한결', '도담', '푸름', '미르'];
const SECTIONS = {
  '무선 청소기': '전자', '커피 프랜차이즈': '커피', '캠핑 의자': '캠프', '전기 매트': '매트', '반려견 사료': '펫푸드',
  '중고차 앱': '카', '영어 회화 앱': '토크', '러닝화': '런', '선크림': '뷰티', '이삿짐센터': '이사',
};
const AIS = ['ChatGPT', '네이버 AI 브리핑', 'Claude', 'Gemini', 'Perplexity', 'Google AI 개요'];
const SITES = ['예시블로그.example', '예시쇼핑.example', '예시신문.example', '예시카페.example', '예시위키.example'];

const sections = Object.entries(SECTIONS).map(([name, tail], n) => {
  const key = `sample-${n + 1}`;
  const brands = A.map((a, i) => ({ id: `${key}-${i}`, slug: `${key}-${i}`, name: a + tail, s: 100 * rnd() ** 1.5 + 4 }));
  const order = (jitter) => brands.map((b) => ({ ...b, score: +(b.s * (1 + jitter * (rnd() - 0.5))).toFixed(1) })).sort((x, y) => y.score - x.score);
  const before = order(0.2).slice(0, 14).map(({ s, ...b }, i) => ({ ...b, rank: i + 1, previous_rank: null }));
  const now = order(0.9).slice(0, 14).map(({ s, ...b }, i) => ({ ...b, rank: i + 1, previous_rank: before.find((x) => x.id === b.id)?.rank ?? null }));
  const surfaces = AIS.map((a, i) => ({ model_id: `sample/${i}`, name: a, role: 'scored', weight: 1 / 6 }));
  const rows = now.slice(0, 12).map((b) => {
    const cells = surfaces.map((s) => ({ model_id: s.model_id, trials: 48, mentions: Math.min(48, Math.round((b.score / now[0].score) * 30 * (0.4 + (n % 3 ? 1.1 : 0.2) * rnd()))) }));
    return { id: b.id, slug: b.slug, name: b.name, rank: b.rank, pinned: false, cells, total: { trials: 288, mentions: cells.reduce((t, c) => t + c.mentions, 0) } };
  });
  const domains = SITES.map((domain) => ({ domain, type: 'other', responses: Math.round(10 + rnd() * 90), questions: 5, models: 1 + Math.floor(rnd() * 6) })).sort((a, b) => b.responses - a.responses);
  return {
    key, name, questions: 12, week: '2026-12-20', previousWeek: '2026-12-13', methodology: 'sample', previousMethodology: 'sample',
    total: now.length, rankings: now, previous: before,
    matrix: { window: { from_week: '2026-11-29', to_week: '2026-12-20' }, surfaces, rows }, domains,
  };
});
const dir = new URL('../data/sample/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('2026-12-20.json', dir), JSON.stringify({ sample: true, week: '2026-12-20', sections, skipped: [] }));

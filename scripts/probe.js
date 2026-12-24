import { createClient } from '../src/api.js';
const c = createClient({ key: process.env.GENRANK_API_KEY, perMinute: 25 });
const shape = (v, d = 0) => (Array.isArray(v) ? [`x${v.length}`, d > 5 ? '' : shape(v[0], d + 1)] : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 25).map(([k, x]) => [k, d > 5 ? typeof x : shape(x, d + 1)])) : typeof v === 'string' ? v.slice(0, 60) : v);
const q = await c.get('/categories/products-pets-beds/questions', { limit: 200 });
console.log(q.total, JSON.stringify(shape(q.questions)));
console.log(q.questions.filter((x) => x.status === 'active' && x.gate?.published).sort((a, b) => b.rank.score - a.rank.score).slice(0, 6).map((x) => `${x.rank.score} ${x.region_id} ${x.intent} ${x.text}`).join('\n'));
const slug = q.questions.find((x) => x.status === 'active')?.slug;
const r = await c.get('/questions/results', { slugs: slug });
console.log(JSON.stringify(shape(r), null, 1).slice(0, 6000));

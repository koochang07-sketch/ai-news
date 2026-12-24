import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createClient } from '../src/api.js';
import { fetchQuestions } from '../src/questions.js';

const issues = new URL('../data/issues/', import.meta.url);
const latest = (await readdir(issues)).filter((f) => f.endsWith('.json')).sort().at(-1);
const issue = JSON.parse(await readFile(new URL(latest, issues), 'utf8'));
const client = createClient({ key: process.env.GENRANK_API_KEY, perMinute: Number(process.env.GENRANK_PER_MINUTE) || 10 });
// 업종마다 목록 1번, 질문 하나마다 한도 1번을 쓴다. 48개 업종에 질문 셋이면 하루 한도에서 192번이다.
const asked = await fetchQuestions(client, issue, { each: Number(process.env.QUESTIONS_EACH) || 3, log: console.log });
const dir = new URL('../data/questions/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL(latest, dir), JSON.stringify(asked));
console.log(`질문 ${Object.values(asked.sections).flat().length}개, 읽기 ${client.calls()}회`);

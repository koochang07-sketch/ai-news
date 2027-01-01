import { mkdir, writeFile } from 'node:fs/promises';
import { createClient, fetchIssue } from '../src/api.js';
import { readIssues } from '../src/issues.js';

const client = createClient({
  key: process.env.GENRANK_API_KEY,
  perMinute: Number(process.env.GENRANK_PER_MINUTE) || 10,
});
// 업종 하나에 4번, 목록에 1번 읽는다. 기본 한도(하루 100회)에서는 24개가 최대다.
const max = Number(process.env.MAX_SECTIONS) || 24;
const keep = (await readIssues()).at(-1)?.sections.map((s) => s.key) ?? [];
const issue = await fetchIssue(client, { max, keep, log: console.log });
const dir = new URL('../data/issues/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL(`${issue.week}.json`, dir), JSON.stringify(issue));
console.log(`${issue.week}호: 업종 ${issue.sections.length}개, 읽기 ${client.calls()}회`);

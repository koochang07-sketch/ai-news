// 저장된 호를 새것부터 읽고, 위키백과 조회수가 있으면 업종에 붙인다.
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';

const data = new URL('../data/', import.meta.url);
const json = async (url) => JSON.parse(await readFile(url, 'utf8'));

export async function readIssues({ sample = false } = {}) {
  const dir = new URL(sample ? 'sample/' : 'issues/', data);
  const names = existsSync(dir) ? (await readdir(dir)).filter((f) => f.endsWith('.json')).sort().reverse() : [];
  return Promise.all(names.map(async (name) => {
    const issue = await json(new URL(name, dir));
    const file = new URL(`wiki/${issue.week}.json`, data);
    if (sample || !existsSync(file)) return issue;
    const { from, to, sections } = await json(file);
    for (const s of issue.sections) if (sections[s.key]) s.wiki = { from, to, rows: sections[s.key] };
    return issue;
  }));
}

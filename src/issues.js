// 저장된 호를 새것부터 읽고, 위키백과 조회수와 질문별 답변이 있으면 업종에 붙인다.
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';

const data = new URL('../data/', import.meta.url);
const json = async (url) => JSON.parse(await readFile(url, 'utf8'));

export async function readIssues({ sample = false } = {}) {
  const dir = new URL(sample ? 'sample/' : 'issues/', data);
  const names = existsSync(dir) ? (await readdir(dir)).filter((f) => f.endsWith('.json')).sort().reverse() : [];
  return Promise.all(names.map(async (name) => {
    const issue = await json(new URL(name, dir));
    if (sample) return issue;
    const wiki = new URL(`wiki/${issue.week}.json`, data);
    if (existsSync(wiki)) {
      const { from, to, sections } = await json(wiki);
      for (const s of issue.sections) if (sections[s.key]) s.wiki = { from, to, rows: sections[s.key] };
    }
    const asked = new URL(`questions/${issue.week}.json`, data);
    if (existsSync(asked)) {
      const { sections } = await json(asked);
      for (const s of issue.sections) s.asked = sections[s.key] ?? [];
    }
    return issue;
  }));
}

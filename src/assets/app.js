const KEY = 'my-section';
const load = (key = KEY) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (v, key = KEY) => { try { v ? localStorage.setItem(key, JSON.stringify(v)) : localStorage.removeItem(key); return true; } catch { return false; } };

// 업종·브랜드 찾기
const find = document.querySelector('#find');
if (find) {
  const items = [...document.querySelectorAll('[data-list] li')];
  const none = document.querySelector('[data-none]');
  find.addEventListener('input', () => {
    const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const li of items) {
      li.hidden = !words.every((w) => li.dataset.text.includes(w));
      if (!li.hidden) shown++;
    }
    none.hidden = shown > 0;
  });
}

// 내 업종을 1면 맨 위에
const box = document.querySelector('[data-mine]');
const mine = load();
if (box && mine) {
  const li = [...document.querySelectorAll('[data-list] li')].find((x) => x.dataset.key === mine.key);
  if (li) {
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = li.querySelector('a').href;
    a.textContent = `내 업종 ${mine.name}, 이번 주 ${li.querySelector('.first').textContent}`;
    p.append(a);
    box.append(p);
  } else {
    const p = document.createElement('p');
    p.textContent = `내 업종 ${mine.name}: 이번 호에는 없습니다. 맨 아래 지난 호에서 볼 수 있습니다.`;
    box.append(p);
  }
  box.hidden = false;
}

const pin = document.querySelector('[data-pin]');
if (pin) {
  const store = pin.dataset.store ?? KEY;
  const what = pin.dataset.what ?? '내 업종';
  const paint = () => {
    const on = load(store)?.key === pin.dataset.pin;
    pin.setAttribute('aria-pressed', on);
    pin.textContent = on ? `${what}으로 두었습니다`.replace('브랜드으로', '브랜드로') : `${what}으로 두기`.replace('브랜드으로', '브랜드로');
  };
  pin.addEventListener('click', () => {
    const on = load(store)?.key === pin.dataset.pin;
    if (save(on ? null : { key: pin.dataset.pin, name: pin.dataset.name }, store)) paint();
    else pin.textContent = '이 브라우저에는 저장할 수 없습니다';
  });
  paint();
}

const share = document.querySelector('[data-share]');
if (share) {
  share.addEventListener('click', async () => {
    const text = share.dataset.share;
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: document.title, text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        share.textContent = '문구와 주소를 복사했습니다';
      }
    } catch (e) {
      if (e.name !== 'AbortError') share.textContent = '복사하지 못했습니다. 주소창의 주소를 복사해 주세요';
    }
  });
}

// 브랜드 찾기. 띄어쓰기와 대소문자는 무시한다.
const plain = (t) => t.toLowerCase().replace(/\s+/g, '');
const el = (tag, text, attrs = {}) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};
const was = ([, rank, before], compared) => {
  if (!compared) return `${rank}위`;
  if (before == null) return `${rank}위, 지난주에는 없던 이름`;
  return before === rank ? `${rank}위, 지난주와 같음` : `${rank}위, 지난주 ${before}위`;
};
// 순위 자료에 영문으로만 있는 이름을 한글로 적어도 찾는다.
const hangul = {
  챗지피티: 'chatgpt', 지피티: 'gpt', 챗: 'chat', 클로드: 'claude', 제미나이: 'gemini', 코파일럿: 'copilot', 퍼플렉시티: 'perplexity', 딥시크: 'deepseek',
  노션: 'notion', 슬랙: 'slack', 지라: 'jira', 줌: 'zoom', 미로: 'miro', 피그잼: 'figjam', 포토샵: 'photoshop', 일러스트레이터: 'illustrator', 어도비: 'adobe', 미리캔버스: 'miricanvas',
  구글: 'google', 유튜브: 'youtube', 스포티파이: 'spotify', 티빙: 'tving', 웨이브: 'wavve', 애플: 'apple', 맥북: 'macbook', 삼성: 'samsung', 갤럭시: 'galaxy', 다이슨: 'dyson',
  샤넬: 'chanel', 구찌: 'gucci', 디올: 'dior', 에르메스: 'hermès', 버버리: 'burberry', 파타고니아: 'patagonia', 살로몬: 'salomon', 아크테릭스: "arc'teryx", 크림: 'kream',
  틴더: 'tinder', 로블록스: 'roblox', 원신: 'genshin', 스트라바: 'strava', 세타필: 'cetaphil', 에스트라: 'aestura', 하이네켄: 'heineken', 기네스: 'guinness', 벤츠: 'mercedes-benz', 렉서스: 'lexus',
  트립닷컴: 'trip.com', 익스피디아: 'expedia', 원티드: 'wanted', 네이버페이: 'naverpay', 에스파: 'aespa', 트와이스: 'twice', 제니: 'jennie', 리사: 'lisa',
};
const spelled = (q) => Object.entries(hangul).reduce((t, [ko, en]) => t.replaceAll(ko, en), q);
const search = (brands, text) => {
  const q = plain(text);
  const terms = [...new Set([q, spelled(q)])];
  const same = brands.filter(([n]) => terms.includes(plain(n)));
  return same.length ? same : brands.filter(([n]) => terms.some((t) => plain(n).includes(t)));
};

// 1면: 모든 업종에서 찾는다.
const ask = document.querySelector('[data-ask]');
if (ask) {
  const input = ask.querySelector('input');
  const answer = ask.querySelector('[data-answer]');
  let file;
  const root = ask.dataset.root;
  const read = async () => (file ??= await fetch(`${ask.dataset.ask}brands.json`, { signal: AbortSignal.timeout(10000) }).then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }));

  // 내 브랜드를 1면 맨 위에
  const brand = load('my-brand');
  if (brand && box) {
    read().catch(() => []).then((list) => {
      const at = list.flatMap((s) => s.brands.filter((b) => b[3] === brand.key).map((b) => `${s.name} ${was(b, s.compared)}`));
      const p = el('p');
      p.append(el('a', `내 브랜드 ${brand.name}${at.length ? `, ${at.join(' / ')}` : file ? ', 이번 주 30위 안에 없음' : ' 지면 보기'}`, { href: `${root}brand/${encodeURIComponent(brand.key)}/` }));
      box.prepend(p);
      box.hidden = false;
    });
  }
  for (const b of ask.querySelectorAll('[data-try]')) b.addEventListener('click', () => {
    input.value = b.dataset.try;
    ask.requestSubmit();
  });
  ask.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return answer.replaceChildren(el('p', '브랜드 이름을 적어 주세요.'));
    answer.replaceChildren(el('p', '이번 호에서 찾고 있습니다.'));
    try {
      await read();
    } catch {
      return answer.replaceChildren(el('p', '순위 파일을 읽지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'));
    }
    const hits = file.flatMap((s) => search(s.brands, text).map((b) => ({ s, b }))).sort((x, y) => x.b[1] - y.b[1]);
    if (!hits.length) {
      const p = el('p', `'${text}': 이번 호 업종 ${file.length}개의 30위 안에 없습니다. `);
      p.append(el('a', '우리 업종 지면을 골라', { href: '#index-title' }), ' AI가 어떤 사이트를 읽는지 확인해 보세요.');
      return answer.replaceChildren(p);
    }
    const ul = el('ul');
    for (const { s, b } of hits.slice(0, 8)) {
      const li = el('li');
      li.append(el('a', `${b[0]}, ${s.name}`, { href: b[3] ? `${root}brand/${encodeURIComponent(b[3])}/` : `${ask.dataset.ask}${encodeURIComponent(s.key)}/?brand=${encodeURIComponent(b[0])}` }), ` ${was(b, s.compared)}`);
      ul.append(li);
    }
    answer.replaceChildren(ul);
    if (hits.length > 8) answer.append(el('p', `이름이 비슷한 브랜드가 ${hits.length - 8}개 더 있습니다. 이름을 더 길게 적어 주세요.`));
  });
}

// 업종 지면: 순위와 확인할 사이트를 보여 주고, 할 일을 복사하게 한다.
const form = document.querySelector('[data-check]');
if (form) {
  const data = JSON.parse(form.querySelector('script').textContent);
  const input = form.querySelector('input');
  const answer = form.querySelector('[data-answer]');
  const show = () => {
    const text = input.value.trim();
    if (!text) return answer.replaceChildren(el('p', '브랜드 이름을 적어 주세요.'));
    const hit = search(data.brands, text)[0];
    const name = hit?.[0] ?? text;
    const state = hit ? `${name}: ${data.section} ${was(hit, data.compared)}.` : `${name}: 이번 호 ${data.section} 30위 안에 없습니다.`;
    answer.replaceChildren(el('p', state));
    if (hit?.[3]) {
      const p = el('p');
      p.append(el('a', `${name} 지면에서 AI별 답변 수와 주마다의 순위 보기`, { href: `${data.root}brand/${encodeURIComponent(hit[3])}/` }));
      answer.append(p);
    }
    if (!data.sites.length) return answer.append(el('p', '이 업종에서는 AI가 인용한 사이트가 없습니다.'));
    answer.append(el('p', `AI가 이 업종에서 많이 인용한 사이트입니다. 눌러서 ${name} 이야기가 있는지 확인하세요.`));
    const ol = el('ol');
    const links = data.sites.map(([site, n]) => {
      const href = `https://www.google.com/search?q=${encodeURIComponent(`site:${site} ${name}`)}`;
      const li = el('li');
      li.append(el('a', site, { href, target: '_blank', rel: 'noopener' }), ` 답변 ${n}건`);
      ol.append(li);
      return `- ${site}: ${href}`;
    });
    const copy = el('button', '할 일 복사', { type: 'button' });
    copy.addEventListener('click', async () => {
      const memo = [state, '확인할 사이트', ...links, '빠진 곳에는 정확한 소개를 올리거나 고쳐 달라고 요청하기', `출처: GenRank.com, ${location.href}`].join('\n');
      try {
        await navigator.clipboard.writeText(memo);
        copy.textContent = '복사했습니다';
      } catch {
        copy.textContent = '복사하지 못했습니다. 위 목록을 직접 복사해 주세요';
      }
    });
    answer.append(ol, copy);
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    show();
  });
  const asked = new URLSearchParams(location.search).get('brand');
  if (asked) {
    input.value = asked;
    show();
  }
}

// 브랜드 지면: 확인한 사이트를 표시해 두고 빠진 곳만 복사한다. 표시는 그 주 자료에만 남는다.
const todo = document.querySelector('[data-todo]');
if (todo) {
  const key = `todo ${todo.dataset.todo}`;
  const boxes = [...todo.querySelectorAll('input')];
  const left = todo.querySelector('[data-left]');
  const copy = todo.querySelector('[data-copy]');
  const saved = load(key) ?? [];
  for (const b of boxes) b.checked = saved.includes(b.value);
  const missing = () => boxes.filter((b) => !b.checked);
  const paint = () => {
    const n = missing().length;
    left.textContent = n ? `${boxes.length}곳 가운데 ${n}곳이 남았습니다.` : '모두 확인했습니다. 다음 주 새 호에서 목록이 바뀔 수 있습니다.';
    copy.textContent = '빠진 곳만 복사';
    copy.disabled = !n;
  };
  todo.addEventListener('change', () => {
    save(boxes.filter((b) => b.checked).map((b) => b.value), key);
    paint();
  });
  copy.addEventListener('click', async () => {
    const lines = missing().map((b) => `- ${b.value}: ${b.closest('li').querySelector('a').href}`);
    try {
      await navigator.clipboard.writeText([todo.dataset.title, '소개를 올리거나 고칠 곳', ...lines, location.href].join('\n'));
      copy.textContent = '복사했습니다';
    } catch {
      copy.textContent = '복사하지 못했습니다. 위 목록을 직접 복사해 주세요';
    }
  });
  paint();
}

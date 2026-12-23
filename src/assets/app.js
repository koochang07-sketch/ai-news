const KEY = 'my-section';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); return true; } catch { return false; } };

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
    a.textContent = `내 업종 ${mine.name}, 이번 호 ${li.querySelector('.first').textContent}`;
    p.append(a);
    box.append(p);
    box.hidden = false;
  }
}

const pin = document.querySelector('[data-pin]');
if (pin) {
  const paint = () => {
    const on = load()?.key === pin.dataset.pin;
    pin.setAttribute('aria-pressed', on);
    pin.textContent = on ? '내 업종으로 두었습니다' : '내 업종으로 두기';
  };
  pin.addEventListener('click', () => {
    const on = load()?.key === pin.dataset.pin;
    if (save(on ? null : { key: pin.dataset.pin, name: pin.dataset.name })) paint();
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
  if (before == null) return `${rank}위, 지난 호에는 없던 이름`;
  return before === rank ? `${rank}위, 지난 호와 같음` : `${rank}위, 지난 호 ${before}위`;
};
const search = (brands, text) => {
  const q = plain(text);
  const same = brands.filter(([n]) => plain(n) === q);
  return same.length ? same : brands.filter(([n]) => plain(n).includes(q));
};

// 1면: 모든 업종에서 찾는다.
const ask = document.querySelector('[data-ask]');
if (ask) {
  const input = ask.querySelector('input');
  const answer = ask.querySelector('[data-answer]');
  let file;
  ask.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return answer.replaceChildren(el('p', '브랜드 이름을 적어 주세요.'));
    answer.replaceChildren(el('p', '이번 호에서 찾고 있습니다.'));
    try {
      file ??= await fetch(`${ask.dataset.ask}brands.json`, { signal: AbortSignal.timeout(10000) }).then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
    } catch {
      return answer.replaceChildren(el('p', '순위 파일을 읽지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'));
    }
    const hits = file.flatMap((s) => search(s.brands, text).map((b) => ({ s, b }))).sort((x, y) => x.b[1] - y.b[1]);
    if (!hits.length) {
      const p = el('p', `이번 호 업종 ${file.length}개의 30위 안에 '${text}'은(는) 없습니다. `);
      p.append(el('a', '우리 업종 지면을 골라', { href: '#index-title' }), ' AI가 어떤 사이트를 읽는지 확인해 보세요.');
      return answer.replaceChildren(p);
    }
    const ul = el('ul');
    for (const { s, b } of hits.slice(0, 8)) {
      const li = el('li');
      li.append(el('a', `${b[0]}, ${s.name}`, { href: `${ask.dataset.ask}${encodeURIComponent(s.key)}/?brand=${encodeURIComponent(b[0])}` }), ` ${was(b, s.compared)}`);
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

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

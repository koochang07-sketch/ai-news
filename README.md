# AI 추천 신문

이번 주 AI들이 추천을 바꾼 브랜드를 신문 한 부로 읽습니다.

**누가 언제 쓰나:** 작은 브랜드의 마케팅 담당자와 업종 기사를 쓰는 사람이 월요일 아침에 봅니다. 순위표를 하나씩 열어 비교하지 않아도, 내 업종에서 1위가 바뀌었는지, 누가 사라졌는지, AI들이 어느 사이트를 읽고 답했는지를 제목만 보고 알 수 있습니다.

출처: [GenRank.com](https://www.genrank.com/ko-kr). AI 답변에 이름이 나온 정도이며 품질이나 판매 순위가 아닙니다.

신문: https://koochang07-sketch.github.io/ai-news/ · 시연 영상: https://koochang07-sketch.github.io/ai-news/demo/

## 하는 일

- 업종 48개의 이번 주와 지난주 순위를 비교해 기사로 만듭니다. 1위 교체, 급상승, 100위 밖으로 사라진 이름, AI들의 만장일치와 의견 차이, 가장 많이 인용된 사이트.
- 업종마다 지면 한 쪽: 순위와 변화, AI별로 가장 많이 언급한 브랜드, 인용 사이트.
- 내 업종을 정해 두면 1면 맨 위에 나옵니다. 이 설정은 그 브라우저에만 저장됩니다.
- 매주 새 호를 내고 지난 호를 그대로 남깁니다. 지면마다 주소가 있어 검색과 공유가 됩니다.

## 만드는 방법

`GenRank API v2 → data/issues/날짜.json → 정적 HTML`

| 읽는 곳 | 쓰는 곳 |
|---|---|
| `/categories` | 실을 업종 고르기 |
| `/categories/{key}/rankings` (이번 주, 지난주) | 1위 교체, 급상승, 사라진 이름 |
| `/categories/{key}/matrix` | AI별로 가장 많이 언급한 브랜드, 만장일치와 의견 차이 |
| `/categories/{key}/citations` | AI가 읽은 곳 |

- 한 호에 약 193번 읽습니다(업종 48개). 분당 25번을 넘지 않습니다. `MAX_SECTIONS`로 업종 수를 줄일 수 있습니다.
- 기사 문장은 정해진 틀에 측정값을 넣어 만듭니다. AI가 문장을 지어내지 않습니다.
- 측정 방법 버전이 바뀐 주에는 순위 변화를 쓰지 않습니다.
- 읽지 못한 업종은 빼고 나머지로 냅니다. 전부 실패하면 지난 호가 그대로 남습니다.
- API 키는 GitHub Actions의 비밀 값으로만 쓰고, 저장소와 화면에는 없습니다.

## 돌려 보기

외부 패키지가 없습니다. Node 20 이상이면 됩니다.

```sh
npm test
npm run sample && npm run build -- --sample   # 키 없이, 지어낸 예시 자료로
GENRANK_API_KEY=... npm run fetch && SITE_URL=https://주소 npm run build
npm run cards   # 공유 이미지. 크롬이 필요하다 (CHROME=실행 파일 경로)
```

## 사용한 AI 도구

기획, 코드, 테스트, 화면 디자인에 Claude(Claude Code)를 썼습니다. 신문의 기사 문장에는 AI를 쓰지 않습니다.

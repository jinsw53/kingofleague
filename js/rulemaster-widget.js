/*!
 * 룰 마스터 위젯 — 고객사 사이트에 넣는 게임 규칙 보기 + 상황 질문 창
 *
 * 넣는 법
 *   <div id="rule-master"></div>
 *   <script src="rulemaster-widget.js"></script>
 *   <script>
 *     RuleMaster.mount("#rule-master", {
 *       api: "https://<프로젝트>.supabase.co/functions/v1/rulemaster-api",
 *       gameId: "<룰 마스터 게임 ID>",          // 또는 externalGameId: "<고객사 게임 ID>"
 *       expansionIds: [],                       // 또는 externalExpansionIds: [...]
 *       // 인증은 둘 중 하나
 *       getToken: async () => (await fetch("/my-server/rulemaster-token")).json().then(r => r.token), // 회원
 *       widgetKey: "rmw_...",                   // 비회원 (고객사 허용 도메인에서만)
 *     });
 *   </script>
 *
 * 옵션: lang("ko"|"en"), brand(머리글 이름), accent(강조색), startTab("setup" 등), onAnswer(콜백)
 *       expansionPicker(false 면 이용자용 확장 칩을 숨김. 기본은 보임, 고른 확장은 브라우저에 기억)
 *       wikiEdit(false 면 "고치기" 버튼을 숨김. 회원 토큰 없이 쓰는 사이트에서는 고치기가 "고치는 사이트"로 가는 링크가 됨)
 * 회원 토큰은 고객사 서버가 비밀 키로 POST /v1/widget-token 을 불러 받는다(비밀 키를 브라우저에 두지 말 것).
 */
(function (global) {
  "use strict";

  var SECTIONS = [
    { key: "setup", ko: "게임 준비", en: "Setup" },
    { key: "how_to_play", ko: "게임 방법", en: "How to play" },
    { key: "clarification", ko: "헷갈리는 규칙", en: "Clarifications" },
    { key: "game_info", ko: "게임 정보", en: "Tips & info" },
  ];
  // 헷갈리는 규칙의 분류. 카드 태그가 어느 낱말에 걸리는지로 정한다 (비기면 뒤쪽 분류)
  var FAQ_KINDS = [
    { ko: "행동·카드", en: "Actions", re: /행동|카드|능력|임무|권능|특전|아이템|지도자|동료|캐릭터|기술|연구$|이벤트|사건|태그|효과|근로자|요원|첩자|의제|계약|하우스|이동불가|낚아채기|협회|동물|대학|정찰|판매|기업|정부|주도권|속임수|속공|다한|잊기|반복|전략|정치|특수|사치품|1인|솔로|변형/ },
    { ko: "전투·위협", en: "Conflict", re: /전투|공격|피해|병력|사상자|포위|후퇴|침공|방패|반격|명중|전쟁|군사|쿠데타|재정렬|사거리|치유|상처|상태|몬스터|초점|함정|범위공격|원거리|밀기|강제이동|포획|초레이저|전술|침략|약탈|방어|유리불리|전염|발병|돌연변이|공황|박멸|사냥|타락|나즈굴|모래벌레|두배보상|데프콘|핵전쟁|우주포|탈진|황폐|시위|파업|시야|소환|대상|퇴치|파괴/ },
    { ko: "배치·이동", en: "Placement", re: /배치|건설|짓기|타일|녹지|도시|해양|인접|이웃|사육장|지도|네트워크|연결|이동|영토|거점|보드칸|칸$|수송|웜홀|광산|도달|테라포밍$|위성|매점|탐험|연구소|직항|전세기|통제|장애물|험지|지형|점프|문$|문열기|순간이동|존재|해안|행성|이상지대|메카톨|철도$|건물|불가사의|업그레이드|기지|부착|기업설립|격전지|영향력$|안내자|가이아포머|가이아프로젝트|활성화|비행|도약|벽/ },
    { ko: "라운드·자원", en: "Rounds", re: /라운드|세대|세팅|준비|휴식|수입|생산|자원|돈|비용|대출|단계|순서|차례|시대|패스|에너지|파워|충전|시장|석탄|철$|맥주|메가크레딧|강철|티타늄|교역|교환|할인|스파이스|설득력|금화|손한도|손제한|성장|시간흐름|정비|자금|인구|음식|행복|부패|혁명|저장|임금|세금|재정|법안|정책|선거|즉시투표|헤드라인|사냥배정|행동주사위|카드줄|X토큰|큐아이씨|원소|턴/ },
    { ko: "점수·끝", en: "Scoring", re: /점수|승점|동점|동률|게임끝|게임종료|종료|승리|패배|최종|목표|업적|기업상|TR$|분쟁보상|영향력$|동맹|보전|매력|탈락|실패|시나리오끝|번영도|지지도|경험치|평판|연맹|문화|기권/ },
  ];
  function faqKind(c) {
    var v = FAQ_KINDS.map(function (k) { return (c.tags || []).reduce(function (m, t, i) { return m + (k.re.test(t) ? (i ? 1 : 1.1) : 0); }, 0); });
    var m = Math.max.apply(null, v), q = String(c.question).replace(/\s/g, ""), i;
    if (m) return v.lastIndexOf(m);
    for (i = FAQ_KINDS.length - 1; i > 0; i--) if (FAQ_KINDS[i].re.test(q)) return i;
    return 0;
  }
  var TXT = {
    ko: {
      all: "전체", askPh: "이럴 땐 어떻게 돼요? 예) ", prev: "이전", next: "다음", close: "닫기", bigger: "크게", smaller: "작게",
      players: "인원수", nPlayers: "인", whole: "전체 보기", start: "게임 시작", tableAlt: "준비가 끝난 테이블", pinHint: "내 테이블과 맞춰 보고, 번호를 눌러 보세요.",
      pinSome: "{a}곳 중 {n}곳을 확인했어요.", pinAll: "모두 확인했어요.", howto: "준비 방법 자세히", howtoRule: "규칙 자세히", parts: "구성물 크게 보기", part: "구성물", rulesQa: "연관 규칙·Q&A", spec: "구성물 스펙", srcTab: "출처", ruleCh: "연관 규칙", qna: "헷갈리는 질문", tagsT: "태그", full: "전체 화면", nParts: "구성물 {n}개", nRules: "규칙 {n}", srcOf: "이 구성물의 규칙과 답을 확인한 자료예요.",
      kCard: "카드", kBoard: "보드", kToken: "토큰·타일", myTurn: "내 차례 해 보기", gameEnd: "게임 끝과 점수", allRules: "규칙 하나씩", reset: "처음 배열로", again: "처음부터", other: "다른 행동 고르기", next: "다음", doIt: "이 행동 하기", who: "누구로 해 볼지", tapSpot: "빛나는 곳을 누르거나, 말을 끌어다 놓으세요.", tapNext: "빛나는 곳을 누르면 바로 합니다.", short: "{k} {n} 모자람", cantNow: "지금은 할 수 없음", confusing: "헷갈리는 상황",
      noMatch: "맞는 답이 아직 없어요.", noMatch2: "질문하기를 누르면 규칙을 찾아 바로 답해 드려요.",
      partAsk: "이 구성물에 대해 물어보세요", partIn: "그림 속 번호", partMine: "내 질문", partFull: "답 전체 보기", ask: "질문하기", placeholder: "지금 상황을 적어 물어보세요. 예) 온도가 최대인데 온도 카드를 낼 수 있나요?",
      empty: "아직 정리된 내용이 없습니다.", loading: "불러오는 중…", thinking: "규칙을 찾아보는 중…",
      helpful: "도움 됐어요", wrong: "틀렸어요", sendFix: "보내기", fixPh: "어디가 틀렸는지 알려 주세요 (선택)",
      thanks: "고맙습니다. 확인 후 반영할게요.", already: "이미 보내 주셨어요.", busy: "AI 가 잠시 바쁩니다. 조금 뒤 다시 물어봐 주세요. (횟수는 차감되지 않았어요)",
      limit: "오늘 새 질문 횟수를 다 썼어요. 이미 답이 있는 질문은 계속 볼 수 있어요.", fail: "답을 받지 못했어요. 잠시 뒤 다시 해 주세요.",
      opinion: "참고 의견", verified: "검수된 답", cached: "저장된 답", fresh: "새 답", left: "오늘 남은 새 질문",
      noGround: "규칙만으로 판정하기 어려운 질문이에요.", source: "근거", loginFb: "로그인하면 제보할 수 있어요.",
      edit: "✎ 고치기", editAway: "로그인하고 고치는 곳으로 이동해요 (새 창)", hist: "고친 기록", save: "저장", cancel: "취소", titlePh: "제목", notePh: "고친 이유 (선택)",
      editHint: "저장하면 바로 모두에게 보이고, 누가 언제 고쳤는지 기록이 남아요. 고친 글은 룰 마스터에 실려 함께 씁니다.",
      locked: "운영자가 잠근 글이라 고칠 수 없어요.", editLimit: "오늘 고칠 수 있는 횟수를 다 썼어요.", saved: "고쳤어요.",
      noHist: "아직 고친 기록이 없어요.", edited: "이용자가 고침", before: "고치기 전", revert: "되돌림",
      verdict: "판정", cardNo: "헷갈리기 쉬운 규칙 #", draft: "AI 임시 답 · 검수 전", caution: "주의", order: "처리 순서",
      differs: "확장에 따라 달라요", base: "본판", withExp: "{x} 사용 시", rule: "{x} 규칙", report: "오답 제보하기",
      fbBtn: "의견 보내기", fbHere: "지금 보는 곳", fbMark: "이상한 곳을 화면에서 누르면 표시돼요. 안 해도 괜찮아요.", fbMarked: "표시했어요. 다른 곳을 누르면 옮겨져요.", fbPh: "하고 싶은 말 (안 써도 돼요)", fbSend: "이대로 보내기", fbSafe: "보던 화면과 방금 누른 순서가 함께 가요. 이름이나 연락처는 보내지 않아요.", fbDone: "고마워요. 보던 화면 그대로 전달했어요.", fbFail: "보내지 못했어요. 잠시 뒤 다시 눌러 주세요.", fbMany: "오늘 보낼 수 있는 의견을 다 보냈어요.",
      fbKinds: { rule: "규칙이 틀려요", image: "그림이 이상해요", hard: "이해가 안 돼요", broken: "잘 안 눌려요", idea: "이랬으면 좋겠어요" },
      reportPh: "어디가 틀렸는지 알려 주세요 (선택)", reported: "제보 고마워요. 확인할게요.", related: "관련 질문",
      popular: "자주 묻는 질문", ruleSee: "{x} 규칙 보기", board: "공략게시판", write: "공략 쓰기", newest: "최신순", liked: "인기순", viewed: "조회순", likes: "추천", comments: "댓글", views: "조회", notice: "공지",
      noPosts: "아직 이 게임의 공략글이 없어요.", noPosts2: "이 게임을 골라 쓴 글이 여기에 모입니다.", postFail: "글을 불러오지 못했어요.", primer: "처음 하는 사람에게", autoOn: "질문에 맞춰 자동으로 켰어요", noCards: "아직 정리된 판정 카드가 없어요.",
    },
    en: {
      all: "All", askPh: "What happens when…? e.g. ", prev: "Previous", next: "Next", close: "Close", bigger: "Zoom in", smaller: "Zoom out",
      players: "Players", nPlayers: "P", whole: "Whole table", start: "Start playing", tableAlt: "Finished setup", pinHint: "Compare with your table and tap a number.",
      pinSome: "{n} of {a} checked.", pinAll: "All checked.", howto: "Full setup", howtoRule: "Full rule", parts: "View component", part: "Component", rulesQa: "Rules & Q&A", spec: "Specs", srcTab: "Sources", ruleCh: "Related rules", qna: "Q&A", tagsT: "Tags", full: "Full screen", nParts: "{n} components", nRules: "{n} rules", srcOf: "Where these rules and answers come from.",
      kCard: "Cards", kBoard: "Boards", kToken: "Tokens & tiles", myTurn: "Try a turn", gameEnd: "Game end & scoring", allRules: "All rules", reset: "Reset", again: "Start over", other: "Pick another action", next: "Next", doIt: "Do this", tapSpot: "Tap a glowing spot, or drag the piece onto it.", tapNext: "Tap the glowing spot to do it.", short: "{n} {k} short", confusing: "Often confused",
      noMatch: "No saved ruling yet.", noMatch2: "Press Ask to get an answer from the rules.",
      partAsk: "Ask about this component", partIn: "Numbers in the picture", partMine: "My questions", partFull: "See the full answer", ask: "Ask", placeholder: "Describe the situation. e.g. Can I play a temperature card when it is maxed?",
      empty: "Nothing here yet.", loading: "Loading…", thinking: "Checking the rules…",
      helpful: "Helpful", wrong: "Wrong", sendFix: "Send", fixPh: "What is wrong? (optional)",
      thanks: "Thanks. We will review it.", already: "Already sent.", busy: "The AI is busy. Please try again shortly. (Not counted)",
      limit: "You have used today's new questions. Saved answers still work.", fail: "Could not get an answer. Please try again.",
      opinion: "Opinion", verified: "Verified", cached: "Saved answer", fresh: "New answer", left: "New questions left today",
      noGround: "The rules alone cannot settle this.", source: "Source", loginFb: "Log in to send feedback.",
      edit: "✎ Edit", editAway: "Sign in to edit (opens a new tab)", hist: "History", save: "Save", cancel: "Cancel", titlePh: "Title", notePh: "Reason (optional)",
      editHint: "Your edit is shown to everyone right away and recorded in the history.",
      locked: "This page is locked by the admin.", editLimit: "You have used today's edits.", saved: "Saved.",
      noHist: "No edits yet.", edited: "Edited by users", before: "Before", revert: "Revert",
      verdict: "Ruling", cardNo: "Clarification #", draft: "AI draft answer · not reviewed", caution: "Note", order: "Steps",
popular: "Popular", ruleSee: "Rule: {x}", board: "Guides", write: "Write a guide", newest: "Newest", liked: "Most liked", viewed: "Most viewed", likes: "Likes", comments: "Comments", views: "Views", notice: "Notice",
      noPosts: "No guides for this game yet.", noPosts2: "Posts tagged with this game appear here.", postFail: "Could not load posts.", primer: "New to the game?",       differs: "Depends on expansions", base: "Base game", withExp: "With {x}", rule: "{x} rule", fbBtn: "Feedback", fbHere: "You are looking at", fbMark: "Tap the spot that looks wrong (optional).", fbMarked: "Marked. Tap elsewhere to move it.", fbPh: "Anything to add? (optional)", fbSend: "Send as is", fbSafe: "Your current screen and last taps are included. No name or contact.", fbDone: "Thanks. We got your screen as it is.", fbFail: "Could not send. Please try again.", fbMany: "You have reached today's limit.",
      fbKinds: { rule: "Rule is wrong", image: "Picture is off", hard: "Hard to follow", broken: "Does not respond", idea: "Suggestion" },
      report: "Report a mistake",
      reportPh: "What is wrong? (optional)", reported: "Thanks. We will check it.", related: "Related",
      autoOn: "Turned on for your question", noCards: "No ruling cards yet.",
    },
  };

  var CSS = [
    ":host{all:initial;display:block;--rm-accent:#3b6fd8;--rm-bg:#fff;--rm-fg:#1d2330;--rm-muted:#667085;--rm-line:#e4e7ec;--rm-soft:#f5f7fb;--rm-warn:#9a6700;--rm-warn-bg:#fff8e6;--rm-ok:#1d8a4e;--rm-no:#c0362c;--rm-hi:#f5b400;--rm-felt:#1b474b;--rm-pop:#fff;--rm-pin:#6d3be0;--rm-onacc:#fff;",
    "font-family:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Noto Sans KR','Segoe UI',sans-serif;font-size:16px;line-height:1.55;color:var(--rm-fg)}",
    "@media (prefers-color-scheme:dark){:host(:not([data-theme=light])){--rm-bg:#171a21;--rm-fg:#e8eaf0;--rm-muted:#98a2b3;--rm-line:#2c313c;--rm-soft:#1f232c;--rm-warn:#f5c451;--rm-warn-bg:#2b2616;--rm-ok:#4fd08a;--rm-no:#ff8a80;--rm-pop:#1f242d}}",
    ":host([data-theme=dark]){--rm-bg:#171a21;--rm-fg:#e8eaf0;--rm-muted:#98a2b3;--rm-line:#2c313c;--rm-soft:#1f232c;--rm-warn:#f5c451;--rm-warn-bg:#2b2616;--rm-ok:#4fd08a;--rm-no:#ff8a80;--rm-pop:#1f242d}",
    "*{box-sizing:border-box}",
    ".exp .lab{font-size:12px;color:var(--rm-muted);margin-right:2px}",
    ".exp .chip{border:1px solid var(--rm-line);background:var(--rm-bg);color:var(--rm-muted);border-radius:999px;font:inherit;font-size:12.5px;padding:5px 11px;cursor:pointer;min-height:30px;display:inline-flex;align-items:center;gap:5px}",
    ".exp .chip::before{content:'';width:9px;height:9px;border-radius:3px;border:1.5px solid currentColor;box-sizing:border-box}",
    ".exp .chip[aria-pressed=true]{border-color:var(--rm-accent);color:var(--rm-fg);background:color-mix(in srgb,var(--rm-accent) 12%,var(--rm-bg))}",
    ".exp .chip[aria-pressed=true]::before{background:var(--rm-accent);border-color:var(--rm-accent)}",
    ".exp .chip:disabled{opacity:.6;cursor:progress}",
    ".md{padding:6px 0 0 18px}.md p{margin:0 0 8px}.md ul,.md ol{margin:0 0 8px;padding-left:20px}.md code{background:var(--rm-soft);padding:1px 4px;border-radius:4px;font-size:13px}",
    ".empty,.muted{color:var(--rm-muted);font-size:14px;padding:12px 0}",
    ".ask{border-top:1px solid var(--rm-line);padding:12px 16px 14px;background:var(--rm-soft)}",
    ".row{display:flex;gap:8px;align-items:flex-end}",
    "textarea{flex:1;min-width:0;resize:vertical;min-height:44px;max-height:160px;font:inherit;font-size:14px;color:var(--rm-fg);background:var(--rm-bg);border:1px solid var(--rm-line);border-radius:10px;padding:10px 12px}",
    "textarea:focus{outline:2px solid var(--rm-accent);outline-offset:-1px}",
    "button.go{flex:none;border:0;border-radius:10px;background:var(--rm-accent);color:#fff;font:inherit;font-size:14px;font-weight:600;padding:11px 16px;cursor:pointer;min-height:44px}",
    "button.go:disabled{opacity:.5;cursor:default}",
    ".ans{margin-top:12px;background:var(--rm-bg);border:1px solid var(--rm-line);border-radius:12px;padding:12px 14px}",
    ".ans.opinion{border-color:var(--rm-warn);background:var(--rm-warn-bg)}",
    ".meta{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}",
    ".chip{font-size:11px;border:1px solid var(--rm-line);border-radius:999px;padding:1px 8px;color:var(--rm-muted)}",
    ".chip.v{color:var(--rm-accent);border-color:var(--rm-accent)}",
    ".steps{margin:8px 0 0;padding-left:20px;font-size:14px;color:var(--rm-muted)}",
    ".fb{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center}",
    ".fb button{border:1px solid var(--rm-line);background:var(--rm-bg);color:var(--rm-fg);border-radius:8px;font:inherit;font-size:13px;padding:5px 10px;cursor:pointer}",
    ".fb .note{font-size:12px;color:var(--rm-muted)}",
    ".fix{display:flex;gap:6px;margin-top:8px}.fix textarea{min-height:38px}",
    ".err{margin-top:10px;font-size:14px;color:var(--rm-warn)}",
    ".wiki{margin-top:12px;border-top:1px dashed var(--rm-line);padding-top:10px}",
    ".wiki .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:flex-start;padding:0}",
    ".wiki .bar button,.wiki a.away{border:1px solid var(--rm-line);background:var(--rm-bg);color:var(--rm-fg);border-radius:8px;font:inherit;font-size:13px;padding:5px 10px;cursor:pointer}",
    ".wiki a.away{text-decoration:none;display:inline-block}",
    ".wiki .bar .note,.wiki .hint{font-size:12px;color:var(--rm-muted)}",
    ".wiki form{display:flex;flex-direction:column;gap:6px;margin-top:8px}",
    ".wiki input,.wiki textarea{font:inherit;font-size:14px;color:var(--rm-fg);background:var(--rm-bg);border:1px solid var(--rm-line);border-radius:8px;padding:7px 9px;width:100%;box-sizing:border-box}",
    ".wiki textarea{min-height:140px;resize:vertical;line-height:1.55}",
    ".wiki .row2{display:flex;gap:6px;justify-content:flex-end}",
    ".wiki .row2 button{border:0;border-radius:8px;font:inherit;font-size:13px;padding:7px 14px;cursor:pointer;background:var(--rm-soft);color:var(--rm-fg)}",
    ".wiki .row2 button[type=submit]{background:var(--rm-accent);color:#fff}",
    ".wiki ol.h{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".wiki ol.h li{font-size:12.5px;border:1px solid var(--rm-line);border-radius:8px;padding:6px 9px}",
    ".wiki ol.h .who{color:var(--rm-muted)}",
    ".wiki ol.h details{margin-top:4px}.wiki ol.h pre{white-space:pre-wrap;font:inherit;margin:4px 0 0;color:var(--rm-muted)}",
    ".scene{margin:8px 0 6px;padding:10px;border:1px solid var(--rm-line);border-radius:12px;background:var(--rm-soft)}",
    ".scene svg{display:block;width:100%;height:auto;max-height:640px;font-family:inherit}",
    ".scene svg .hl{animation:rmPulse 1.6s ease-in-out infinite}",
    "@keyframes rmPulse{50%{stroke-opacity:.35}}@media (prefers-reduced-motion:reduce){.scene svg .hl{animation:none}}",
    ".scene .pics{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}",
    ".scene .pic{flex:0 1 128px;display:flex;flex-direction:column;align-items:center;gap:4px;background:var(--rm-bg);border:1px solid var(--rm-line);border-radius:10px;padding:6px}",
    ".scene .pic img{width:100%;height:84px;object-fit:contain}.scene .pic span{font-size:12px;color:var(--rm-muted);text-align:center;line-height:1.3}",
    ".scene figcaption{font-size:14px;margin-top:8px;min-height:1.6em}.scene .sn{color:var(--rm-accent);margin-right:4px}",
    ".snav{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:6px}",
    ".snav>button{border:1px solid var(--rm-line);background:var(--rm-bg);color:var(--rm-fg);border-radius:999px;width:36px;height:36px;font-size:20px;line-height:1;cursor:pointer}",
    ".snav>button:disabled{opacity:.35;cursor:default}",
    ".sdots{display:flex;gap:4px}.sdots .dot{width:10px;height:10px;border-radius:50%;border:0;padding:0;background:var(--rm-line);cursor:pointer}.sdots .dot.on{background:var(--rm-accent);width:22px;border-radius:5px}",
    ".callouts{margin-top:10px;display:grid;gap:10px;border-top:1px dashed var(--rm-line);padding-top:10px}",
    ".co .cot{font-size:12px;font-weight:700;color:var(--rm-muted);margin-bottom:4px}",
    ".co ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:5px 14px}",
    ".co li{display:flex;gap:7px;align-items:flex-start;font-size:13px;line-height:1.45}",
    ".co .cn{flex:none;width:21px;height:21px;border-radius:50%;background:var(--rm-bg);color:var(--rm-fg);border:2px solid var(--rm-fg);font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center}",
    ".co .cd{color:var(--rm-muted)}",
    ".ii{white-space:nowrap}.ii img{height:1.35em;width:auto;vertical-align:-.3em;margin:0 3px 0 1px;border-radius:3px}",
    ".acard{margin-top:12px;background:var(--rm-bg);border:1px solid var(--rm-line);border-radius:14px;overflow:hidden}",
    ".vband{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;font-weight:700;font-size:15.5px;line-height:1.45;color:#fff;background:var(--rm-ok)}",
    ".vband .vi{flex:none;border-radius:999px;background:rgba(255,255,255,.25);padding:1px 10px;font-size:13px;white-space:nowrap;margin-top:1px}",
    ".vband.no{background:var(--rm-no)}.vband.partial{background:#c27c0e}.vband.info{background:var(--rm-accent)}",
    ".acard .ab{padding:10px 14px 12px;display:flex;flex-direction:column;gap:10px}",
    ".acard .am{display:flex;flex-wrap:wrap;gap:6px}",
    ".acard .am span{font-size:11.5px;border:1px solid var(--rm-line);border-radius:999px;padding:1px 9px;color:var(--rm-muted)}",
    ".acard .am .no{color:var(--rm-accent);border-color:var(--rm-accent);font-weight:700}.acard .am .dr{color:var(--rm-warn);border-color:var(--rm-warn);background:var(--rm-warn-bg)}",
    ".acard .aq{font-size:13px;color:var(--rm-muted)}",
    ".acard .tx{font-size:14.5px;line-height:1.65}.acard .tx p{margin:0 0 6px}",
    ".acard .cau{font-size:13.5px;background:var(--rm-warn-bg);color:var(--rm-fg);border-left:3px solid var(--rm-warn);border-radius:6px;padding:7px 10px}",
    ".acard .cau b{color:var(--rm-warn);margin-right:4px}",
    ".acard .fl{background:var(--rm-soft);border:1px solid var(--rm-line);border-radius:12px;padding:10px}",
    ".acard .flt{font-size:12px;font-weight:700;color:var(--rm-muted);margin-bottom:6px}",
    ".acard .fls{display:flex;align-items:stretch;gap:4px;overflow-x:auto;scrollbar-width:thin}",
    ".acard .fs{flex:1 0 92px;max-width:150px;display:flex;flex-direction:column;align-items:center;gap:5px;background:var(--rm-bg);border:1px solid var(--rm-line);border-radius:10px;padding:7px 6px;text-align:center}",
    ".acard .fs img{width:100%;height:64px;object-fit:contain}",
    ".acard .fs .fn{width:26px;height:26px;border-radius:50%;background:var(--rm-accent);color:#fff;font-size:13px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;margin:19px 0}",
    ".acard .fs span{font-size:12px;line-height:1.35}",
    ".acard .fa{flex:none;align-self:center;color:var(--rm-muted);font-size:18px}",
    ".acard .vr{border:1px solid var(--rm-accent);border-radius:12px;overflow:hidden}",
    ".acard .vr .vt{font-size:12px;font-weight:700;color:var(--rm-accent);padding:6px 10px;background:color-mix(in srgb,var(--rm-accent) 10%,var(--rm-bg))}",
    ".acard .vr .vo{padding:8px 10px;border-top:1px solid var(--rm-line);font-size:13.5px}.acard .vr .vo b{display:block;margin-bottom:2px}",
    ".acard .vr .vo .vh{font-weight:600}.acard .vr .vo .vb{color:var(--rm-muted)}",
    ".acard .src{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;border-top:1px dashed var(--rm-line);padding-top:8px;font-size:12.5px;color:var(--rm-muted)}",
    ".acard .src button{border:1px solid var(--rm-line);background:var(--rm-bg);color:var(--rm-fg);border-radius:8px;font:inherit;font-size:12.5px;padding:4px 10px;cursor:pointer}",
    ".acard .rp{display:flex;gap:6px}.acard .rp textarea{min-height:38px}",
    ".acard .rel{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.acard .rel .lab{font-size:12px;color:var(--rm-muted)}",
    ".acard .rel button{border:1px solid var(--rm-line);background:var(--rm-soft);color:var(--rm-fg);border-radius:999px;font:inherit;font-size:12.5px;padding:4px 11px;cursor:pointer;text-align:left}",
    ".acard .rel button:hover{border-color:var(--rm-accent)}",
    ".exp .chip.auto{border-style:dashed;border-color:var(--rm-hi)}.exp .chip.auto::after{content:'자동';font-size:10px;color:var(--rm-warn);margin-left:2px}",
    ".exp .note{font-size:11.5px;color:var(--rm-warn);width:100%}",
    // ─────────────── 화면 틀 (v2: 카드 틀 없이 테이블 그림·목록 중심)
    ".box{background:var(--rm-bg);border-radius:14px;overflow:clip;container-type:inline-size;word-break:keep-all;overflow-wrap:break-word}",
    "button,input,textarea{color:inherit;font:inherit}:focus-visible{outline:2px solid var(--rm-accent);outline-offset:2px}[hidden]{display:none!important}",
    ".head{display:flex;align-items:center;flex-wrap:wrap;gap:0 24px;padding:8px 20px 0}",
    ".fbb{flex:none;margin-left:auto;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--rm-line);background:var(--rm-bg);border-radius:999px;min-height:36px;padding:0 14px;font-size:14px;font-weight:650;white-space:nowrap;cursor:pointer}.fbb:hover,.fbb[aria-expanded=true]{border-color:var(--rm-accent);color:var(--rm-accent)}.fbb svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}.dtop .fbb{margin:0;min-height:36px;background:none;font-size:13.5px}",
    ".fbp{position:fixed;z-index:2147483002;width:348px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;background:var(--rm-bg);color:var(--rm-fg);border:1px solid var(--rm-line);border-radius:14px;box-shadow:0 18px 50px #0005;padding:14px 16px 16px;word-break:keep-all;font-size:14px;line-height:1.5}.fbp[hidden]{display:none}.fbp header{display:flex;align-items:center;justify-content:space-between;margin:-6px -8px 6px 0}.fbp header b{font-size:16px}.fbp header button{border:0;background:none;width:40px;height:40px;font-size:22px;line-height:1;cursor:pointer;color:var(--rm-muted)}",
    ".fbp .at{background:var(--rm-soft);border-radius:10px;padding:9px 12px;margin:0 0 8px}.fbp .at small{display:block;color:var(--rm-muted);font-size:12px}.fbp .at b{font-weight:650}.fbp .mk{margin:0 0 10px;color:var(--rm-muted);font-size:13px}.fbp .mk.on{color:var(--rm-ok);font-weight:650}.fbp .ks{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.fbp .ks button{border:1px solid var(--rm-line);background:none;border-radius:999px;min-height:36px;padding:0 12px;font-size:13.5px;cursor:pointer}.fbp .ks [aria-pressed=true]{background:var(--rm-accent);border-color:var(--rm-accent);color:var(--rm-onacc,#fff)}.fbp textarea{width:100%;box-sizing:border-box;min-height:62px;border:1px solid var(--rm-line);border-radius:10px;background:var(--rm-bg);padding:9px 11px;resize:vertical}.fbp .go{width:100%;margin-top:10px}.fbp .sf{margin:8px 0 0;color:var(--rm-muted);font-size:12px}.fbp .ok{padding:14px 0 6px;font-weight:650;font-size:15px}",
    ".box{position:relative}.box.mking,.box.mking *,.ov.mking .dlg,.ov.mking .dlg *{cursor:crosshair!important}.dlg{position:relative}.fpin{position:absolute;z-index:60;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;border:4px solid #e5322d;box-shadow:0 0 0 3px #fff,0 3px 12px #0007;pointer-events:none;box-sizing:border-box}",
    "@media(max-width:640px){.fbp{left:0!important;right:0!important;top:auto!important;bottom:0;width:auto;max-width:none;max-height:62vh;border-radius:16px 16px 0 0;padding-bottom:22px}}",
    ".title{font-size:21px;line-height:1.3;font-weight:750;letter-spacing:-.02em;margin:6px 0}",
    ".tabs{display:flex;gap:18px;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}",
    ".tab{flex:none;border:0;background:none;padding:0;min-height:46px;color:var(--rm-muted);font-weight:550;cursor:pointer;border-bottom:3px solid transparent;white-space:nowrap}",
    ".tab[aria-selected=true]{color:var(--rm-fg);font-weight:700;border-color:var(--rm-accent)}",
    ".exp{padding:0 20px;font-size:13px;color:var(--rm-muted)}.exp.pick{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 20px 10px}",
    ".lk{border:0;background:none;padding:0;color:var(--rm-accent);font-weight:650;min-height:44px;text-align:left;cursor:pointer}.lk:hover{text-decoration:underline;text-underline-offset:4px}",
    "button.go{border-radius:12px;padding:0 20px;min-height:46px;font-size:15px;font-weight:700;color:var(--rm-onacc)}",
    ".seg{display:flex;background:#081a1ccc;border-radius:12px;padding:4px}.seg button{border:0;background:none;min-height:38px;padding:0 14px;color:#dbe6e5;border-radius:9px;font-weight:600;cursor:pointer}.seg button[aria-pressed=true]{background:#fff;color:#16201f}",
    ".trk{display:inline-flex;background:var(--rm-soft);border-radius:12px;padding:4px;gap:2px}.trk button{border:0;background:none;min-height:38px;padding:0 13px;border-radius:9px;color:var(--rm-muted);font-weight:550;white-space:nowrap;display:flex;align-items:center;gap:7px;cursor:pointer}",
    ".trk button[aria-pressed=true]{background:var(--rm-bg);color:var(--rm-fg);font-weight:700;box-shadow:0 1px 4px #0003}.trk b{font-size:13px;font-weight:650;background:var(--rm-line);border-radius:9px;padding:0 7px;line-height:20px}.trk [aria-pressed=true] b{background:color-mix(in srgb,var(--rm-accent) 15%,var(--rm-bg));color:var(--rm-accent)}",
    ".sx{overflow-x:auto;scrollbar-width:none}.sx::-webkit-scrollbar{display:none}",
    // 테이블
    ".stage{position:relative;height:clamp(440px,58cqw,680px);background:var(--rm-felt);overflow:clip;touch-action:pan-y;user-select:none;-webkit-user-select:none}",
    ".cam{position:absolute;inset:0;transform-origin:0 0;transition:transform .7s cubic-bezier(.3,.75,.2,1)}.cam.drag{transition:none}",
    ".cam>img{position:absolute;display:block;max-width:none;-webkit-mask:linear-gradient(90deg,transparent,#000 3%,#000 97%,transparent),linear-gradient(transparent,#000 4%,#000 96%,transparent);-webkit-mask-composite:source-in;mask-composite:intersect}",
    ".pin{position:absolute;width:44px;height:44px;margin:-22px;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer;transition:transform .7s cubic-bezier(.3,.75,.2,1)}",
    ".pin i{font:700 14px/1 inherit;font-style:normal;font-weight:700;font-size:14px;line-height:1;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#fff;color:#16201f;box-shadow:0 0 0 2px #16201f33,0 3px 8px #0008}",
    ".pin.seen i{background:#cfdad8;color:#40504e}.pin:hover i{transform:scale(1.15)}.pin.on i{background:var(--rm-pin);color:#fff;box-shadow:0 0 0 6px color-mix(in srgb,var(--rm-pin) 35%,transparent),0 3px 8px #0008}.pin:focus-visible{outline-color:#fff;border-radius:50%}.sq .pin i{border-radius:8px}",
    ".hud{position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;gap:10px;pointer-events:none;padding:14px 16px}.hud>*{pointer-events:auto}",
    ".ghost{border:0;background:#081a1ccc;color:#fff;border-radius:12px;padding:0 16px;min-height:46px;font-weight:600;cursor:pointer}",
    ".tip{position:absolute;right:24px;top:50%;transform:translateY(-50%);width:min(350px,43%);max-height:calc(100% - 90px);overflow-y:auto;background:var(--rm-pop);color:var(--rm-fg);border-radius:18px;padding:20px 22px 12px;box-shadow:0 18px 50px #0009;user-select:text;-webkit-user-select:text}",
    ".tip h4{font-size:20px;line-height:1.3;letter-spacing:-.02em;margin:0 34px 8px 0}.tip p{margin:0 0 7px}.tip .md{padding:0}",
    ".x{border:0;background:none;width:44px;height:44px;border-radius:50%;font-size:24px;line-height:1;color:var(--rm-muted);cursor:pointer}.x:hover{background:var(--rm-soft)}.tip .x{position:absolute;right:8px;top:8px}",
    ".tip footer{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding-top:6px;border-top:1px solid var(--rm-line)}.tip footer div{display:flex;flex-wrap:wrap;gap:0 16px}.stp{display:flex;flex:none}.stp button{border:0;background:none;width:42px;height:44px;border-radius:50%;font-size:20px;cursor:pointer}.stp button:hover{background:var(--rm-soft)}",
    ".foot{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 20px 18px}.foot p{margin:0;color:var(--rm-muted);line-height:1.55}.foot p b{color:var(--rm-fg)}.tip .by{background:var(--rm-soft);border-radius:10px;padding:8px 12px;margin:0 0 10px}.tip .by b{margin-right:8px}",
    // 읽기: 왼쪽 목록 + 오른쪽 그림
    ".rd{display:grid;grid-template-columns:minmax(0,230px) minmax(0,1fr);gap:0 28px;padding:20px 20px 28px;scroll-margin-top:12px}",
    ".rl{position:relative;list-style:none;margin:0;padding:0 8px 0 0;max-height:560px;overflow-y:auto;scrollbar-width:thin;align-self:start}.rl button{border:0;background:none;width:100%;text-align:left;cursor:pointer;padding:10px 12px;line-height:1.4;color:var(--rm-muted);border-radius:10px}",
    ".rl button:hover{color:var(--rm-fg)}.rl [aria-current=true]{background:color-mix(in srgb,var(--rm-accent) 12%,var(--rm-bg));color:var(--rm-fg);font-weight:700}.rl small{display:block;font-size:13px;font-weight:400;color:var(--rm-muted)}",
    ".rb h4{font-size:24px;line-height:1.25;letter-spacing:-.025em;margin:0 0 12px}.rb .md{padding:12px 0 0;max-width:68ch}.rb .from{display:block;font-size:13px;color:var(--rm-muted);font-weight:500;letter-spacing:0}",
    ".rb .scene{border:0;border-radius:14px;margin:0;padding:14px}",
    ".gal{margin:0;background:radial-gradient(ellipse at 50% 40%,color-mix(in srgb,var(--rm-felt) 80%,#fff),var(--rm-felt) 75%);border-radius:14px;color:#eef5f4;overflow:hidden}",
    ".gal .big{height:clamp(240px,40cqw,430px);display:grid;place-items:center;padding:22px;position:relative;cursor:zoom-in}.gal .big img{max-width:100%;max-height:100%;min-height:0;object-fit:contain;border-radius:8px;filter:drop-shadow(0 12px 18px #0007)}",
    ".pap img{filter:none!important;border-radius:0!important}",
    ".gal figcaption{background:#0005;padding:12px 18px;display:flex;align-items:center;gap:12px;min-height:58px}.gal figcaption p{margin:0;flex:1;font-weight:600;line-height:1.45}.gal .stp button{color:#fff}.gal .stp button:hover{background:#fff2}.gal .stp button:disabled{opacity:.3;cursor:default}",
    ".gal .th{display:flex;gap:8px;padding:10px 14px;overflow-x:auto;scrollbar-width:none;background:#0003}.gal .th button{border:0;background:none;color:#cfdedc;flex:none;width:96px;padding:5px;border-radius:9px;font-size:13px;line-height:1.3;cursor:pointer}.gal .th span{display:grid;place-items:center;height:50px;margin-bottom:3px}.gal .th img{max-width:100%;max-height:50px;border-radius:4px}.gal .th [aria-pressed=true]{background:#fff2;color:#fff;font-weight:700}",
    ".pn{display:flex;justify-content:space-between;gap:16px;margin-top:14px;border-top:1px solid var(--rm-line);padding-top:4px}.pn button{max-width:48%;line-height:1.35}.pn button:last-child{text-align:right;margin-left:auto}",
    // 차례 순서
    ".bar{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px 4px}",
    ".loop{list-style:none;margin:10px 0 0;padding:0 20px 14px;display:flex}.loop li{flex:1;position:relative;text-align:center;color:var(--rm-muted);font-weight:550;padding-top:28px;font-size:14px;line-height:1.3}",
    ".loop li::before{content:'';position:absolute;left:50%;top:6px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:var(--rm-bg);border:2px solid var(--rm-line);box-sizing:border-box;z-index:1}.loop li+li::after{content:'';position:absolute;right:50%;top:12px;width:100%;height:2px;background:var(--rm-line)}",
    ".loop button{border:0;background:none;padding:28px 4px 6px;margin-top:-28px;width:100%;position:relative;z-index:2;cursor:pointer;line-height:1.3}.loop .done::before{background:var(--rm-muted);border-color:var(--rm-muted)}.loop .now{color:var(--rm-fg);font-weight:700}.loop .now::before{background:var(--rm-accent);border-color:var(--rm-accent);box-shadow:0 0 0 5px color-mix(in srgb,var(--rm-accent) 18%,var(--rm-bg))}",
    ".felt{background:radial-gradient(ellipse at 50% 30%,color-mix(in srgb,var(--rm-felt) 86%,#fff),var(--rm-felt));padding:22px 20px 20px;overflow-x:auto;scrollbar-width:none}.rail{position:relative;max-width:1000px;margin:auto;aspect-ratio:3.25}",
    ".slot{position:absolute;top:0;text-align:center}.slot b{display:inline-grid;place-items:center;width:30px;height:30px;background:#0a1516;color:#fff;border-radius:6px;font-size:17px}",
    ".act{position:absolute;top:14%;border:0;padding:0;background:none;cursor:pointer;transition:left .65s cubic-bezier(.4,.1,.2,1),transform .35s,filter .25s;filter:drop-shadow(0 6px 10px #0007)}.act img{display:block;width:100%;border-radius:7%/5%}.act:hover{transform:translateY(-5px)}.act.on{transform:translateY(6%);filter:drop-shadow(0 0 12px #cbb8ff) drop-shadow(0 8px 14px #0008)}.act.on img{outline:4px solid var(--rm-pin);outline-offset:2px}.has .act:not(.on){filter:brightness(.72)}.act:focus-visible{outline-color:#fff}",
    ".brk{max-width:1000px;margin:18px auto 0;display:flex;align-items:center;gap:14px;color:#dbe6e5;font-size:14px}.brk span{flex:none}.brk div{position:relative;flex:1}.brk img{display:block;width:100%;border-radius:4px}.brk .tk{position:absolute;width:5.2%;top:-22%;border-radius:0;transition:left .6s;filter:drop-shadow(0 3px 4px #0009)}",
    ".res{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:18px 40px;padding:24px 20px 30px}.res h4,.endv h4{font-size:26px;line-height:1.2;letter-spacing:-.025em;margin:0 0 8px}.res p{margin:0 0 12px}.res h5{font-size:15px;margin:0 0 4px}.res ul{margin:0 0 16px;padding-left:20px}",
    ".ctl{display:flex;align-items:center;flex-wrap:wrap;gap:10px 18px;margin-top:14px}.xs{display:flex;align-items:center;gap:4px;font-weight:600}.xs img{height:26px;margin-right:4px;background:#fff;border-radius:6px;padding:2px}.xs button{border:0;width:42px;height:42px;border-radius:50%;background:var(--rm-soft);font-size:20px;cursor:pointer}.xs button:disabled{opacity:.4}",
    ".res .opts{display:flex;flex-wrap:wrap;gap:6px 16px;list-style:none;padding:0;margin:0 0 12px}.opts li{display:flex;gap:8px;align-items:center;font-weight:650}.opts .off{color:var(--rm-muted);font-weight:450;text-decoration:line-through;opacity:.7}.opts b{width:26px;height:26px;background:#0a1516;color:#fff;border-radius:5px;display:grid;place-items:center;font-size:15px}",
    ".ql{border:0;background:none;display:block;width:100%;text-align:left;padding:9px 0;border-bottom:1px solid var(--rm-line);line-height:1.4;cursor:pointer}.ql:hover{color:var(--rm-accent)}",
    ".endv{padding:16px 20px 30px}.meet{display:grid;grid-template-columns:minmax(0,320px) minmax(0,1fr);gap:20px 36px;align-items:center;padding-bottom:30px}.meet img{max-width:100%;max-height:260px;border-radius:14px;display:block;margin:auto}.meet p{margin:0 0 8px}",
    ".path{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:3px solid var(--rm-fg)}.path li{padding:14px 18px 0 0;position:relative}.path li::before{content:'';position:absolute;top:-9px;left:0;width:15px;height:15px;border-radius:50%;background:var(--rm-fg)}.path b{display:block;font-size:17px}.path span{color:var(--rm-muted);font-size:15px}",
    ".six{margin-top:30px}.six ol{margin:0;padding-left:22px;columns:2;column-gap:36px}.six li{margin-bottom:7px;break-inside:avoid}",
    // 헷갈리는 규칙
    ".ask.top{border:0;background:none;padding:20px 20px 0}.ask .row{align-items:stretch}.ask .row textarea{min-height:54px;height:54px;font-size:17px;border:2px solid var(--rm-fg);border-radius:14px;padding:12px 16px;resize:none;overflow:hidden}.ask .row textarea:focus{outline:0;border-color:var(--rm-accent)}",
    ".fq{padding:14px 20px 28px}.q{border-bottom:1px solid var(--rm-line)}.q>button{border:0;background:none;width:100%;display:grid;grid-template-columns:86px minmax(0,1fr) 20px;gap:2px 14px;text-align:left;padding:16px 0;align-items:start;cursor:pointer}",
    ".pop{display:flex;align-items:center;gap:8px;margin:0 0 14px}.pop span{flex:none;color:var(--rm-muted);font-size:14px;font-weight:650;margin-right:4px}.pop button{flex:none;border:1px solid var(--rm-line);background:var(--rm-bg);border-radius:18px;min-height:36px;padding:0 14px;font-size:14.5px;cursor:pointer;white-space:nowrap}.pop button:hover{border-color:var(--rm-accent);color:var(--rm-accent)}",
    ".q>button>.v{justify-self:start;margin-top:3px;display:inline-flex;align-items:center;gap:5px;font-size:14px;line-height:1;padding:7px 11px 7px 8px;border-radius:16px;white-space:nowrap;background:color-mix(in srgb,currentColor 13%,var(--rm-bg))}.q>button>.v i{font-style:normal;font-size:12px;width:16px;height:16px;line-height:16px;text-align:center;border-radius:50%;background:currentColor}.q>button>.v i::first-letter{color:var(--rm-bg)}.jump{display:block;width:fit-content;align-self:start;justify-self:start;border:1.5px solid var(--rm-accent);color:var(--rm-accent);background:none;border-radius:10px;min-height:40px;padding:0 14px;font-weight:650;font-size:15px;margin:12px 0 4px;cursor:pointer}",
    ".v{font-weight:800;font-size:16px;line-height:1.5;color:var(--rm-ok)}.v.no{color:var(--rm-no)}.v.partial{color:var(--rm-warn)}.v.info{color:var(--rm-accent)}.q .t{display:block;color:var(--rm-muted);font-size:14.5px;line-height:1.5}.q .h{font-weight:680;font-size:17px;line-height:1.4;display:block}",
    ".q .ar{width:9px;height:9px;margin:8px 5px;border:solid var(--rm-muted);border-width:0 2px 2px 0;transform:rotate(45deg)}.q.open .ar{transform:translateY(5px) rotate(225deg)}",
    ".q .acard{border:0;border-radius:0;margin:0 0 20px 100px}.q .acard .ab{padding:0}.q .acard .tx{font-size:16px}.none{padding:40px 0;text-align:center}.none p{margin:0 0 6px}",
    ".acard .tx{font-size:16px}.acard .vr .vo,.acard .cau{font-size:14.5px}.acard .src,.acard .flt,.acard .fs span,.acard .rel .lab,.acard .rel button,.acard .am span{font-size:13px}.acard .fs{border:0}.acard .fl{border:0}",
    // 게임 정보: 연동한 게시판 글
    ".pst{padding:18px 20px 8px}.phd{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin-bottom:8px}.phd h4,.prm{font-size:20px;letter-spacing:-.02em;margin:0}.phd h4{margin-right:auto}.phd h4 b{color:var(--rm-accent);font-size:17px}.phd .go{min-height:44px}.prm{padding:22px 20px 0;border-top:1px solid var(--rm-line);margin-top:16px}",
    ".po{border:0;background:none;width:100%;display:flex;gap:18px;align-items:center;text-align:left;padding:16px 0;border-bottom:1px solid var(--rm-line);cursor:pointer}.po .w{flex:1;min-width:0}.po i{font-style:normal;font-size:13px;font-weight:700;color:var(--rm-accent);background:color-mix(in srgb,var(--rm-accent) 12%,var(--rm-bg));border-radius:7px;padding:2px 8px;margin-right:8px}.po .nt{color:var(--rm-warn);background:color-mix(in srgb,var(--rm-warn) 14%,var(--rm-bg))}.po strong{font-size:17px;line-height:1.4}.po:hover strong{color:var(--rm-accent)}.po .w>span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;color:var(--rm-muted);font-size:15px;line-height:1.5;margin-top:4px}.po small{display:block;color:var(--rm-muted);font-size:13px;margin-top:6px}.po img{width:104px;height:78px;object-fit:cover;border-radius:10px;flex:none}",
    // 차례 단계 툴팁
    ".panel{position:relative}.ltip{position:absolute;z-index:6;width:min(360px,calc(100% - 24px));box-sizing:border-box;background:var(--rm-pop);color:var(--rm-fg);border-radius:14px;padding:16px 18px 12px;box-shadow:0 14px 40px #0006,0 0 0 1px var(--rm-line)}.ltip::before{content:'';position:absolute;top:-7px;left:var(--ax);width:14px;height:14px;margin-left:-7px;background:inherit;transform:rotate(45deg);box-shadow:-1px -1px 0 var(--rm-line)}.ltip h4{font-size:17px;margin:0 34px 6px 0}.ltip ul{margin:0;padding-left:18px;font-size:15.5px;line-height:1.55}.ltip .x{position:absolute;right:8px;top:8px;border:0;background:none;width:36px;height:36px;font-size:20px;cursor:pointer}.ltip .lk{min-height:36px}",
    // 구성물 자세히
    ".ov{position:fixed;inset:0;z-index:2147483000;background:#0a0f18b3;display:grid;place-items:center;padding:20px;overscroll-behavior:contain}.ov[hidden]{display:none}",
    ".dlg{--rm-bg:#1b2432;--rm-fg:#eef2f8;--rm-muted:#9fadc0;--rm-line:#324054;--rm-soft:#263245;--rm-accent:#7fb0ff;--rm-ok:#5fd394;--rm-no:#ff9289;--rm-warn:#f5c451;width:min(1040px,100%);height:min(760px,100%);background:#141b27;color:var(--rm-fg);border:1px solid var(--rm-line);border-radius:16px;overflow:hidden;box-shadow:0 24px 70px #000a;display:grid;gap:12px;padding:0 14px 14px;grid-template:auto minmax(0,1fr) auto/minmax(0,1.45fr) minmax(0,1fr);word-break:keep-all;overflow-wrap:break-word}",
    ".dtop{grid-column:1/-1;display:flex;align-items:center;gap:6px 18px;margin:0 -14px;padding:7px 8px 7px 18px;border-bottom:1px solid var(--rm-line);min-width:0}.dtop strong{font-size:16px;margin-right:auto}.dtop .trk{background:#0d131d}.dtop .trk button{min-height:36px}.dtop .trk [aria-pressed=true]{background:#fff;color:#16201f}.dtop .trk [aria-pressed=true] b{background:#e7e3f7;color:#4b2ba6}",
    ".vbox{display:grid;grid-template-rows:auto minmax(0,1fr) auto;min-width:0;min-height:0;border:1px solid var(--rm-line);border-radius:12px;overflow:hidden;background:var(--rm-bg)}.vbox h4{margin:0;padding:13px 16px;font-size:21px;line-height:1.25;letter-spacing:-.02em}",
    ".vw{position:relative;overflow:hidden;min-height:0;background:radial-gradient(ellipse at 50% 42%,#33425a,#1b2432 75%);display:grid;place-items:center;cursor:zoom-in;touch-action:none}.vw.z{cursor:grab}.vw img{position:absolute;inset:0 66px 0 14px;margin:auto;max-width:calc(100% - 80px);max-height:90%;border-radius:6px;filter:drop-shadow(0 18px 24px #0008);user-select:none;-webkit-user-drag:none}",
    ".zm{position:absolute;right:12px;bottom:12px;top:12px;display:flex;flex-direction:column;gap:8px;pointer-events:none}.zm button{pointer-events:auto;border:1px solid #ffffff2e;width:44px;height:44px;border-radius:10px;background:#0d131dcc;color:#fff;font-size:21px;display:grid;place-items:center;cursor:pointer}.zm button:hover{background:#2b3a50}.zm button:first-child{margin-bottom:auto}.zm svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:2}",
    ".vnav{display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--rm-line);padding:0 6px;color:var(--rm-muted);font-size:14px;font-variant-numeric:tabular-nums}.vnav button{border:0;background:none;min-height:44px;padding:0 12px;cursor:pointer;font-weight:600;color:var(--rm-fg)}.vnav button:disabled{opacity:.35;cursor:default}",
    ".sd{display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1fr);min-width:0;min-height:0;border:1px solid var(--rm-line);border-radius:12px;overflow:hidden;background:var(--rm-bg)}.dtabs{display:flex;border-bottom:1px solid var(--rm-line);padding:0 6px}.dtabs button{flex:1 1 auto;border:0;background:none;min-height:50px;padding:0 8px;color:var(--rm-muted);font-weight:600;font-size:15px;white-space:nowrap;border-bottom:3px solid transparent;cursor:pointer}.dtabs button[aria-pressed=true]{color:var(--rm-fg);border-color:var(--rm-accent)}.dtabs b{font-weight:600;color:var(--rm-accent);margin-left:5px}",
    ".pq{display:flex;gap:8px;padding:10px;border-top:1px solid var(--rm-line);background:var(--rm-surface)}.pq input{flex:1;min-width:0;height:44px;border:1px solid var(--rm-line);border-radius:10px;background:var(--rm-bg);color:var(--rm-fg);padding:0 13px;font:inherit;font-size:16px}.pq button{flex:none;border:0;border-radius:10px;height:44px;padding:0 16px;background:var(--rm-accent);color:#fff;font:inherit;font-weight:700;cursor:pointer}.pq button:disabled{opacity:.5}",
    ".pa{margin:0 0 18px;padding:0 0 18px;border-bottom:1px solid var(--rm-line)}.pa:last-child{border:0}.pa .q{margin:0 0 10px;font-weight:700}.pa .hd{display:flex;gap:9px;align-items:flex-start;font-weight:700;font-size:17px;line-height:1.45;margin:0 0 8px}.pa .hd .v{flex:none}.pa .bd{line-height:1.6;white-space:pre-line;margin:0 0 8px}.pa small{display:block;color:var(--rm-muted);margin-bottom:10px}.pa button{border:1px solid var(--rm-line);background:none;color:var(--rm-fg);border-radius:9px;min-height:40px;padding:0 13px;font:inherit;font-weight:600;cursor:pointer}",
    ".lkn{position:absolute;width:25px;height:25px;margin:-12.5px 0 0 -12.5px;border-radius:50%;border:2px solid #fff;background:#1c2b49;color:#fff;font:inherit;font-weight:700;font-size:13.5px;line-height:1;padding:0;display:grid;place-items:center;cursor:pointer;box-shadow:0 2px 8px #000a}.lkn::after{content:'';position:absolute;inset:-9px}.lkn.on{background:var(--rm-accent);box-shadow:0 0 0 5px #ffffff55,0 2px 8px #000a;z-index:2}",
    ".sdb ol.lks li{cursor:pointer;padding:10px 6px;margin:0 -6px;border-radius:8px}.sdb ol.lks li.on{background:#ffffff14}.sdb ol.lks i{width:26px;height:26px;border-radius:50%;background:#33425a;color:#fff;display:grid;place-items:center;font-size:14px;min-width:26px}.sdb ol.lks li.on i{background:var(--rm-accent)}.sdb ol.lks b{display:block}.sdb ol.lks span span{color:var(--rm-muted)}",
    ".sdb{overflow-y:auto;padding:16px;scrollbar-width:thin;scrollbar-color:#ffffff33 transparent}.sdb p{margin:0 0 14px}.sdb h5{margin:20px 0 8px;font-size:15px}.sdb h5:first-child{margin-top:0}.sdb dl{margin:0 0 16px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 20px}.sdb dt,.sdb dd{margin:0;padding:10px 0;border-bottom:1px solid var(--rm-line)}.sdb dt{color:var(--rm-muted)}.sdb dd{font-weight:600}.sdb ol{margin:0;padding:0;list-style:none}.sdb ol li{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--rm-line);line-height:1.45}.sdb ol i{flex:none;font-style:normal;font-weight:750;color:var(--rm-accent);min-width:20px}",
    ".rbx{display:block;width:100%;text-align:left;border:1px solid var(--rm-line);background:var(--rm-soft);border-radius:10px;padding:11px 13px;margin:0 0 8px;line-height:1.45;cursor:pointer}.rbx:hover{border-color:var(--rm-accent)}.rbx strong{display:block;font-size:15px}.rbx span{display:block;font-size:14.5px;color:#c9d3e1;margin-top:3px}.rbx .v{display:inline;font-size:14.5px;margin:0 4px 0 0}.rbx .v.yes{color:var(--rm-ok)}.rbx .v.no{color:var(--rm-no)}.rbx .v.partial{color:var(--rm-warn)}.rbx .v.info{color:var(--rm-accent)}.rbx small{display:block;font-size:13px;color:var(--rm-muted);margin-top:4px}.tgs{display:flex;flex-wrap:wrap;gap:6px}.tgs button{border:1px solid var(--rm-line);background:none;border-radius:18px;min-height:36px;padding:0 13px;font-size:14px;cursor:pointer}.tgs button:hover{border-color:var(--rm-accent)}",
    ".film{grid-column:1/-1;min-width:0}.film p{margin:0 0 8px;font-size:14.5px;font-weight:650}.reel{position:relative;display:flex;gap:10px;overflow-x:auto;padding-bottom:4px;scrollbar-width:thin;scrollbar-color:#ffffff44 transparent}.reel button{flex:none;width:136px;border:1px solid var(--rm-line);background:var(--rm-bg);border-radius:11px;padding:0;overflow:hidden;font-size:13.5px;font-weight:600;line-height:1.3;text-align:left;cursor:pointer;display:grid;grid-template-rows:80px 1fr auto}.reel button>span{display:grid;place-items:center;background:#263245;padding:7px}.reel img{max-width:100%;max-height:66px;border-radius:3px}.reel em{font-style:normal;padding:7px 10px}.reel small{display:flex;justify-content:space-between;border-top:1px solid var(--rm-line);padding:5px 10px;font-size:12.5px;font-weight:500;color:var(--rm-muted)}.reel button:hover{border-color:#5b6e8a}.reel [aria-current=true],.reel [aria-current=true]:hover{border-color:var(--rm-accent);box-shadow:inset 0 0 0 1px var(--rm-accent)}",
    ".ov.big{padding:0}.ov.big .dlg{width:100%;height:100%;border:0;border-radius:0;padding:0;gap:0;grid-template:minmax(0,1fr)/minmax(0,1fr)}.ov.big .lkn,.ov.big .dtop,.ov.big .sd,.ov.big .film{display:none}.ov.big .vbox{border:0;border-radius:0}.ov.big .vw img{max-height:96%}",
    ".who[role=group]{display:flex;flex-wrap:wrap;gap:8px;padding:14px 20px 2px}.who button{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 16px;border:1.5px solid var(--rm-line);border-radius:12px;background:var(--rm-bg);color:var(--rm-muted);font-weight:600;cursor:pointer}.who button img{width:34px;height:34px;margin-left:-8px;object-fit:contain}.who button[aria-pressed=true]{border-color:var(--rm-accent);color:var(--rm-fg);box-shadow:inset 0 0 0 1px var(--rm-accent)}",
    ".tray{scroll-margin-top:14px;display:flex;flex-wrap:wrap;gap:6px 8px;max-width:1000px;margin:0 auto 14px;padding:0;list-style:none}.tray li{display:flex;align-items:center;gap:7px;position:relative;background:#0a1516b8;color:#fff;border-radius:8px;padding:5px 11px 5px 6px;font-size:14px;line-height:1.2}.tray li>span:first-child:not(.v){padding-left:5px}.tray img{height:24px;max-width:34px;object-fit:contain}.tray b{font-size:18px;font-variant-numeric:tabular-nums}.tray .up{animation:up .9s}.tray .dn{animation:dn .9s}.tray i{position:absolute;right:8px;top:-15px;font-style:normal;font-weight:700;font-size:15px;opacity:0;animation:pop 1.6s}@keyframes up{25%{background:#1f8a4c}}@keyframes dn{25%{background:#b8431f}}@keyframes pop{15%{opacity:1;transform:none}0%,100%{opacity:0;transform:translateY(8px)}70%{opacity:1}}",
    ".pl{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:18px;max-width:1000px;margin:auto}.eye{position:relative;overflow:hidden;border-radius:10px;aspect-ratio:1.36;background:#0004}.eye>div{position:absolute;left:0;top:0;transform-origin:0 0;transition:transform .9s cubic-bezier(.4,.05,.2,1)}.eye>div>img:first-child{display:block;width:100%;height:100%;border-radius:4px}.eye .put{position:absolute;transform:translate(-50%,-50%);filter:drop-shadow(0 3px 4px #0009)}.eye .put.new{animation:drop .7s .55s both cubic-bezier(.3,.9,.4,1.15)}@keyframes drop{0%{opacity:0;transform:translate(-50%,-130%) scale(1.5)}}.eye .ring{position:absolute;border:3px solid var(--rm-pin);border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 2px #fff,0 0 18px #000a;animation:ring 1.5s infinite}@keyframes ring{50%{box-shadow:0 0 0 7px #fff5,0 0 18px #000a}}",
    ".pcs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-content:center}.many{grid-template-columns:repeat(3,minmax(0,1fr))}.many .pc img{height:70px}.pc{border:0;background:none;color:#fff;cursor:pointer;padding:4px;display:grid;gap:6px;justify-items:center;align-content:end;font-weight:650;font-size:14.5px;line-height:1.25;border-radius:10px;transition:transform .2s,opacity .25s}.pc img{height:84px;max-width:100%;object-fit:contain;filter:drop-shadow(0 5px 7px #0008)}.pc:hover{transform:translateY(-3px)}.pc small{display:block;font-weight:450;font-size:12.5px;color:#fffc}.pc.no img{opacity:.45}.pc{touch-action:none;padding:10px 6px;background:#ffffff14}.pc:hover{background:#ffffff2e}.pc.no{background:none}.pc[aria-pressed=true]{background:var(--rm-accent);color:var(--rm-onacc)}.pc img{pointer-events:none}.hold{position:absolute;z-index:99;width:84px;max-height:110px;object-fit:contain;transform:translate(-50%,-60%);pointer-events:none;filter:drop-shadow(0 14px 12px #000a)}.busy .pc:not([aria-pressed=true]){opacity:.45}.pc:focus-visible{outline-color:#fff}.pks{display:flex;flex-wrap:wrap;gap:8px;flex:1 1 100%}.pks button{border:0;background:var(--rm-accent);color:var(--rm-onacc);border-radius:11px;padding:10px 18px;min-height:50px;cursor:pointer;font-weight:700;text-align:left;box-shadow:0 0 0 2px #ffffff40}.pks button:hover:not(:disabled){box-shadow:0 0 0 3px #fff}.pks button:disabled{opacity:.45;cursor:default}.pks small{display:block;font-weight:500;opacity:.88}.outs{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}",
    ".say{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;max-width:1000px;min-height:84px;margin:0 auto 14px;color:#fff}.say>div:first-child{flex:1 1 300px}.say h4{font-size:23px;line-height:1.25;letter-spacing:-.025em;margin:0}.say p{margin:3px 0 0;color:#ffffffd9;line-height:1.5}.say .tap{color:#ffd23f;font-weight:650}.say.bad h4{color:#ffb9ae}.say .ctl{margin:0;gap:8px 14px}.say .lk{color:#fff;text-decoration:underline;text-underline-offset:4px}.say .go{box-shadow:0 0 0 2px #ffffff40}.say .go:disabled{opacity:.5}",
    // 판 위에서 누를 수 있는 자리. 판이 확대(--z)돼도 테두리와 글자 크기는 그대로
    ".eye>div>img:first-child{transition:filter .3s}.dim>div>img:first-child{filter:brightness(.6)}.spot{--g:#ffd23f;position:absolute;aspect-ratio:1;padding:0;border:0;border-radius:50%;background:none;cursor:pointer;transform:translate(-50%,-50%);display:grid;place-items:center;box-shadow:0 0 0 calc(3px/var(--z)) var(--g),0 0 calc(20px/var(--z)) calc(5px/var(--z)) #ffd23f99;animation:glow 1.3s infinite alternate}.dim .spot:not(.no){backdrop-filter:brightness(1.7)}@keyframes glow{to{box-shadow:0 0 0 calc(4px/var(--z)) var(--g),0 0 calc(30px/var(--z)) calc(11px/var(--z)) #ffd23fbb}}.spot:hover,.spot.on,.spot:focus-visible{--g:#fff;z-index:4;outline:0}.spot img{width:84%;opacity:0;pointer-events:none;transition:opacity .15s}.spot:hover img,.spot.on img{opacity:.85}",
    ".spot em{position:absolute;top:calc(100% + 6px/var(--z));background:#ffd23f;color:#221a00;font-style:normal;font-weight:700;font-size:calc(13px/var(--z));line-height:1.1;padding:calc(4px/var(--z)) calc(7px/var(--z));border-radius:calc(6px/var(--z));white-space:nowrap;pointer-events:none;z-index:2}.spot.up em{top:auto;bottom:calc(100% + 6px/var(--z))}.spot.up2 em{bottom:calc(100% + 32px/var(--z))}.spot.rt em{top:50%;left:calc(100% + 6px/var(--z));transform:translateY(-50%)}.spot.lt em{top:50%;left:auto;right:calc(100% + 6px/var(--z));transform:translateY(-50%)}.spot.dn2 em{top:calc(100% + 32px/var(--z))}.spot.show img{opacity:.8;width:96%}.spot.far em{top:50%;left:50%;transform:translate(-50%,-50%)}.spot .ln{display:none;position:absolute;top:50%;left:50%;height:calc(2px/var(--z));margin-top:calc(-1px/var(--z));background:#ffd23f;transform-origin:0 50%;pointer-events:none;z-index:1}.spot.far .ln{display:block}.spot.no{box-shadow:none;animation:none}.spot.no:hover,.spot.no.on,.spot.no:focus-visible{box-shadow:0 0 0 calc(3px/var(--z)) #ff8f7d}",
    "@container (max-width:640px){.pl{grid-template-columns:minmax(0,1fr)}.pcs{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 4px}.pcs.busy{display:none}.pc img{height:58px}.pc{font-size:13px}.tray li{padding:4px 9px 4px 5px;font-size:13px}.tray b{font-size:16px}}@media (prefers-reduced-motion:reduce){.eye *,.eye .spot,.tray *{animation:none!important;transition:none!important}}",
    "@container (max-width:640px){.head{padding:6px 16px 0}.phd .trk{order:3}.pst,.prm{padding-inline:16px}.pst{padding-top:14px}.po img{width:84px;height:64px}.tabs{width:100%;gap:0;justify-content:space-between}.tab{font-size:15.5px}.bar .lk{white-space:nowrap}.tip .lk{min-height:36px}.tip{left:10px;right:10px;width:auto;top:auto;bottom:10px;transform:none;max-height:60%;padding:16px 16px 6px}.tip h4{font-size:18px}.foot{padding:12px 16px 16px}.rd{grid-template-columns:minmax(0,1fr);padding:16px 16px 24px}.rl{grid-row:2;max-height:none;margin-top:22px;border-top:1px solid var(--rm-line);padding:10px 0 0}.res,.meet{grid-template-columns:minmax(0,1fr)}.res,.endv{padding-inline:16px}.rail,.brk{width:620px}.loop{padding-inline:4px}.loop li{font-size:13px}.bar{padding-inline:16px}.path{grid-template-columns:minmax(0,1fr);border-top:0;border-left:3px solid var(--rm-fg);margin-left:7px}.path li{padding:0 0 16px 20px}.path li::before{top:6px;left:-9px}.six ol{columns:1}.ask.top{padding:16px 16px 0}.fq{padding:12px 16px 24px}.q>button{grid-template-columns:minmax(0,1fr) 20px}.q .w{grid-column:1/-1}.q .ar{grid-row:1;grid-column:2}.q .acard{margin-left:0}.gal .big{height:270px;padding:14px}.rb h4{font-size:21px}.exp,.exp.pick{padding-inline:16px}}",
    "@media (max-width:760px){.ov{padding:10px}.dlg{height:min(780px,100%);padding:0 10px 10px;gap:8px;grid-template:auto minmax(0,1fr) minmax(0,1.05fr) auto/minmax(0,1fr)}.dtop{flex-wrap:wrap;margin:0 -10px;padding:4px 4px 8px 14px;gap:0 8px}.dtop .sx{order:3;width:calc(100% - 10px)}.vbox h4{font-size:17px;padding:9px 12px}.vnav button{min-height:40px}.dtabs button{min-height:44px;font-size:14px;padding:0 4px}.pq{padding:7px}.pq button{padding:0 12px}.sdb{padding:12px}.film p{display:none}.reel button{width:112px;font-size:13px;grid-template-rows:54px 1fr}.reel button>span{padding:5px}.reel img{max-height:44px}.reel em{padding:5px 8px}.reel small{display:none}.ov.big .dlg{padding:0}}",
    "@media (prefers-reduced-motion:reduce){*{transition:none!important}}",
  ].join("\n");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // 아주 작은 마크다운: 문단, - 목록, 1. 목록, **굵게**, `코드`. HTML 은 모두 글자로 바꾼다
  function md(src) {
    var inline = function (t) {
      return esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
    };
    var out = [], list = null;
    var close = function () { if (list) { out.push("</" + list + ">"); list = null; } };
    String(src || "").split(/\r?\n/).forEach(function (line) {
      var m;
      if ((m = line.match(/^\s*[-*]\s+(.*)$/))) {
        if (list !== "ul") { close(); out.push("<ul>"); list = "ul"; }
        out.push("<li>" + inline(m[1]) + "</li>");
      } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
        if (list !== "ol") { close(); out.push("<ol>"); list = "ol"; }
        out.push("<li>" + inline(m[1]) + "</li>");
      } else if (line.trim() === "") {
        close();
      } else {
        close();
        out.push("<p>" + inline(line) + "</p>");
      }
    });
    close();
    return out.join("");
  }

  // ===================================================================== 장면 그림
  // 4개 탭의 글(rule_chapters.highlight_scene)과 AI 답에 붙는 그림. 데이터만 바꾸면 어느 게임이든 그려진다.
  //
  //   layout  배치도: 칸(cols×rows) 위에 구성물(items)을 놓고, 단계(steps)마다 새로 놓을 것(add)과 강조할 것(focus)을 정한다
  //           items: { id, kind, label, sub, x, y, w, h, color, count, n, value, max, asset_code, mark, parts:[{label, mark}] }
  //           kind : board(보드) area(개인 공간) card deck(더미) hand(손패) tile(육각 타일) token(토큰) cube(큐브) track(트랙) text
  //           mark : ok(된다) no(안 된다) skip(무시) — 판정 표시. verdict: { mark, text } 는 그림 위 판정 띠
  //   flow    순서도: nodes[{ id, label, note, style: "skip" }], loop(반복 화살표), steps[{ text, focus }]
  //   tier    티어표: rows[{ tier, color, items:[{ label, asset_code }] }]
  //   pics    (모든 종류 공통, 선택) 그림 아래에 붙는 구성물 사진 줄: ["asset_code" | { asset_code, label }]
  //           순서도처럼 도형에 그림을 못 넣는 장면에도 실제 구성물을 보여 준다.
  //
  // asset_code 에 http(s) 그림 주소가 등록돼 있으면 도형 대신 그 그림을 넣는다(재작화본으로 바꿔 끼우기).
  var U = 40, FSCALE = 1; // FSCALE: 좁은 화면에서 글자를 키운다
  var PAL = { red: "#d9534f", orange: "#e0731f", yellow: "#e8a800", green: "#2f9e5b", blue: "#2f7fd1", sky: "#5aa6f0",
    purple: "#7b5cc4", brown: "#8a5a35", gray: "#8a94a6", black: "#2b2f38", white: "#ffffff", pink: "#d6336c" };
  function col(c, d) { return PAL[c] || (/^#[0-9a-f]{3,8}$/i.test(c || "") ? c : d); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function attr(s) { return esc(s); }

  // 글자 폭 어림 (글자 크기 1 기준): 한글·한자 1, 영문·숫자 약 0.6, 공백 0.3
  function cw1(ch) {
    var c = ch.charCodeAt(0);
    if (ch === " ") return 0.3;
    if (c >= 0x1100 && (c <= 0x11ff || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xff00 && c <= 0xffef))) return 1;
    if (/[MWmw@%₩£€]/.test(ch)) return 0.85;
    if (/[il.,:;'|!·]/.test(ch)) return 0.32;
    return 0.6;
  }
  function textW(s, fs) { s = String(s || ""); var t = 0; for (var i = 0; i < s.length; i++) t += cw1(s.charAt(i)); return t * fs; }
  // 줄 바꿈: 폭(width, 그림 단위)에 맞춰 낱말 단위로 나눈다. 절대 자르지 않는다(말줄임 없음).
  // 한 낱말이 폭보다 길 때만 글자 단위로 나눈다.
  function wrap(text, width, fs) {
    var words = String(text || "").split(/\s+/).filter(Boolean), out = [], cur = "";
    var push = function (w) {
      if (textW(w, fs) <= width) return w;
      var piece = "";
      for (var i = 0; i < w.length; i++) {
        if (piece && textW(piece + w.charAt(i), fs) > width) { out.push(piece); piece = ""; }
        piece += w.charAt(i);
      }
      return piece;
    };
    words.forEach(function (w) {
      if (!cur) cur = push(w);
      else if (textW(cur + " " + w, fs) <= width) cur += " " + w;
      else { out.push(cur); cur = push(w); }
    });
    if (cur) out.push(cur);
    return out.length ? out : [""];
  }
  function fsOf(size) { return Math.round((size || 14) * FSCALE); }
  // 글자가 차지할 줄 수와 높이
  function textLines(text, width, size) { return wrap(text, Math.max(8, width || 400), fsOf(size)); }
  function textH(text, width, size) { return textLines(text, width, size).length * fsOf(size) * 1.2; }
  // o.middle === false 면 y 가 첫 줄, 아니면 여러 줄의 가운데. o.up 이면 y 가 마지막 줄(위로 쌓임)
  function txt(x, y, text, o) {
    o = o || {};
    var fs = fsOf(o.size), ls = wrap(text, Math.max(8, o.width || 400), fs), span = (ls.length - 1) * fs * 1.2;
    var y0 = o.up ? y - span : o.middle === false ? y : y - span / 2;
    return '<text x="' + x + '" y="' + y0 + '" font-size="' + fs + '" text-anchor="' + (o.anchor || "middle") +
      '" dominant-baseline="middle" fill="' + (o.fill || "var(--rm-fg)") + '"' + (o.bold ? ' font-weight="700"' : "") + ">" +
      ls.map(function (l, i) { return '<tspan x="' + x + '" dy="' + (i ? fs * 1.2 : 0) + '">' + esc(l) + "</tspan>"; }).join("") + "</text>";
  }
  function hexPts(cx, cy, r) {
    var p = [];
    for (var k = 0; k < 6; k++) { var a = Math.PI / 180 * (60 * k - 30); p.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1)); }
    return p.join(" ");
  }
  function markBadge(x, y, mark) {
    if (!mark) return "";
    var c = mark === "ok" ? "var(--rm-ok)" : mark === "no" ? "var(--rm-no)" : "var(--rm-muted)";
    var g = mark === "ok" ? '<path d="M-6 0 L-2 5 L7 -5" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
      : mark === "no" ? '<path d="M-5 -5 L5 5 M5 -5 L-5 5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>'
      : '<path d="M-6 0 L6 0" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
    return '<g transform="translate(' + x + "," + y + ')"><circle r="12" fill="' + c + '"/>' + g + "</g>";
  }

  function imageOf(assets, code) {
    var a = code && assets && assets[code];
    // http(s) 주소, 또는 그림을 통째로 담은 data:image (미리보기 페이지처럼 외부 접속이 막힌 곳용)
    return a && /^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(a.image_url || "") ? a.image_url : null;
  }

  // 구성물 이름표 글자 크기와, 이름이 들어갈 폭(그림 단위). 배치 맞추기(fitLayout)와 그리기가 같이 쓴다.
  function labelSpec(it, hasImg, w, h) {
    var k = it.kind || "card";
    if (k === "board") return hasImg ? { size: 15, width: w - 40 } : { size: 16, width: w - 28 };
    if (k === "area") return { size: 14, width: w - 28 };
    if (k === "deck" || k === "hand") return { size: 13, width: w + 8 };
    if (k === "tile") return hasImg ? { size: 12, width: w + 8 } : { size: 13, width: Math.max(20, (Math.min(w, h) / 2 - 2) * 1.6) };
    if (k === "token" || k === "cube") return { size: 12, width: w + 8 };
    if (k === "track") return { size: 13, width: w };
    if (k === "text") return { size: num(it.size, 14), width: w };
    return hasImg ? { size: 13, width: w - 22 } : { size: 13, width: w - 10 };
  }
  // 이름표가 한 줄(길면 두 줄)에 낱말이 끊기지 않고 들어가려면 필요한 폭
  function labelNeed(it, hasImg) {
    var label = it.label || "";
    if (!label || it.kind === "text" || it.kind === "track" || (it.kind === "tile" && !hasImg)) return 0;
    var sp = labelSpec(it, hasImg, 0, 0), fs = fsOf(sp.size), full = textW(label, fs);
    var longest = String(label).split(/\s+/).reduce(function (m, wd) { return Math.max(m, textW(wd, fs)); }, 0);
    var inner = full <= fs * 8 ? full : Math.max(longest, full / 2 + fs);
    return inner - sp.width + 2; // labelSpec 의 폭은 w 에 더하거나 빼는 꼴이라 0 을 넣으면 여백만 남는다
  }

  // 트랙처럼 이름·설명이 위아래로 붙는 구성물이 글자를 다 담으려면 필요한 높이 (그림 단위)
  function heightNeed(it) {
    if (it.kind !== "track") return 0;
    var w = num(it.w, 2) * U, maxT = it.max ? (it.max === true ? "최대" : String(it.max)) : "", maxW = maxT ? textW(maxT, fsOf(12)) + 10 : 0;
    return Math.max(18, textH(it.label, w - maxW, 13) + 6) + 18 + (it.sub ? textH(it.sub, w, 12) + 8 : 0) + 4;
  }

  // 배치도 맞추기: 이름표가 구성물 폭에 안 들어가면 글자를 줄이거나 자르지 않고 구성물을 넓힌다.
  // 서로 겹치지 않고 가로로 늘어선 줄은 넓힌 폭으로 다시 늘어놓고, 한 줄에 다 안 들어가면 줄을 늘린다.
  // (보드 위 토큰처럼 서로 겹쳐 놓인 줄은 위치가 뜻을 가지므로 건드리지 않고 이름을 여러 줄로 감싼다)
  function fitLayout(scene, assets) {
    var items = Array.isArray(scene.items) ? scene.items : [];
    if (!items.length) return scene;
    var cols = Math.max(4, Math.min(24, num(scene.cols, 12))), E = 0.05;
    var box = items.map(function (it, i) {
      return { it: it, i: i, x: num(it.x, 0), y: num(it.y, 0), w: num(it.w, 2), h: num(it.h, 2),
        need: labelNeed(it, !!imageOf(assets, it.asset_code)) / U, hneed: heightNeed(it) / U };
    });
    if (!box.some(function (b) { return b.need > b.w + E || b.hneed > b.h + E; })) return scene;
    var sorted = box.slice().sort(function (a, b) { return a.y - b.y; }), bands = [];
    sorted.forEach(function (b) {
      var last = bands[bands.length - 1];
      if (last && b.y < last.bottom - E) { last.list.push(b); last.bottom = Math.max(last.bottom, b.y + b.h); }
      else bands.push({ top: b.y, bottom: b.y + b.h, list: [b] });
    });
    var out = items.map(function (it) { return JSON.parse(JSON.stringify(it)); }), shift = 0, rowsAdd = 0;
    bands.forEach(function (bd) {
      var list = bd.list.slice().sort(function (a, b) { return a.x - b.x; });
      var base = shift;
      list.forEach(function (b) { out[b.i].y = b.y + shift; });
      // 높이가 모자란 트랙은 키우고, 그만큼 아래 줄을 내린다
      var grow = list.reduce(function (m, b) { return Math.max(m, b.hneed - b.h); }, 0);
      if (grow > E) {
        list.forEach(function (b) { if (b.hneed > b.h) out[b.i].h = Math.round(b.hneed * 100) / 100; });
        bd.bottom += grow; shift += grow; rowsAdd += grow;
      }
      if (!list.some(function (b) { return b.need > b.w + E; })) return;
      for (var p = 1; p < list.length; p++) if (list[p].x < list[p - 1].x + list[p - 1].w - E) return; // 겹쳐 놓인 줄
      var left = list[0].x, right = Math.max(0, cols - Math.max.apply(null, list.map(function (b) { return b.x + b.w; })));
      var avail = cols - left - right, gap = 0.3;
      for (p = 1; p < list.length; p++) gap = p === 1 ? list[p].x - list[p - 1].x - list[p - 1].w : Math.min(gap, list[p].x - list[p - 1].x - list[p - 1].w);
      gap = Math.max(0.2, Math.min(0.6, gap));
      if (avail < cols * 0.6) { left = Math.min(left, 0.2); avail = cols - left * 2; }
      var want = list.map(function (b) { return Math.min(avail, Math.max(b.w, b.need)); });
      var groups = null;
      for (var k = 1; k <= list.length && !groups; k++) {
        var per = Math.ceil(list.length / k), gs = [];
        for (var s = 0; s < list.length; s += per) gs.push(list.slice(s, s + per).map(function (b, j) { return { b: b, w: want[s + j] }; }));
        if (gs.every(function (g) { return g.reduce(function (t, e) { return t + e.w; }, 0) + gap * (g.length - 1) <= avail + E; })) groups = gs;
      }
      if (!groups) return;
      var bandH = bd.bottom - bd.top;
      groups.forEach(function (g, gi) {
        var sum = g.reduce(function (t, e) { return t + e.w; }, 0), room = avail - gap * (g.length - 1);
        var f = Math.min(room / sum, 1.6), used = sum * f + gap * (g.length - 1), x = left + (avail - used) / 2;
        g.forEach(function (e) {
          var o = out[e.b.i];
          o.x = Math.round(x * 100) / 100; o.w = Math.round(e.w * f * 100) / 100;
          o.y = e.b.y + base + gi * (bandH + 0.3);
          x += e.w * f + gap;
        });
      });
      var add = (groups.length - 1) * (bandH + 0.3);
      shift += add; rowsAdd += add;
    });
    if (!rowsAdd && out.every(function (o, i) { return o.x === items[i].x && o.w === items[i].w; })) return scene;
    var s2 = {};
    Object.keys(scene).forEach(function (key) { s2[key] = scene[key]; });
    s2.items = out;
    s2.rows = num(scene.rows, 8) + Math.ceil(rowsAdd);
    return s2;
  }

  function drawItem(it, assets, uid) {
    var x = num(it.x, 0) * U, y = num(it.y, 0) * U, w = num(it.w, 2) * U, h = num(it.h, 2) * U;
    var c = col(it.color, "var(--rm-accent)"), kind = it.kind || "card", o = "", cx = x + w / 2, cy = y + h / 2;
    var img = imageOf(assets, it.asset_code), clip = uid + "-" + (it.id || Math.random().toString(36).slice(2));
    var label = it.label || "", sub = it.sub || "", sp = labelSpec(it, !!img, w, h);
    var picture = function (rx) {
      return '<clipPath id="' + clip + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '"/></clipPath>' +
        '<image href="' + attr(img) + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + clip + ')"/>';
    };
    // 그림을 비율 그대로 상자 안에 넣는다
    var fit = function (bx, by, bw, bh, extra) {
      return '<image href="' + attr(img) + '" x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + Math.max(4, bh) + '" preserveAspectRatio="xMidYMid meet"' + (extra || "") + "/>";
    };
    // 그림 위에 얹는 글자 (반투명 바탕). 폭이 모자라면 여러 줄로 감싸고 바탕도 같이 커진다. 자르지 않는다.
    var pill = function (px, py, t, size, anchor, maxw) {
      if (!t) return "";
      var fs = fsOf(size || 13), ls = wrap(t, Math.max(fs * 2, (maxw || 400) - 16), fs);
      var tw = Math.max.apply(null, ls.map(function (l) { return textW(l, fs); })) + 16, ph = ls.length * fs * 1.2 + fs * 0.5;
      var rx0 = anchor === "start" ? px - 8 : px - tw / 2;
      return '<rect x="' + rx0 + '" y="' + (py - fs * 0.85) + '" width="' + tw + '" height="' + ph + '" rx="' + Math.min(fs * 0.85, ph / 2) + '" fill="var(--rm-bg)" fill-opacity=".88"/>' +
        txt(px, py, t, { anchor: anchor || "middle", bold: true, size: size || 13, width: tw - 16 + 0.5, middle: false });
    };
    // 구성물 아래에 붙는 이름: 줄 수만큼 아래 공간을 비워 두고 그림은 그 위에 그린다
    var under = sp.width, underH = label ? textH(label, under, sp.size) : 0;
    var underTxt = function (bold) {
      return label ? txt(cx, y + h - underH + fsOf(sp.size) * 0.6, label, { size: sp.size, width: under, bold: bold, middle: false }) : "";
    };
    if (kind === "board") {
      o += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="' + c + '" fill-opacity=".16" stroke="' + c + '" stroke-width="2"/>';
      if (img) { o += fit(x + 4, y + 4, w - 8, h - 8); o += pill(x + 16, y + 20, label, 15, "start", w - 24); }
      else o += txt(x + 14, y + 20, label, { anchor: "start", bold: true, size: 16, width: sp.width, middle: false });
      if (sub && !img) {
        var lb = y + 20 + textH(label, sp.width, 16);
        o += txt(cx, Math.max(cy + 8, lb + 10 * FSCALE), sub, { size: 13, fill: "var(--rm-muted)", width: w - 30, middle: false });
      }
    } else if (kind === "area") {
      o += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" ' + (img || it.lone
        ? 'fill="' + (img ? "var(--rm-bg)" : col(it.color, "var(--rm-muted)")) + '"' + (img ? "" : ' fill-opacity=".13"') + ' stroke="' + col(it.color, "var(--rm-line)") + '" stroke-width="1.5"/>'
        : 'fill="none" stroke="' + col(it.color, "var(--rm-muted)") + '" stroke-width="2" stroke-dasharray="7 5"/>');
      var ah = textH(label, sp.width, 14);
      if (img) o += fit(x + 8, y + 14 + ah, w - 16, h - 22 - ah);
      if (it.lone && !img) o += txt(cx, sub ? cy - 9 : cy, label, { bold: true, size: 15, width: sp.width }) + (sub ? txt(cx, cy + 9 + ah / 2, sub, { size: 13, width: sp.width, fill: "var(--rm-muted)" }) : "");
      else o += txt(x + 14, y + 18, label, { anchor: "start", bold: true, size: 14, width: sp.width, middle: false, fill: "var(--rm-muted)" });
    } else if (kind === "deck" || kind === "hand") {
      var n = Math.max(1, Math.min(kind === "hand" ? 5 : 3, num(it.count, 3))), chh = h - underH - 10, cwd = kind === "hand" ? Math.min(w * 0.42, chh * 0.7) : w - 10;
      for (var i = 0; i < n; i++) {
        var dx = kind === "hand" ? x + (w - cwd) * (n === 1 ? 0.5 : i / (n - 1)) : x + (n - 1 - i) * 4, dy = y + (kind === "hand" ? 0 : (n - 1 - i) * 4);
        var rot = kind === "hand" ? ((i - (n - 1) / 2) * 7) : 0;
        var tf = rot ? ' transform="rotate(' + rot + " " + (dx + cwd / 2) + " " + (dy + chh) + ')"' : "";
        o += img ? fit(dx, dy, cwd, chh, tf)
          : '<rect x="' + dx + '" y="' + dy + '" width="' + cwd + '" height="' + Math.max(4, chh) + '" rx="6" fill="var(--rm-bg)" stroke="' + c + '" stroke-width="2"' + tf + "/>";
      }
      o += img ? (it.count > 1 ? pill(cx, y + chh / 2, "×" + it.count, 14) : "") : txt(cx, y + chh / 2, it.count > 1 ? "×" + it.count : "", { bold: true, size: 15, fill: c });
      o += underTxt(true);
    } else if (kind === "tile") {
      var r = Math.min(w, h) / 2 - 2;
      if (img) {
        r = Math.min(w, h - underH - 6) / 2 - 2; cy = y + r + 2;
        o += fit(cx - r, cy - r, r * 2, r * 2);
        o += underTxt(true);
      } else {
        o += '<polygon points="' + hexPts(cx, cy, r) + '" fill="' + c + '" stroke="var(--rm-bg)" stroke-width="2"/>';
        o += txt(cx, cy, label, { size: 13, bold: true, fill: "#fff", width: sp.width });
      }
      if (it.count > 1) o += txt(cx + r * 0.8, cy - r * 0.8, "×" + it.count, { size: 13, bold: true, fill: c });
    } else if (kind === "token" || kind === "cube") {
      var room = h - underH - 6, s = Math.min(w, room) * 0.8;
      if (img) { var s2 = Math.min(w, room); o += fit(cx - s2 / 2, y + 1, s2, s2); }
      else o += kind === "cube"
        ? '<rect x="' + (cx - s / 2) + '" y="' + (y + (room - s) / 2) + '" width="' + s + '" height="' + s + '" rx="4" fill="' + c + '" stroke="var(--rm-line)"/>'
        : '<circle cx="' + cx + '" cy="' + (y + room / 2) + '" r="' + s / 2 + '" fill="' + c + '" stroke="var(--rm-line)"/>';
      o += underTxt(false);
    } else if (kind === "track") {
      var cells = Math.max(2, Math.min(30, num(it.n, 10))), val = num(it.value, -1), cwid = w / cells;
      var maxT = it.max ? (it.max === true ? "최대" : String(it.max)) : "", maxW = maxT ? textW(maxT, fsOf(12)) + 10 : 0;
      var lh = textH(label, w - maxW, 13), ly = y + fsOf(13) * 0.6, ty = y + Math.max(18, lh + 6), sh = sub ? textH(sub, w, 12) + 8 : 0;
      var th = Math.max(16, Math.min(h - (ty - y) - sh - 4, 28));
      o += txt(x, ly, label, { anchor: "start", bold: true, size: 13, width: w - maxW, middle: false });
      for (var k = 0; k < cells; k++) {
        o += '<rect x="' + (x + k * cwid + 1) + '" y="' + ty + '" width="' + (cwid - 2) + '" height="' + th + '" rx="3" fill="' + c + '" fill-opacity="' + (0.25 + 0.6 * k / cells).toFixed(2) + '"/>';
      }
      if (val >= 0) {
        var vx = x + Math.min(val, cells - 1) * cwid + cwid / 2;
        o += '<rect x="' + (vx - 7) + '" y="' + (ty + th / 2 - 7) + '" width="14" height="14" rx="3" fill="#fff" stroke="var(--rm-fg)" stroke-width="1.5"/>';
      }
      if (maxT) o += txt(x + w, ly, maxT, { anchor: "end", size: 12, bold: true, fill: "var(--rm-no)", width: maxW + 400 });
      if (sub) o += txt(x, ty + th + 4 + fsOf(12) * 0.6, sub, { anchor: "start", size: 12, fill: "var(--rm-muted)", width: w, middle: false });
    } else if (kind === "text") {
      o += txt(cx, cy, label, { size: sp.size, bold: !!it.bold, width: w });
    } else { // card
      var head = Math.max(26, textH(label, sp.width, 13) + 10);
      o += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="var(--rm-bg)" stroke="' + c + '" stroke-width="2"/>';
      if (img) o += picture(8);
      else o += '<path d="M' + x + " " + (y + head) + "V" + (y + 8) + "Q" + x + " " + y + " " + (x + 8) + " " + y + "H" + (x + w - 8) + "Q" + (x + w) + " " + y + " " + (x + w) + " " + (y + 8) + "V" + (y + head) + 'Z" fill="' + c + '"/>';
      o += img ? pill(cx, y + 16, label, 13, "middle", w - 6) : txt(cx, y + 14, label, { size: 13, bold: true, fill: "#fff", width: sp.width, middle: false });
      var top0 = img ? 34 : head + 8;
      var parts = Array.isArray(it.parts) ? it.parts.slice(0, 4) : [];
      if (parts.length) {
        var py = y + top0;
        parts.forEach(function (p) {
          var tw2 = w - 52, ph = Math.max(Math.min(30, (h - top0 - 6) / parts.length - 4), textH(p.label, tw2, 12) + 8);
          o += '<rect x="' + (x + 8) + '" y="' + py + '" width="' + (w - 16) + '" height="' + ph + '" rx="5" fill="var(--rm-soft)"/>';
          o += txt(x + 16, py + ph / 2, p.label, { anchor: "start", size: 12, width: tw2 });
          if (p.mark === "skip" || p.mark === "no") o += '<line x1="' + (x + 14) + '" x2="' + (x + w - 34) + '" y1="' + (py + ph / 2) + '" y2="' + (py + ph / 2) + '" stroke="var(--rm-no)" stroke-width="1.6"/>';
          o += markBadge(x + w - 20, py + ph / 2, p.mark).replace("r=\"12\"", 'r="9"');
          py += ph + 4;
        });
      } else if (sub) o += txt(cx, Math.max(cy + 10, y + top0 + 8), sub, { size: 12, fill: "var(--rm-muted)", width: w - 12, middle: cy + 10 > y + top0 + 8 ? undefined : false });
      if (it.count > 1) o += txt(x + w - 6, y + h - 10, "×" + it.count, { anchor: "end", size: 13, bold: true, fill: c });
    }
    if (it.mark) o += markBadge(x + w - 4, y + 4, it.mark);
    return o;
  }

  // 본판 그림의 물건·칸·단계에 exp: [확장 id, ...] 가 붙어 있으면 그 확장 중 하나를 켰을 때만 남긴다
  function forExpansions(scene, active) {
    if (!isScene(scene)) return scene;
    var keep = function (o) { return !o || !Array.isArray(o.exp) || o.exp.some(function (e) { return active[e]; }); };
    var s = JSON.parse(JSON.stringify(scene));
    ["items", "nodes"].forEach(function (k) { if (Array.isArray(s[k])) s[k] = s[k].filter(keep); });
    if (Array.isArray(s.steps)) {
      s.steps = s.steps.filter(keep);
      if (!s.steps.length) s.steps = [{ text: "" }];
    }
    return s;
  }

  function stepsOf(scene) { return Array.isArray(scene.steps) && scene.steps.length ? scene.steps : [{ text: "" }]; }

  function renderLayout(scene, step, assets, uid) {
    scene = fitLayout(scene, assets);
    var cols = Math.max(4, Math.min(24, num(scene.cols, 12))), rows = Math.max(2, Math.min(60, num(scene.rows, 8)));
    var steps = stepsOf(scene), items = Array.isArray(scene.items) ? scene.items : [];
    var shown = {}, focus = {}, anyAdd = steps.some(function (s) { return s.add && s.add.length; });
    steps.forEach(function (s, i) { if (i <= step) (s.add || []).forEach(function (id) { shown[id] = true; }); });
    var cur = steps[step] || {};
    (cur.focus || cur.add || []).forEach(function (id) { focus[id] = true; });
    var hasFocus = Object.keys(focus).length > 0;
    var W = cols * U, vH = scene.verdict ? Math.max(U - 10, textH(scene.verdict.text || "", W - 60, 15) + 14) : 0;
    var top = scene.verdict ? vH + 10 : 0, H = rows * U + top, o = "";
    o += '<svg viewBox="-8 -8 ' + (W + 16) + " " + (H + 16) + '" role="img" aria-label="' + attr(cur.text || scene.title || "") + '">';
    if (scene.verdict) {
      var vm = scene.verdict.mark, vc = vm === "ok" ? "var(--rm-ok)" : vm === "no" ? "var(--rm-no)" : "var(--rm-warn)";
      o += '<rect x="0" y="4" width="' + W + '" height="' + vH + '" rx="10" fill="' + vc + '" fill-opacity=".14" stroke="' + vc + '"/>';
      o += markBadge(22, 4 + vH / 2, vm) + txt(42, 4 + vH / 2, scene.verdict.text || "", { anchor: "start", bold: true, size: 15, fill: vc, width: W - 60 });
    }
    o += '<g transform="translate(0,' + top + ')">';
    items.forEach(function (it) {
      if (anyAdd && !shown[it.id]) return;
      // 안에 놓인 것이 없는 자리는 빈 점선 상자로 두지 않고 채운 칸으로 그린다
      if (it.kind === "area" && !items.some(function (z) { return z !== it && num(z.x, 0) < num(it.x, 0) + num(it.w, 2) - .1 && num(z.x, 0) + num(z.w, 2) > num(it.x, 0) + .1 && num(z.y, 0) < num(it.y, 0) + num(it.h, 2) - .1 && num(z.y, 0) + num(z.h, 2) > num(it.y, 0) + .1; })) it.lone = 1;
      var dim = hasFocus && !focus[it.id] && it.kind !== "board" && it.kind !== "area";
      o += '<g class="it' + (focus[it.id] ? " on" : "") + '" opacity="' + (dim ? 0.4 : 1) + '">' + drawItem(it, assets, uid) + "</g>";
    });
    items.forEach(function (it) {
      if (!focus[it.id] || (anyAdd && !shown[it.id])) return;
      var x = num(it.x, 0) * U, y = num(it.y, 0) * U, w = num(it.w, 2) * U, h = num(it.h, 2) * U;
      o += '<rect class="hl" x="' + (x - 5) + '" y="' + (y - 5) + '" width="' + (w + 10) + '" height="' + (h + 10) + '" rx="12" fill="none" stroke="var(--rm-hi)" stroke-width="4"/>';
    });
    return o + "</g></svg>";
  }

  function renderFlow(scene, step, narrow) {
    var nodes = Array.isArray(scene.nodes) ? scene.nodes.slice(0, 12) : [], perRow = Math.min(narrow ? 2 : 4, nodes.length || 1);
    // 칸 높이는 가장 긴 이름·설명이 다 들어가게 늘린다 (자르지 않음)
    var bw = 150, gx = 42, gy = 50, rowsN = Math.ceil(nodes.length / perRow) || 1;
    var bh = nodes.reduce(function (m, n) {
      return Math.max(m, textH(n.label, bw - 42, 15) + (n.note ? textH(n.note, bw - 30, 12) + 6 : 0) + 22);
    }, 64);
    var loop = scene.loop && nodes.length > 1, gl = loop ? 30 : 0; // 반복 화살표는 왼쪽 여백으로 돌아간다
    var W = perRow * bw + (perRow - 1) * gx + 20 + gl, H = rowsN * bh + (rowsN - 1) * gy + (loop ? 58 : 20);
    var cur = stepsOf(scene)[step] || {}, focus = {};
    (cur.focus || []).forEach(function (id) { focus[id] = true; });
    var hasFocus = Object.keys(focus).length > 0, pos = [], o = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + attr(cur.text || "") + '">';
    o += '<defs><marker id="rmArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--rm-muted)"/></marker></defs>';
    nodes.forEach(function (n, i) {
      var r = Math.floor(i / perRow), cI = r % 2 === 0 ? i % perRow : perRow - 1 - (i % perRow); // 지그재그
      pos.push({ x: 10 + gl + cI * (bw + gx), y: 10 + r * (bh + gy), r: r });
    });
    nodes.forEach(function (n, i) {
      if (i === 0) return;
      var a = pos[i - 1], b = pos[i];
      if (a.r === b.r) {
        var ltr = b.x > a.x;
        o += '<line x1="' + (ltr ? a.x + bw : a.x) + '" y1="' + (a.y + bh / 2) + '" x2="' + (ltr ? b.x - 4 : b.x + bw + 4) + '" y2="' + (b.y + bh / 2) + '" stroke="var(--rm-muted)" stroke-width="2" marker-end="url(#rmArrow)"/>';
      } else {
        o += '<line x1="' + (a.x + bw / 2) + '" y1="' + (a.y + bh) + '" x2="' + (b.x + bw / 2) + '" y2="' + (b.y - 4) + '" stroke="var(--rm-muted)" stroke-width="2" marker-end="url(#rmArrow)"/>';
      }
    });
    if (loop) {
      // 마지막 칸 아래 → 맨 아래 줄 → 왼쪽 여백을 타고 위로 → 첫 칸 왼쪽으로 들어간다 (다른 칸을 가로지르지 않게)
      var f = pos[0], l = pos[nodes.length - 1], ly = H - 32, lx = 12, r2 = 10;
      o += '<path d="M' + (l.x + bw / 2) + " " + (l.y + bh) + " V" + (ly - r2) + " Q" + (l.x + bw / 2) + " " + ly + " " + (l.x + bw / 2 - r2) + " " + ly +
        " H" + (lx + r2) + " Q" + lx + " " + ly + " " + lx + " " + (ly - r2) + " V" + (f.y + bh / 2 + r2) + " Q" + lx + " " + (f.y + bh / 2) + " " + (lx + r2) + " " + (f.y + bh / 2) +
        " H" + (f.x - 4) + '" fill="none" stroke="var(--rm-muted)" stroke-width="2" stroke-dasharray="6 4" marker-end="url(#rmArrow)"/>';
      o += txt(lx + 10, ly + 16, "↺ " + (scene.loop === true ? "다시 처음으로" : scene.loop), { anchor: "start", size: 12, fill: "var(--rm-muted)", width: W - 30 });
    }
    nodes.forEach(function (n, i) {
      var p = pos[i], on = focus[n.id], skip = n.style === "skip", c = col(n.color, "var(--rm-accent)");
      o += '<g opacity="' + (hasFocus && !on ? 0.45 : 1) + '">';
      o += '<rect x="' + p.x + '" y="' + p.y + '" width="' + bw + '" height="' + bh + '" rx="12" fill="' + (skip ? "none" : "var(--rm-bg)") + '" stroke="' + (skip ? "var(--rm-no)" : c) + '" stroke-width="2"' + (skip ? ' stroke-dasharray="6 4"' : "") + "/>";
      o += '<circle cx="' + (p.x + 16) + '" cy="' + (p.y + 16) + '" r="11" fill="' + (skip ? "var(--rm-no)" : c) + '"/>' + txt(p.x + 16, p.y + 16, String(i + 1), { size: 12, bold: true, fill: "#fff" });
      var lh = textH(n.label, bw - 42, 15), nh = n.note ? textH(n.note, bw - 30, 12) + 6 : 0, ty = p.y + (bh - lh - nh) / 2 + 9;
      o += txt(p.x + bw / 2 + 8, ty, n.label, { size: 15, bold: true, fill: skip ? "var(--rm-no)" : "var(--rm-fg)", width: bw - 42, middle: false });
      if (n.note) o += txt(p.x + bw / 2 + 8, ty + lh + 4, n.note, { size: 12, fill: "var(--rm-muted)", width: bw - 30, middle: false });
      if (on) o += '<rect x="' + (p.x - 5) + '" y="' + (p.y - 5) + '" width="' + (bw + 10) + '" height="' + (bh + 10) + '" rx="15" fill="none" stroke="var(--rm-hi)" stroke-width="4"/>';
      o += "</g>";
    });
    return o + "</svg>";
  }

  var TIER_C = { S: "#d6336c", A: "#e0731f", B: "#e8a800", C: "#2f9e5b", D: "#2f7fd1" };
  function renderTier(scene, assets, narrow) {
    var rows = Array.isArray(scene.rows) ? scene.rows.slice(0, 8) : [], cw = 96, ch0 = 60, lab = 56, gap = 8;
    var maxN = rows.reduce(function (m, r) { return Math.max(m, (r.items || []).length); }, 1), perRow = Math.min(narrow ? 3 : 6, maxN);
    var W = lab + perRow * (cw + gap) + gap, y = 0, o = "";
    rows.forEach(function (r) {
      var its = (r.items || []).slice(0, 18), lines_ = Math.max(1, Math.ceil(its.length / perRow));
      // 이름이 길면 칸을 높인다 (그림 있는 칸은 그림 아래, 없는 칸은 가운데)
      var lh_ = its.reduce(function (m, it) { return Math.max(m, textH(it.label, cw - 8, 12)); }, 0);
      var anyImg = its.some(function (it) { return imageOf(assets, it.asset_code); }), ch = Math.max(ch0, anyImg ? 42 + lh_ + 6 : lh_ + 16);
      var rh = lines_ * (ch + gap) + gap;
      var c = col(r.color, TIER_C[r.tier] || "var(--rm-accent)");
      o += '<rect x="0" y="' + y + '" width="' + lab + '" height="' + rh + '" rx="8" fill="' + c + '"/>' + txt(lab / 2, y + rh / 2, r.tier || "", { size: 22, bold: true, fill: "#fff", width: lab - 6 });
      o += '<rect x="' + lab + '" y="' + y + '" width="' + (W - lab) + '" height="' + rh + '" rx="8" fill="var(--rm-soft)"/>';
      its.forEach(function (it, i) {
        var ix = lab + gap + (i % perRow) * (cw + gap), iy = y + gap + Math.floor(i / perRow) * (ch + gap), img = imageOf(assets, it.asset_code);
        o += '<rect x="' + ix + '" y="' + iy + '" width="' + cw + '" height="' + ch + '" rx="6" fill="var(--rm-bg)" stroke="var(--rm-line)"/>';
        var lh1 = textH(it.label, cw - 8, 12);
        if (img) o += '<image href="' + attr(img) + '" x="' + ix + '" y="' + iy + '" width="' + cw + '" height="' + (ch - lh1 - 6) + '" preserveAspectRatio="xMidYMid meet"/>';
        o += img ? txt(ix + cw / 2, iy + ch - lh1 + 4, it.label, { size: 12, width: cw - 8, middle: false })
          : txt(ix + cw / 2, iy + ch / 2, it.label, { size: 12, bold: true, width: cw - 8 });
      });
      y += rh + 6;
    });
    return '<svg viewBox="0 0 ' + W + " " + Math.max(y, 10) + '" role="img" aria-label="' + attr(scene.title || "티어표") + '">' + o + "</svg>";
  }

  var SCENE_TYPES = { layout: 1, flow: 1, tier: 1 };
  function isScene(s) { return !!(s && typeof s === "object" && SCENE_TYPES[s.type]); }
  function renderScene(scene, step, assets, uid, narrow) {
    if (!isScene(scene)) return "";
    uid = uid || "rm";
    FSCALE = narrow && scene.type === "layout" ? 1.45 : 1;
    try {
      if (scene.type === "flow") return renderFlow(scene, step, narrow);
      if (scene.type === "tier") return renderTier(scene, assets, narrow);
      return renderLayout(scene, step, assets, uid);
    } finally { FSCALE = 1; }
  }

  // 그림 + 단계 넘기기 (위젯과 관리 페이지 미리보기가 같이 쓴다)
  function sceneBlock(scene, step, assets, uid, lang, narrow) {
    var steps = stepsOf(scene), n = scene.type === "tier" ? 1 : steps.length, s = Math.max(0, Math.min(step, n - 1));
    var text = (steps[s] || {}).text || "";
    var nav = n > 1
      ? '<div class="snav"><button type="button" data-sstep="' + (s - 1) + '"' + (s === 0 ? " disabled" : "") + ' aria-label="' + (lang === "en" ? "Previous" : "이전") + '">‹</button>' +
        '<span class="sdots">' + steps.map(function (_, i) { return '<button type="button" class="dot' + (i === s ? " on" : "") + '" data-sstep="' + i + '" aria-label="' + (i + 1) + '"></button>'; }).join("") + "</span>" +
        '<button type="button" data-sstep="' + (s + 1) + '"' + (s === n - 1 ? " disabled" : "") + ' aria-label="' + (lang === "en" ? "Next" : "다음") + '">›</button></div>'
      : "";
    return '<figure class="scene" data-step="' + s + '">' + renderScene(scene, s, assets, uid, narrow) +
      (text || nav ? '<figcaption>' + (n > 1 ? '<b class="sn">' + (s + 1) + "/" + n + "</b> " : "") + esc(text) + "</figcaption>" : "") + nav +
      picsBlock(scene, assets) + calloutBlock(scene, s, assets, lang) + "</figure>";
  }

  // 장면 아래 구성물 사진 줄 (scene.pics)
  function picsBlock(scene, assets) {
    if (!assets || !Array.isArray(scene.pics)) return "";
    var out = "";
    scene.pics.slice(0, 12).forEach(function (p) {
      var code = typeof p === "string" ? p : p && p.asset_code, img = imageOf(assets, code);
      if (!img) return;
      var a = assets[code] || {}, label = (p && p.label) || a.title || "";
      out += '<div class="pic"><img src="' + attr(img) + '" alt="' + attr(label) + '" loading="lazy"><span>' + esc(label) + "</span></div>";
    });
    return out ? '<div class="pics">' + out + "</div>" : "";
  }

  // 그림 속 번호 설명: 지금 단계에 보이는 구성물 그림 중 번호 설명(callouts)이 있는 것을 "1번 ○○" 목록으로 보여 준다.
  // 강조(focus)된 것이 있으면 그것만, 없으면 보이는 것 전부.
  function calloutBlock(scene, step, assets, lang) {
    if (!assets || scene.type !== "layout") return "";
    var steps = stepsOf(scene), items = Array.isArray(scene.items) ? scene.items : [];
    var anyAdd = steps.some(function (x) { return x.add && x.add.length; }), shown = {}, focus = {};
    steps.forEach(function (x, i) { if (i <= step) (x.add || []).forEach(function (id) { shown[id] = true; }); });
    ((steps[step] || {}).focus || (steps[step] || {}).add || []).forEach(function (id) { focus[id] = true; });
    var withCo = items.filter(function (it) {
      var a = it.asset_code && assets[it.asset_code];
      return a && imageOf(assets, it.asset_code) && Array.isArray(a.callouts) && a.callouts.length && (!anyAdd || shown[it.id]);
    });
    var focused = withCo.filter(function (it) { return focus[it.id]; });
    var pick = focused.length ? focused : withCo, seen = {}, out = "";
    pick.forEach(function (it) {
      if (seen[it.asset_code]) return;
      seen[it.asset_code] = true;
      var a = assets[it.asset_code];
      out += '<div class="co"><div class="cot">' + esc(a.title || it.label || "") + (lang === "en" ? " · numbers" : " 번호 설명") + "</div><ol>" +
        a.callouts.slice(0, 40).map(function (c) {
          return '<li><span class="cn">' + esc(String(c.n)) + "</span><span><b>" + esc(c.label || "") + "</b>" + (c.desc ? ' <span class="cd">' + esc(c.desc) + "</span>" : "") + "</span></li>";
        }).join("") + "</ol></div>";
    });
    return out ? '<div class="callouts">' + out + "</div>" : "";
  }

  function anonKey() {
    var k = null;
    try { k = localStorage.getItem("rulemaster.anon"); } catch (e) { /* 저장소를 못 쓰면 이번 방문용 */ }
    if (!k) {
      k = "anon_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try { localStorage.setItem("rulemaster.anon", k); } catch (e) { /* 무시 */ }
    }
    return k;
  }

  // 답변 카드 글 속 구성물 아이콘: assets[code].words 의 낱말이 처음 나올 때 그 앞에 작은 그림을 붙인다 (태그 밖 글자만, 긴 낱말 먼저, 최대 6개)
  function inlineIcons(html, assets) {
    var list = [];
    Object.keys(assets || {}).forEach(function (code) {
      var a = assets[code], src = imageOf(assets, code);
      if (!src || !a || !Array.isArray(a.words) || !/^(icon|token)$/.test(a.category || "")) return; // 판·카드 조각은 글자 크기로 줄이면 알아볼 수 없다
      a.words.forEach(function (w) { if (w && String(w).length) list.push({ w: String(w), code: code, src: src, title: a.title || w }); });
    });
    if (!list.length) return html;
    list.sort(function (x, y) { return y.w.length - x.w.length; });
    var used = {}, slots = [], n = 0;
    var parts = String(html).split(/(<[^>]+>)/);
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i] || parts[i].charAt(0) === "<") continue;
      var t = parts[i];
      for (var j = 0; j < list.length && n < 6; j++) {
        var it = list[j];
        if (used[it.code]) continue;
        var k = t.indexOf(esc(it.w));
        if (k < 0) continue;
        used[it.code] = true; n++;
        slots.push('<span class="ii"><img src="' + attr(it.src) + '" alt="" title="' + attr(it.title) + '">' + esc(it.w) + "</span>");
        t = t.slice(0, k) + "\u0001" + (slots.length - 1) + "\u0002" + t.slice(k + esc(it.w).length);
      }
      parts[i] = t;
    }
    return parts.join("").replace(/\u0001(\d+)\u0002/g, function (_, d) { return slots[+d]; });
  }

  function mount(target, opts) {
    var host = typeof target === "string" ? document.querySelector(target) : target;
    if (!host) throw new Error("RuleMaster: 넣을 자리를 찾지 못했습니다 (" + target + ")");
    opts = opts || {};
    if (!opts.api) throw new Error("RuleMaster: api 주소가 필요합니다");
    var lang = opts.lang === "en" ? "en" : "ko";
    var T = TXT[lang];
    var api = String(opts.api).replace(/\/$/, "");
    var token = opts.token || null;
    var isMember = !!(opts.token || opts.getToken);
    var root = host.shadowRoot || host.attachShadow({ mode: "open" });
    if (opts.accent) host.style.setProperty("--rm-accent", opts.accent);
    if (opts.theme) host.setAttribute("data-theme", opts.theme);

    var state = { tab: opts.startTab || "setup", content: null, error: null, steps: {}, answerScene: null, answerStep: 0,
      read: {}, count: null, pin: null, seen: {}, pan: 0, view: null, rail: null, play: null, tag: null, openCard: null, galPick: null };
    // 이용자가 고른 확장(룰 마스터 ID). null 이면 고객사가 넘긴 expansionIds 를 쓴다
    var picker = opts.expansionPicker !== false;
    var wikiEditOn = opts.wikiEdit !== false;
    var expKey = "rulemaster.exp." + (opts.gameId || "x:" + opts.externalGameId);
    state.expSel = null;
    if (picker) {
      try { var sv = JSON.parse(localStorage.getItem(expKey) || "null"); if (Array.isArray(sv)) state.expSel = sv.slice(0, 10); } catch (e) { /* 기억 못 하면 기본값 */ }
    }

    async function auth(force) {
      if (isMember) {
        if ((!token || force) && opts.getToken) token = await opts.getToken();
        return { "x-widget-token": token || "" };
      }
      return { "x-widget-key": opts.widgetKey || "" };
    }

    async function req(method, path, body, retried) {
      var headers = Object.assign({ "content-type": "application/json" }, await auth(false));
      var res = await fetch(api + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined });
      var data = await res.json().catch(function () { return {}; });
      if (res.status === 401 && isMember && opts.getToken && !retried) {
        await auth(true);
        return req(method, path, body, true);
      }
      return { status: res.status, body: data };
    }

    function gameQuery() {
      var q = [];
      if (opts.gameId) q.push("game_id=" + encodeURIComponent(opts.gameId));
      else if (opts.externalGameId != null) q.push("external_game_id=" + encodeURIComponent(opts.externalGameId));
      if (state.expSel) { if (state.expSel.length) q.push("expansion_ids=" + state.expSel.map(encodeURIComponent).join(",")); }
      else {
        if (opts.expansionIds && opts.expansionIds.length) q.push("expansion_ids=" + opts.expansionIds.map(encodeURIComponent).join(","));
        if (opts.externalExpansionIds && opts.externalExpansionIds.length) q.push("external_expansion_ids=" + opts.externalExpansionIds.map(encodeURIComponent).join(","));
      }
      q.push("lang=" + lang);
      return q.join("&");
    }
    function gameBody() {
      var b = { lang: lang };
      if (opts.gameId) { b.game_id = opts.gameId; b.expansion_ids = opts.expansionIds || []; }
      else { b.external_game_id = opts.externalGameId; b.external_expansion_ids = opts.externalExpansionIds || []; }
      // 이용자가 칩으로 고른 확장이 있으면 그것으로 묻는다 (지금 화면에 보이는 확장과 같게)
      if (state.content) { b.expansion_ids = (state.content.expansions || []).map(function (e) { return e.id; }); b.external_expansion_ids = []; }
      if (!isMember) b.anonymous_key = anonKey();
      return b;
    }

    var FBB = opts.feedback === false || opts.preview || opts.replay ? "" : '<button type="button" class="fbb" data-fb aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4z"/></svg>' + esc(T.fbBtn) + "</button>";
    root.innerHTML = "<style>" + CSS + "</style>" +
      '<div class="box" part="box">' +
      '<div class="head"><h3 class="title"></h3><div class="tabs" role="tablist"></div>' + FBB + "</div>" +
      '<div class="exp"></div>' +
      '<div class="ask top" hidden><form class="row"><textarea rows="1" maxlength="500" aria-label="' + esc(T.ask) + '"></textarea>' +
      '<button class="go" type="submit">' + esc(T.ask) + "</button></form><div class=\"out\" aria-live=\"polite\"></div></div>" +
      '<div class="panel" role="tabpanel"><div class="muted" style="padding:20px">' + esc(T.loading) + "</div></div></div>" +
      '<div class="ov" hidden></div><div class="fbp" role="dialog" hidden></div>';

    var $ = function (s) { return root.querySelector(s); };
    var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
    var narrow = function () { return (host.getBoundingClientRect().width || 600) <= 640; };
    // 폭이 바뀌면 테이블을 다시 맞추고, 좁음↔넓음이 바뀌면 그림도 다시 그린다
    var wasNarrow = null;
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(function () {
        var n = narrow();
        if (wasNarrow !== null && n !== wasNarrow && state.content) renderPanel(); else { fitStage(); if (state.play && $(".eye")) drawCam(true); }
        wasNarrow = n;
      }).observe(host);
    }
    $(".box").setAttribute("aria-label", opts.brand || (lang === "en" ? "Rule Master" : "룰 마스터"));

    function ui() { return (state.content && state.content.ui) || {}; }
    // 준비가 끝난 테이블 (그림이 아직 안 올라온 게임이면 없음)
    function table() { var t = ui().table; return t && pic(t.images ? t.images[Object.keys(t.images)[0]] : t.image) ? t : null; }
    // 게임별 화면 설정(ui) 속 그림: "ui_table" 처럼 화면용 그림 코드이거나 구성물 코드
    function pic(code) {
      var im = ui().images || {};
      return im[code] || imageOf((state.content && state.content.assets) || {}, code) || "";
    }
    function chapters(sec) { return (state.content && state.content.sections[sec || state.tab]) || []; }

    function renderTabs() {
      $(".tabs").innerHTML = SECTIONS.map(function (s) {
        return '<button type="button" class="tab" role="tab" data-k="' + s.key + '" aria-selected="' + (state.tab === s.key) + '">' + esc(s[lang]) + "</button>";
      }).join("");
    }

    function renderPanel() {
      var p = $(".panel");
      $(".ask").hidden = state.tab !== "clarification" || !state.content;
      if (state.error) { p.innerHTML = '<div class="empty" style="padding:20px">' + esc(state.error) + "</div>"; return; }
      if (!state.content) { p.innerHTML = '<div class="muted" style="padding:20px">' + esc(T.loading) + "</div>"; return; }
      var first = hasCards() && state.content.cards[0];
      $(".ask textarea").placeholder = first && !narrow() ? T.askPh + first.question : T.askPh.replace(/\s*\S+\)\s*$/, "");
      if (state.tab === "clarification" && hasCards()) { p.innerHTML = '<div class="fq"></div>'; renderFaq(); return; }
      var h = "";
      if (state.tab === "setup" && table()) h = stageHtml();
      if (state.tab === "how_to_play") h = playHtml();
      if (state.tab === "game_info" && opts.posts) h = '<div class="pst"></div>' + (chapters().length ? '<h4 class="prm">' + esc(T.primer) + "</h4>" : "");
      p.innerHTML = h + (chapters().length ? '<div class="rd"></div>' : h ? "" : '<div class="empty" style="padding:20px">' + esc(T.empty) + "</div>");
      if (state.tab === "setup" && table()) { fitStage(); drawTip(); }
      if (state.tab === "how_to_play") drawPlay();
      if ($(".pst")) loadPosts();
      renderReader();
    }

    // ------------------------------------------------ 게임 정보: 고객사 게시판의 글 (opts.posts)
    // 글은 룰 마스터가 저장하지 않는다. 고객사 페이지가 list() 로 건네준 목록을 보여 주고, 누르면 open() 으로 돌려준다
    async function loadPosts() {
      var of = state.content;
      drawPosts();
      try {
        var L = await opts.posts.list(of.game);
        if (state.content !== of) return;
        state.posts = L || [];
      } catch (e) { state.posts = state.posts || "fail"; }
      drawPosts();
    }
    // 글 속에 넣는 작은 그림은 네모에 가까운 것만: 길쭉한 조각은 글자 크기로 줄이면 알아볼 수 없다
    root.addEventListener("load", function (e) { var m = e.target; if (m.closest && m.closest(".ii") && (m.naturalWidth > m.naturalHeight * 1.5 || m.naturalHeight > m.naturalWidth * 1.7)) m.remove(); }, true);
    $(".panel").addEventListener("error", function (e) { if (e.target.closest(".po")) e.target.remove(); }, true); // 깨진 글 그림은 뺀다
    function drawPosts() {
      var box = $(".pst"), P = state.posts, by = state.psort || "date";
      if (!box) return;
      var ok = Array.isArray(P), L = ok ? P.slice().sort(function (a, b) { return (b.notice ? 1 : 0) - (a.notice ? 1 : 0) || (by === "date" ? new Date(b.date) - new Date(a.date) : (b[by] || 0) - (a[by] || 0)) || new Date(b.date) - new Date(a.date); }) : [];
      box.innerHTML = '<div class="phd"><h4>' + esc(opts.posts.name || T.board) + (ok ? " <b>" + P.length + "</b>" : "") + "</h4>" +
        (L.length > 1 ? '<div class="trk" role="group">' + [["date", T.newest], ["likes", T.liked], ["views", T.viewed]].map(function (o) { return '<button type="button" data-psort="' + o[0] + '" aria-pressed="' + (o[0] === by) + '">' + esc(o[1]) + "</button>"; }).join("") + "</div>" : "") +
        (opts.posts.write ? '<button type="button" class="go" data-pwrite>' + esc(T.write) + "</button>" : "") + "</div>" +
        (!ok ? '<p class="muted">' + esc(P === "fail" ? T.postFail : T.loading) + "</p>" : L.map(function (p) {
          var meta = [p.author, p.date ? new Date(p.date).toLocaleDateString(lang === "en" ? "en-US" : "ko-KR") : ""].concat([["likes", p.likes], ["comments", p.comments], ["views", p.views]].map(function (m) { return m[1] ? T[m[0]] + " " + m[1] : ""; })).filter(Boolean);
          return '<button type="button" class="po" data-post="' + attr(p.id) + '"><span class="w">' + (p.notice || p.category ? '<i class="' + (p.notice ? "nt" : "") + '">' + esc(p.notice ? T.notice : p.category) + "</i>" : "") + "<strong>" + esc(p.title) + "</strong>" +
            (p.summary ? "<span>" + esc(p.summary) + "</span>" : "") + "<small>" + meta.map(esc).join(" · ") + "</small></span>" + (/^https:\/\//.test(p.image || "") ? '<img src="' + attr(p.image) + '" alt="" loading="lazy">' : "") + "</button>";
        }).join("") || '<div class="none"><p><b>' + esc(T.noPosts) + "</b></p><p>" + esc(T.noPosts2) + "</p></div>");
    }

    // ------------------------------------------------ 읽기: 정리 글 목록 + 그림 (게임 준비·방법·정보 공용)
    function readIdx() { return Math.max(0, Math.min(chapters().length - 1, state.read[state.tab] || 0)); }
    // 장면 속 구성물이 모두 그림이면 도식 대신 그림을 크게 보여 준다 (단계 = 그림 한 장과 설명)
    function isGallery(s) {
      var a = state.content.assets;
      return !!(isScene(s) && s.type === "layout" && !s.verdict && Array.isArray(s.items) && s.items.length && s.items.length <= 6 &&
        s.items.every(function (i) { return i.asset_code && imageOf(a, i.asset_code) && !i.mark; }) && !stepsOf(s).some(function (x) { return x.add && x.add.length; }));
    }
    // 규칙서 종이 위에 그려진 그림은 둘레를 같은 종이 색으로 깐다. class 속성을 닫고 style 을 붙인다
    function onPaper(code) {
      var c = ((state.content.ui || {}).paper || {})[code];
      return /^#[0-9a-f]{6}$/.test(c || "") ? ' pap" style="background:' + c + '"' : '"';
    }
    function galleryHtml(s, step) {
      var st = stepsOf(s), n = st.length, cur = st[step] || {}, on = (cur.focus && cur.focus[0]) || s.items[Math.min(step, s.items.length - 1)].id;
      if (state.galPick) on = state.galPick;
      var it = s.items.filter(function (i) { return i.id === on; })[0] || s.items[0], a = state.content.assets;
      return '<figure class="gal"><div class="big' + onPaper(it.asset_code) + ' data-asset="' + attr(it.asset_code) + '"><img src="' + attr(imageOf(a, it.asset_code)) + '" alt="' + attr(it.label) + '"></div>' +
        (s.items.length > 1 ? '<div class="th">' + s.items.map(function (i) {
          return '<button type="button" data-gal="' + attr(i.id) + '" aria-pressed="' + (i.id === it.id) + '"><span><img src="' + attr(imageOf(a, i.asset_code)) + '" alt=""></span>' + esc(i.label) + "</button>";
        }).join("") + "</div>" : "") +
        (cur.text || n > 1 ? "<figcaption><p>" + esc(cur.text || "") + "</p>" + (n > 1 ? '<span class="stp"><button type="button" data-sstep="' + (step - 1) + '"' + (step ? "" : " disabled") + ' aria-label="' + T.prev + '">←</button><button type="button" data-sstep="' + (step + 1) + '"' + (step < n - 1 ? "" : " disabled") + ' aria-label="' + T.next + '">→</button></span>' : "") + "</figcaption>" : "") + "</figure>";
    }
    function sceneHtml(c) {
      if (!isScene(c.highlight_scene)) return "";
      var st = state.steps[c.id] || 0;
      return isGallery(c.highlight_scene) ? galleryHtml(c.highlight_scene, st) : sceneBlock(c.highlight_scene, st, state.content.assets, "s" + c.id.slice(0, 6), lang, narrow());
    }
    function renderReader() {
      var box = $(".rd"), list = chapters();
      if (!box || !list.length) return;
      var i = readIdx(), c = list[i], base = state.content.game.id, old = $(".rl"), top = old ? old.scrollTop : 0;
      state.galPick = null;
      var from = function (x, tag) { return x.game_id !== base ? "<" + tag + (tag === "span" ? ' class="from"' : "") + ">" + esc(shortTitle(x.game_title)) + "</" + tag + ">" : ""; };
      box.innerHTML = '<ol class="rl">' + list.map(function (x, k) {
        return '<li><button type="button" data-read="' + k + '"' + (k === i ? ' aria-current="true"' : "") + ">" + esc(x.title) + from(x, "small") + "</button></li>";
      }).join("") + '</ol><article class="rb"><h4>' + from(c, "span") + esc(c.title) + '</h4><div data-scene="' + attr(c.id) + '">' + sceneHtml(c) + '</div><div class="md">' + inlineIcons(md(c.content_md), state.content.assets) + '</div><div class="w"></div><div class="pn">' +
        (list[i - 1] ? '<button type="button" class="lk" data-read="' + (i - 1) + '">← ' + esc(list[i - 1].title) + "</button>" : "") +
        (list[i + 1] ? '<button type="button" class="lk" data-read="' + (i + 1) + '">' + esc(list[i + 1].title) + " →</button>" : "") + "</div></article>";
      $(".rl").scrollTop = top;
      wikiBox($(".rb .w"), { type: "chapter", id: c.id, title: c.title, text: c.content_md, locked: c.locked, edited_at: c.edited_at }, function (v) {
        c.title = v.title; c.content_md = v.text; c.edited_at = v.edited_at;
        renderReader();
      });
    }
    function readAt(i, scroll) {
      state.read[state.tab] = i;
      renderReader();
      drawLoop();
      if (scroll) $(".rb").scrollIntoView({ block: "start", behavior: "smooth" });
    }

    // ------------------------------------------------ 게임 준비: 준비가 끝난 테이블 그림 + 번호
    // ui.table = { images: {"2": 코드, "3": 코드, ...} 또는 image: 코드, ratio: 세로/가로, pins: [{ x, y | pos: {"2":[x,y]}, name, ch: 정리 글 번호, asset: 구성물 코드, text: [..] 또는 {"2":[..]} }] }
    var TILT = 24 * Math.PI / 180, G = null;
    function pinsNow() { return (ui().table && ui().table.pins) || []; }
    //   그림이 하나뿐이면 counts: ["2","3","4"], note: { "2": 그 인원에서 다른 점 한 줄 }, pins[].by: { "2": 그 구성물에서 다른 점 }
    function counts() { var t = ui().table || {}; return t.images ? Object.keys(t.images) : t.counts || []; }
    function countNow() { var c = counts(), t = ui().table || {}; return c.indexOf(state.count) >= 0 ? state.count : t.images ? c[0] : c.filter(function (n) { return +n <= 4; }).pop() || c[0]; }
    function noteNow() { var t = ui().table; return (t.note && t.note[countNow()]) || ""; }
    function pinPos(p) { return p.pos ? p.pos[countNow()] || [50, 50] : [p.x, p.y]; }
    function chapterOf(p) { return chapters("setup").filter(function (c) { return c.game_id === state.content.game.id && c.step_order === p.ch; })[0]; }
    function pinName(p) { var c = chapterOf(p); return p.name || (c && c.title) || ""; }
    // 설명은 정리 글에서 바로 가져온다 (이용자가 글을 고치면 여기도 바뀐다). 따로 적어 둔 text 가 있으면 그것
    function pinText(p) {
      if (p.text) return (Array.isArray(p.text) ? p.text : p.text[countNow()] || []).map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("");
      var c = chapterOf(p);
      return c ? '<div class="md">' + md(c.content_md) + "</div>" : "";
    }
    function stageHtml() {
      var c = counts(), t = ui().table;
      return '<div class="stage' + (t.tag ? " " + t.tag : "") + '"><div class="cam"><img src="' + attr(pic(t.images ? t.images[countNow()] : t.image)) + '" alt="' + attr(T.tableAlt) + '" draggable="false"><div class="pins"></div></div>' +
        '<div class="hud">' + (c.length > 1 ? '<div class="seg" role="group" aria-label="' + T.players + '">' + c.map(function (n) { return '<button type="button" data-count="' + n + '" aria-pressed="' + (n === countNow()) + '">' + n + T.nPlayers + "</button>"; }).join("") + "</div>" : "<span></span>") +
        '<button type="button" class="ghost" data-whole hidden>' + esc(T.whole) + '</button></div><div class="tip" hidden></div></div>' +
        '<div class="foot"><p></p><button type="button" class="go" data-start>' + esc(T.start) + "</button></div>";
    }
    function project(px, py) { // 테이블 % → 무대 좌표
      var x = (px / 100 - 0.5) * G.w, y = (py / 100 - 0.5) * G.h, k = G.p / (G.p - y * Math.sin(TILT));
      return [G.cx + x * k, G.cy + y * Math.cos(TILT) * k];
    }
    function fitStage() {
      var s = $(".stage");
      if (!s || !s.clientWidth) return;
      var W = s.clientWidth, H = s.clientHeight, r = ui().table.ratio || 0.5412, sm = W <= 640;
      var w = sm ? H * 0.9 / r : Math.min(W * 0.97, H * 0.93 / r / Math.cos(TILT));
      G = { W: W, H: H, w: w, h: w * r, p: w * 1.7, cx: sm ? w * 0.52 : W / 2, cy: sm ? H * 0.54 : H * 0.5, sm: sm };
      var im = $(".cam>img");
      im.style.cssText = "width:" + w + "px;height:" + G.h + "px;left:" + (G.cx - w / 2) + "px;top:" + (G.cy - G.h / 2) + "px;transform:perspective(" + G.p + "px) rotateX(" + TILT + "rad)";
      drawPins(); camera();
    }
    function camera(drag) {
      var z = 1, x = 0, y = 0, P = pinsNow(), cam = $(".cam");
      if (state.pin === null) { state.pan = Math.min(0, Math.max(-Math.max(0, G.w * 1.06 - G.W), state.pan)); if (G.sm) x = state.pan; }
      else {
        var q = project.apply(null, pinPos(P[state.pin]));
        z = P[state.pin].zoom || (G.sm ? 1.5 : 2);
        x = G.W * (G.sm ? 0.5 : 0.3) - q[0] * z; y = G.H * (G.sm ? 0.28 : 0.5) - q[1] * z;
        if (!G.sm) y = Math.min(G.H * 0.12, Math.max(G.H * 0.9 - G.H * z, y));
      }
      cam.classList.toggle("drag", !!drag);
      cam.style.transform = "translate(" + x + "px," + y + "px) scale(" + z + ")";
      $$(".pin").forEach(function (b) { b.style.transform = "scale(" + 1 / z + ")"; });
    }
    function drawPins() {
      $(".pins").innerHTML = pinsNow().map(function (p, i) {
        var q = project.apply(null, pinPos(p));
        return '<button type="button" class="pin' + (state.pin === i ? " on" : state.seen[i] ? " seen" : "") + '" data-pin="' + i + '" style="left:' + q[0] + "px;top:" + q[1] + 'px" aria-label="' + (i + 1) + ". " + attr(pinName(p)) + '" title="' + attr(pinName(p)) + '"><i>' + (i + 1) + "</i></button>";
      }).join("");
      var n = Object.keys(state.seen).length, all = pinsNow().length;
      var hint = !n ? T.pinHint : n < all ? T.pinSome.replace("{a}", all).replace("{n}", n) : T.pinAll, note = noteNow();
      $(".foot p").innerHTML = (note ? "<b>" + esc(countNow() + T.nPlayers) + "</b> " + esc(note) + "<br>" : "") + "<span>" + esc(hint) + "</span>";
    }
    function drawTip() {
      var t = $(".tip"), p = pinsNow()[state.pin];
      $("[data-whole]").hidden = t.hidden = !p;
      if (!p) return;
      t.innerHTML = '<button type="button" class="x" data-tip="close" aria-label="' + T.close + '">×</button><h4>' + esc(pinName(p)) + "</h4>" + (p.by && p.by[countNow()] ? '<p class="by"><b>' + esc(countNow() + T.nPlayers) + "</b>" + esc(p.by[countNow()]) + "</p>" : "") + pinText(p) +
        "<footer><div>" + (chapterOf(p) ? '<button type="button" class="lk" data-tip="read">' + esc(T.howto) + "</button>" : "") +
        (p.asset && state.content.assets[p.asset] ? '<button type="button" class="lk" data-tip="asset">' + esc(T.parts) + "</button>" : "") + "</div>" +
        '<span class="stp"><button type="button" data-tip="prev" aria-label="' + T.prev + '">←</button><button type="button" data-tip="next" aria-label="' + T.next + '">→</button></span></footer>';
      t.scrollTop = 0;
    }
    function pickPin(i) { state.pin = i; if (i !== null) state.seen[i] = true; drawPins(); camera(); drawTip(); }
    dragPieces($(".panel"));
    (function () { // 좁은 화면에서 테이블을 옆으로 끌기
      var sx = null, sp = 0;
      $(".panel").addEventListener("pointerdown", function (e) { if (e.target.closest(".stage") && G && G.sm && state.pin === null) { sx = e.clientX; sp = state.pan; } });
      $(".panel").addEventListener("pointermove", function (e) { if (sx !== null && $(".stage")) { state.pan = sp + e.clientX - sx; camera(true); } });
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { $(".panel").addEventListener(t, function () { sx = null; }); });
    })();

    // ------------------------------------------------ 게임 방법
    // ui.turn = [{ t: 이름, ch: 정리 글 번호 }]  차례 순서 한 줄. 누르면 아래 글이 그 단계로 간다
    // ui.rail = 카드를 칸에 놓고 미는 게임(아크 노바): { slots, order, acts: [{name, img, res: [[제목, 설명] × 세기], opts, rules, tags, brk, asset}], track, boost, loop }
    // ui.end  = 게임 끝 한눈에: { tab, img, title, text: [], path: [[제목, 설명]], more: { title, list } }
    function playHtml() {
      var u = ui(), v = [];
      if (u.rail || u.play) v.push(["turn", T.myTurn]);
      if (u.end) v.push(["end", u.end.tab || T.gameEnd]);
      if (v.length) v.push(["all", T.allRules]);
      if (!state.view || !v.some(function (x) { return x[0] === state.view; })) state.view = v.length ? v[0][0] : "all";
      return (v.length ? '<div class="bar"><div class="sx"><div class="trk" role="group">' + v.map(function (x) { return '<button type="button" data-view="' + x[0] + '" aria-pressed="' + (x[0] === state.view) + '">' + esc(x[1]) + "</button>"; }).join("") + "</div></div>" + (state.view === "turn" ? '<button type="button" class="lk" data-reset>' + esc(u.play ? T.again : T.reset) + "</button>" : "") + "</div>" : "") +
        (state.view === "turn" && u.play ? (u.play.sides ? '<div class="who" role="group" aria-label="' + attr(T.who) + '">' + [u.play].concat(u.play.sides).map(function (x, i) { return '<button type="button" data-side="' + i + '" aria-pressed="' + (i === (state.side || 0)) + '">' + (x.face ? '<img src="' + attr(pic(x.face)) + '" alt="">' : "") + esc(x.who) + "</button>"; }).join("") + "</div>" : "") + '<ol class="loop"></ol><div class="felt" style="overflow:visible"><ul class="tray"></ul><div class="say"></div><div class="pl"><div class="eye"><div></div></div><div class="pcs"></div></div></div><div class="res"></div>' :
          state.view === "turn" ? '<ol class="loop"></ol><div class="felt"><div class="rail"></div><div class="brk"></div></div><div class="res"></div>' :
          state.view === "end" ? '<div class="endv"></div>' : u.turn ? '<ol class="loop" style="padding-top:12px"></ol>' : "");
    }
    function drawPlay() {
      var u = ui();
      if (state.view === "all") { drawLoop(); return; }
      var rd = $(".rd"); if (rd) rd.remove();
      if (state.view === "end") {
        var e = u.end;
        $(".endv").innerHTML = '<div class="meet">' + (pic(e.img) ? '<img src="' + attr(pic(e.img)) + '" alt="">' : "") + "<div><h4>" + esc(e.title) + "</h4>" + e.text.map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("") + '</div></div><ol class="path">' +
          e.path.map(function (p) { return "<li><b>" + esc(p[0]) + "</b><span>" + esc(p[1]) + "</span></li>"; }).join("") + "</ol>" +
          (e.more ? '<div class="six"><h4>' + esc(e.more.title) + "</h4><ol>" + e.more.list.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol></div>" : "");
        return;
      }
      if (u.play) { if (!state.play) playStart(); drawTry(true); return; }
      var r = u.rail, w = 100 / r.slots;
      if (!state.rail) state.rail = { order: r.order.slice(), act: null, x: 0, step: 0, brk: 0, used: 0 };
      $(".rail").innerHTML = r.order.map(function (_, i) { return '<div class="slot" style="left:' + (0.8 + i * (w - 0.1)) + "%;width:" + (w - 1.6) + '%"><b>' + (i + 1) + "</b></div>"; }).join("") +
        r.acts.map(function (a, i) { return '<button type="button" class="act" data-act="' + i + '" style="width:' + (w - 1.6) + '%" aria-label="' + attr(a.name) + '"><img src="' + attr(pic(a.img)) + '" alt=""></button>'; }).join("");
      $(".brk").innerHTML = r.track ? "<span>" + esc(r.track.label) + '</span><div><img src="' + attr(pic(r.track.img)) + '" alt=""><img class="tk" src="' + attr(pic(r.track.token)) + '" alt=""></div>' : "";
      drawRail();
    }
    function drawLoop() {
      var box = $(".loop"), t = ui().turn;
      if (!box || !t || state.view !== "all" || state.tab !== "how_to_play") return;
      var c = chapters()[readIdx()], cur = c && c.game_id === state.content.game.id ? c.step_order : -1;
      box.innerHTML = t.map(function (s) { return '<li class="' + (s.ch === cur ? "now" : "") + '"><button type="button" data-turn="' + s.ch + '">' + esc(s.t) + "</button></li>"; }).join("");
    }
    // 차례 단계를 누르면 그때 챙길 규칙만 짧게 (tips: 단계마다 [문장, ...], 끝에 숫자가 있으면 정리 글 번호)
    function tipsOf(i) { var p = thePlay() || ui().rail; return (p && p.tips && p.tips[i]) || null; }
    function loopLi(t, i, cls) {
      return '<li class="' + cls + '">' + (tipsOf(i) ? '<button type="button" data-lstep="' + i + '" aria-expanded="' + (state.lstep === i) + '">' + esc(t) + "</button>" : esc(t)) + "</li>";
    }
    function drawLtip() {
      var L = $(".loop"), old = $(".ltip"), i = state.lstep, tp = tipsOf(i);
      if (old) old.remove();
      $$(".loop [data-lstep]").forEach(function (b) { b.setAttribute("aria-expanded", +b.dataset.lstep === i); });
      if (!L || !tp || state.view !== "turn") return;
      var ch = tp.filter(function (x) { return typeof x === "number"; })[0], n = L.children.length, w = L.parentNode.clientWidth, box = document.createElement("div");
      box.className = "ltip";
      box.innerHTML = '<button type="button" class="x" data-lclose aria-label="' + T.close + '">×</button><h4>' + esc(L.children[i].textContent) + "</h4><ul>" + tp.filter(function (x) { return typeof x === "string"; }).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
        (ch ? '<button type="button" class="lk" data-goto="how_to_play|' + chapters("how_to_play").findIndex(function (c) { return c.game_id === state.content.game.id && c.step_order === ch; }) + '">' + esc(T.howtoRule) + "</button>" : "");
      L.insertAdjacentElement("afterend", box);
      var x = 20 + (w - 40) * (i + 0.5) / n, bw = box.offsetWidth, l = Math.max(12, Math.min(x - bw / 2, w - bw - 12));
      box.style.left = l + "px"; box.style.top = L.offsetTop + L.offsetHeight - 4 + "px"; box.style.setProperty("--ax", x - l + "px");
    }
    function railCards(tags) {
      return (hasCards() ? state.content.cards : []).map(function (c) { return { c: c, n: tags.reduce(function (m, t, i) { return (c.tags || []).indexOf(t) >= 0 ? m + tags.length - i : m; }, 0) }; })
        .filter(function (o) { return o.n; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3)
        .map(function (o) { return '<button type="button" class="ql" data-faq="' + attr(o.c.id) + '">' + esc(o.c.question) + "</button>"; }).join("");
    }
    function drawRail() {
      var r = ui().rail, s = state.rail, w = 100 / r.slots, a = r.acts[s.act], tk = r.track;
      $(".loop").innerHTML = r.loop.map(function (t, i) { return loopLi(t, i, i < s.step ? "done" : i === s.step ? "now" : ""); }).join(""); drawLtip();
      $(".rail").classList.toggle("has", !!a && s.step < 4);
      $$(".act").forEach(function (b) { var id = +b.getAttribute("data-act"); b.style.left = 0.8 + s.order.indexOf(id) * (w - 0.1) + "%"; b.classList.toggle("on", id === s.act && s.step < 4); });
      if (tk) $(".tk").style.left = tk.start - s.brk * tk.step + "%";
      var felt = $(".felt"), over = felt.scrollWidth - felt.clientWidth;
      if (over > 0 && a) felt.scrollTo({ left: over * (s.step === 4 ? 1 : s.order.indexOf(s.act) / (r.slots - 1)), behavior: "smooth" }); // 좁은 화면: 움직이는 것을 따라간다
      var box = $(".res");
      if (!a) { box.innerHTML = "<div><h4>" + esc(r.intro[0]) + "</h4><p>" + esc(r.intro[1]) + "</p></div><div><h5>" + esc(T.confusing) + "</h5>" + railCards(r.introTags) + "</div>"; return; }
      var x = s.step > 2 ? s.used : s.order.indexOf(s.act) + 1 + s.x, res = a.res[Math.min(x, a.res.length) - 1], can = res[2] !== 0;
      var fill = function (t) { return esc(String(t).replace(/\{x\}/g, x)); };
      var mv = a.brk === "x" ? x : a.brk || 0, full = tk && s.brk === tk.len;
      var h = [0, fill(a.name + " " + r.power), fill(res[0]), esc(r.push[0]), full ? esc(tk.full[0]) : mv ? esc(tk.moved.replace("{n}", mv)) : esc(tk.still)][s.step];
      var p = [0, x > r.slots ? esc(r.boost.over) : esc(r.boost.text.replace("{n}", s.order.indexOf(s.act) + 1)), fill(res[1]), esc(r.push[1]), esc(full ? tk.full[1] : tk.note)][s.step];
      box.innerHTML = '<div aria-live="polite"><h4>' + h + "</h4>" +
        (a.opts && s.step === 2 && can ? '<ul class="opts">' + a.opts.map(function (o) { return '<li class="' + (o[0] > x ? "off" : "") + '"><b>' + o[0] + "</b>" + esc(o[1]) + "</li>"; }).join("") + "</ul>" : "") +
        (p ? "<p>" + p + "</p>" : "") + '<div class="ctl">' +
        (s.step === 1 ? '<span class="xs"><img src="' + attr(pic(r.boost.img)) + '" alt="' + attr(r.boost.name) + '"><button type="button" data-x="-1" aria-label="' + attr(r.boost.name) + ' −"' + (s.x ? "" : " disabled") + ">−</button>" + s.x + r.boost.unit + '<button type="button" data-x="1" aria-label="' + attr(r.boost.name) + ' +"' + (s.x < r.boost.max ? "" : " disabled") + ">+</button></span>" : "") +
        '<button type="button" class="go" data-rnext' + (s.step === 2 && !can ? " disabled" : "") + ">" + fill(r.btn[s.step]) + "</button>" +
        (s.step === 2 && !can ? '<button type="button" class="lk" data-rback>' + esc(r.back) + "</button>" : "") +
        (a.asset ? '<button type="button" class="lk" data-asset="' + attr(a.asset) + '">' + esc(T.parts) + "</button>" : "") + "</div></div>" +
        "<div><h5>" + esc(a.name) + "</h5><ul>" + a.rules.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul><h5>" + esc(T.confusing) + "</h5>" + railCards(a.tags) + "</div>";
    }
    function railNext() {
      var r = ui().rail, s = state.rail, a = r.acts[s.act], tk = r.track;
      if (s.step === 1) s.step = 2;
      else if (s.step === 2) { // 카드 밀기: 쓴 카드를 1번 칸으로, 왼쪽에 있던 카드는 한 칸씩 오른쪽으로
        s.used = s.order.indexOf(s.act) + 1 + s.x; s.step = 3;
        s.order = [s.act].concat(s.order.filter(function (i) { return i !== s.act; }));
      } else if (s.step === 3) { s.step = 4; s.brk = Math.min(tk.len, s.brk + (a.brk === "x" ? s.used : a.brk || 0)); }
      else { s.act = null; s.x = 0; s.step = 0; if (s.brk === tk.len) s.brk = 0; }
      drawRail();
    }

    // ui.play = 판 위에서 한 차례 해 보기 (모양은 widget/README.md '차례 해 보기')
    //   판(board) 그림 위를 카메라가 옮겨 다니고, 수치판(counts)이 행동마다 바뀐다
    //   sides: 진영이나 캐릭터마다 다른 것만 적고, 나머지는 바탕 play 것을 그대로 쓴다
    function thePlay() {
      var p = ui().play, d = p && p.sides && p.sides[(state.side || 0) - 1];
      if (!d) return p;
      if (!d._all) { var o = {}, k; for (k in p) o[k] = p[k]; for (k in d) o[k] = d[k]; Object.defineProperty(d, "_all", { value: o }); }
      return d._all;
    }
    function playStart() {
      var v = {};
      thePlay().counts.forEach(function (c) { v[c.k] = c.v; });
      state.play = { v: v, diff: {}, act: null, out: null, path: [], i: 0, puts: (thePlay().puts || []).slice(), fresh: 0, log: [] };
    }
    // 해 보기에서 한 일을 순서대로 적는다. 의견에 담겨 같은 화면을 다시 만드는 데 쓴다 (replayPlay)
    function jot(op) { var g = state.play.log; if (g && g.length < 400) g.push(op); else state.play.log = null; }
    // 수치 하나가 얼마나 바뀌나: 숫자이거나 "tr+mp" 처럼 다른 수치의 합. "a?b" 는 a 가 있을 때만 b
    // 다른 수치를 더할 때 그 수치가 표(show 에 숫자)로 보이면 보이는 값을 쓴다 (수입 칸 15 → 수준 3)
    function shown(k, v) { var c = thePlay().counts.filter(function (x) { return x.k === k; })[0], t = c && c.show && c.show[v[k]]; return typeof t === "number" ? t : v[k]; }
    function amount(d, v) { return typeof d === "number" ? d : String(d).split("+").reduce(function (n, k) { var q = k.split("?"), x = q[1] || k; return n + (q[1] && !v[q[0]] ? 0 : x in v ? shown(x, v) : +x || 0); }, 0); }
    function applyStep(st, v) {
      var o = {}, k; for (k in v) o[k] = v[k];
      for (k in st.d || {}) o[k] = v[k] + amount(st.d[k], v);
      for (k in st.set || {}) o[k] = Array.isArray(st.set[k]) ? st.set[k][v[k]] : st.set[k]; // 배열이면 지금 값으로 찾는다
      for (k in st.least || {}) if (o[k] < st.least[k]) o[k] = st.least[k]; // 모자라도 더 내려가지 않는 값
      thePlay().counts.forEach(function (c) { if (c.max !== undefined && o[c.k] > c.max) o[c.k] = c.max; });
      return o;
    }
    function low(k) { return thePlay().counts.filter(function (c) { return c.k === k; })[0].min || 0; }
    // 이 단계들을 끝까지 할 수 있나. 못 하면 모자란 것 { k, n }. 고르는 단계는 하나라도 되면 된다
    function lacking(steps, v) {
      for (var i = 0; i < steps.length; i++) {
        if (i && !fits(steps[i], v)) continue; // 지금과 안 맞는 단계는 건너뛴다
        var was = v; v = applyStep(steps[i], v);
        for (var k in v) if (v[k] < low(k) && v[k] < was[k]) return { k: k, n: low(k) - v[k] };
        if (steps[i].pick) {
          var all = steps[i].pick.filter(function (o) { return fits(o, v); }).map(function (o) { return lacking([o], v); });
          if (all.every(Boolean)) return all[0] || { say: steps[i].none || T.cantNow };
        }
      }
      return null;
    }
    // 지금 단계의 이 선택을 못 하는 이유. 행동의 첫 단계는 미리 보기라 그 비용까지 함께 본다
    function pickLack(o) { var s = state.play; return lacking(s.act !== null && !s.i ? [{ d: s.path[0].d, set: s.path[0].set }, o] : [o], s.v); }
    // when: { 수치: 값 } 이 지금과 맞는 선택만 나온다 (말이 있는 곳에 따라 갈 수 있는 곳이 다를 때)
    // 값 대신 ">=3 <=cc" 처럼 글로 쓰면 숫자나 다른 수치와 견준다
    function fits(o, v) {
      for (var k in o.when || {}) {
        var w = o.when[k];
        if (typeof w !== "string") { if ([].concat(w).indexOf(v[k]) < 0) return false; continue; }
        if (!w.split(" ").every(function (c) { var m = /^([<>]=?)(.+)$/.exec(c), n = m[2] in v ? v[m[2]] : +m[2], x = v[k]; return m[1] === ">" ? x > n : m[1] === "<" ? x < n : m[1] === ">=" ? x >= n : x <= n; })) return false;
      }
      return true;
    }
    function lackText(l) { if (l.say) return l.say; var c = thePlay().counts.filter(function (x) { return x.k === l.k; })[0]; return c.spent ? c.spent : l.k === thePlay().per ? thePlay().spent : T.short.replace("{k}", c.name).replace("{n}", l.n); }
    function costText(steps) { // 고르기 전에 보이는 비용
      var u = thePlay(), out = [];
      steps.forEach(function (st, i) { if (i && !fits(st, state.play.v)) return; for (var k in st.d || {}) if (st.d[k] < 0 && k !== u.per && u.counts.some(function (c) { return c.k === k && !c.spent && !c.hide; })) out.push(u.counts.filter(function (c) { return c.k === k; })[0].name + " " + -st.d[k]); });
      return out.join(", ");
    }
    function enterStep() {
      var s = state.play, st = s.path[s.i], was = s.v;
      if (s.act !== null && s.i === 1) s.v = applyStep(s.path[0], was); // 첫 단계는 미리 보기라, 넘어올 때 비용을 낸다
      s.v = applyStep(st, s.v); s.diff = {}; s.fresh = 0; s.spot = null;
      for (var k in s.v) if (s.v[k] !== was[k]) s.diff[k] = s.v[k] - was[k];
      if (st.wipe) s.puts = (thePlay().puts || []).slice(); // 말을 모두 거둔다
      (st.off || []).forEach(function (p) { // 그 자리의 말을 치운다
        for (var i = s.puts.length - 1, n = p.n || 1; i >= 0 && n; i--) if (s.puts[i].img === p.img && Math.abs(s.puts[i].at[0] - p.at[0]) + Math.abs(s.puts[i].at[1] - p.at[1]) < (p.r || 5)) { s.puts.splice(i, 1); n--; }
      });
      (st.put || []).forEach(function (p, i) { // 같은 말을 또 놓으면 다음 자리(ats)에
        var at = !i && s.chose || freeAts(p)[0];
        if (p.move) s.puts = s.puts.filter(function (x) { return x.img !== p.img; }); // 하나뿐인 말은 옮긴다
        s.puts.push({ img: p.img, on: p.on || st.img, w: p.w, at: at }); s.fresh++; s.spot = at;
      });
      s.chose = s.bad = null;
      if (!st.pick) skipSteps(s.v);
    }
    // 이 말을 놓을 수 있는 빈 자리들. 다 찼으면 처음부터 다시
    function freeAts(p) {
      var all = p.ats || [p.at], free = all.filter(function (a) { return !state.play.puts.some(function (x) { return x.img === p.img && Math.abs(x.at[0] - a[0]) + Math.abs(x.at[1] - a[1]) < 1; }); });
      return free.length ? free : all;
    }
    // 지금 단계에서 판 위에 바로 누를 수 있는 자리들
    //   { at, w 폭 %, tag 이름표, img 놓을 말, pick 고르기 번호(없으면 다음 단계), no: [제목, 설명] 이면 안 되는 이유 }
    function playSpots() {
      var u = thePlay(), s = state.play, st = s.path[s.i], out = [], on = st && (st.img || u.board);
      if (!st || s.act === null && !st.pick) return out;
      var from = function (o, pick, tag, no) {
        if (o.spot === 0) return;
        var p = (o.put || []).filter(function (x) { return (x.on || o.img || u.board) === on; })[0];
        if (p) (o.one ? freeAts(p).slice(0, 1) : freeAts(p)).forEach(function (at) { out.push({ at: at, w: o.sw || p.w * 1.2, tag: tag, img: p.img, pick: pick, no: no, quiet: o.quiet }); });
        else if (o.at && (o.img || u.board) === on && o.ring !== 0) out.push({ at: o.at, w: o.sw || Math.min(o.ring || 6, 9), tag: tag, pick: pick, no: no, quiet: o.quiet });
      };
      if (st.pick) {
        st.pick.forEach(function (o, i) { if (!fits(o, s.v)) return; var l = pickLack(o), c = costText([o]); from(o, i, o.tag || o.name, l ? [lackText(l), o.name + (c ? ": " + c : "")] : null); });
        // 두 선택이 같은 자리면 판에서는 가를 수 없으니 단추로 고른다
        if (out.some(function (a, i) { return out.some(function (b, j) { return i !== j && a.pick !== b.pick && a.at[0] === b.at[0] && a.at[1] === b.at[1]; }); })) out = [];
        (st.no || []).forEach(function (n) { if (fits(n, s.v)) n.ats.forEach(function (at) { out.push({ at: at, w: n.w || (out[0] || {}).w || 6, no: [n.h, n.p], name: n.name }); }); });
      } else if (s.i < s.path.length - 1 && !(!s.i && lacking(s.path, s.v))) {
        var nx = s.path[s.i + 1];
        if (nx.put && (nx.img || u.board) === on) from(nx);
        if (!out.length && st.at && st.ring !== 0) out.push({ at: st.at, w: st.ring || 9 });
      }
      // 놓는 말이 여러 가지면 말 그림으로 가르고, 이름표는 선택마다 한 번만
      var kinds = {}, seen = {};
      out.forEach(function (q) { if (q.img && !q.no) kinds[q.img] = 1; });
      if (Object.keys(kinds).length > 1) out.forEach(function (q) { q.show = !!q.img; if (q.no) return; if (seen[q.pick]) q.quiet = 1; seen[q.pick] = 1; });
      return out;
    }
    function playSpot(n) {
      var s = state.play, q = playSpots()[n];
      if (!q) return;
      if (q.no) { s.bad = q.no; drawTry(); return; }
      s.chose = q.img ? q.at : null;
      if (s.chose) jot(["c", s.chose]);
      if (q.pick === undefined) playNext(); else playPick(q.pick);
    }
    // 말을 끌어 판 위에 놓기. 놓은 곳에서 가장 가까운 자리를 고른다
    function dragPieces(root) {
      var g = null, ate = 0, near = function (e) {
        var best = null, m = 1e9;
        $$(".spot").forEach(function (b) { var q = b.getBoundingClientRect(), d = Math.hypot(q.left + q.width / 2 - e.clientX, q.top + q.height / 2 - e.clientY); if (d < Math.max(34, q.width * 0.8) && d < m) { m = d; best = b; } });
        return best;
      }, end = function (e) {
        var was = g; g = null;
        if (!was || !was.el) return;
        was.el.remove(); ate = Date.now();
        var b = e.type === "pointerup" ? near(e) : null;
        var go = $(".say [data-pnext]"), eye = $(".eye").getBoundingClientRect(); // 자리가 따로 없는 행동은 판 위에 놓으면 바로 한다
        if (b) playSpot(+b.dataset.spot);
        else if (e.type === "pointerup" && go && !go.disabled && !$(".spot") && e.clientX > eye.left && e.clientX < eye.right && e.clientY > eye.top && e.clientY < eye.bottom) playNext();
      };
      root.addEventListener("click", function (e) { if (Date.now() - ate < 80) { e.stopPropagation(); e.preventDefault(); } }, true); // 끌기 끝의 클릭은 버린다
      root.addEventListener("dragstart", function (e) { if (e.target.closest(".pc")) e.preventDefault(); });
      root.addEventListener("pointerdown", function (e) {
        var b = e.target.closest(".pc");
        if (b && !b.disabled && !e.button) g = { i: +b.dataset.play, src: b.querySelector("img").src, x: e.clientX, y: e.clientY };
      });
      root.addEventListener("pointermove", function (e) {
        if (!g) return;
        if (!g.el) {
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
          g.el = document.createElement("img"); g.el.className = "hold"; g.el.src = g.src; g.el.alt = "";
          root.appendChild(g.el); root.setPointerCapture(e.pointerId);
          playGo("act", g.i, true);
        }
        var f = root.getBoundingClientRect(); // 창 안에 떠 있어도 맞도록 판 기준으로 둔다
        g.el.style.left = e.clientX - f.left + "px"; g.el.style.top = e.clientY - f.top + "px";
        var b = near(e); $$(".spot").forEach(function (x) { x.classList.toggle("on", x === b); });
      });
      root.addEventListener("pointerup", end); root.addEventListener("pointercancel", end);
    }
    function playGo(kind, i, held) { // 행동(act) 이나 차례 끝(out) 고르기
      var s = state.play;
      jot([kind, i]);
      s[kind] = i; s[kind === "act" ? "out" : "act"] = null; s.path = thePlay()[kind === "act" ? "acts" : "outs"][i].steps.slice(); s.i = 0; s.diff = {}; s.fresh = 0; s.bad = s.chose = null;
      if (kind === "out") enterStep();
      drawTry(); if (!held) bringRes();
    }
    // when 이 안 맞는 다음 단계는 건너뛴다
    function skipSteps(v) { var s = state.play; while (s.path[s.i + 1] && !fits(s.path[s.i + 1], v)) s.path.splice(s.i + 1, 1); }
    function playNext() {
      var s = state.play;
      jot(["n"]);
      if (s.act !== null && !s.i) skipSteps(applyStep(s.path[0], s.v));
      if (s.i < s.path.length - 1) { s.i++; enterStep(); } else { s.act = s.out = null; s.path = []; s.i = 0; s.diff = {}; s.fresh = 0; }
      drawTry(); bringRes();
    }
    function playPick(n) {
      var s = state.play, st = s.path[s.i];
      jot(["p", n]);
      s.path.splice(s.i + 1, 0, st.pick[n]); s.i++; enterStep(); drawTry(); bringRes();
    }
    function bringRes() { if (narrow() && !opts.replay) $(".tray").scrollIntoView({ block: "start", behavior: "smooth" }); }
    function drawCam(first) {
      var u = thePlay(), s = state.play, st = s.path[s.i] || {}, code = st.img || u.board, cam = $(".eye"), box = cam.firstChild, src = pic(code);
      var im = box.querySelector("img"), view = !st.at && !st.z && !st.img && u.view || {}, at0 = st.at || (s.fresh ? s.spot : null);
      if (!im || im.getAttribute("src") !== src) {
        box.style.transition = "none"; box.innerHTML = '<img src="' + attr(src) + '" alt="">'; im = box.firstChild;
      } else if (first) box.style.transition = "none";
      $$(".put,.ring,.spot").forEach(function (e) { e.remove(); });
      var html = "", n = s.puts.length, sp = playSpots();
      cam.classList.toggle("dim", sp.some(function (q) { return q.pick !== undefined; }));
      s.puts.forEach(function (p, i) { if ((p.on || u.board) === code) html += '<img class="put' + (i >= n - s.fresh ? " new" : "") + '" src="' + attr(pic(p.img)) + '" alt="" style="left:' + p.at[0] + "%;top:" + p.at[1] + "%;width:" + p.w + '%">'; });
      sp.forEach(function (q, i) {
        html += '<button type="button" class="spot' + (q.no ? " no" : "") + (q.show ? " show" : "") + '" data-spot="' + i + '" data-w="' + q.w + '" aria-label="' + attr(q.no ? (q.name || q.tag || "") + " " + q.no[0] : q.tag || T.doIt) + '" style="left:' + q.at[0] + "%;top:" + q.at[1] + '%">' + (q.img && !q.no ? '<img src="' + attr(pic(q.img)) + '" alt="">' : "") + (q.tag && !q.no && !q.quiet ? "<em>" + esc(q.tag) + '</em><i class="ln"></i>' : "") + "</button>";
      });
      if (at0 && st.ring !== 0 && !sp.length) html += '<span class="ring" style="left:' + at0[0] + "%;top:" + at0[1] + "%;width:" + (st.ring || 9) + '%;aspect-ratio:1"></span>';
      box.insertAdjacentHTML("beforeend", html);
      var place = function () {
        if (!im.naturalWidth || !im.isConnected) return;
        var W = cam.clientWidth, H = cam.clientHeight, q = im.naturalWidth / im.naturalHeight, w = Math.min(W, H * q), h = w / q, z = st.z || view.z || 1, at = at0 || view.at || [50, 50];
        var good = sp.filter(function (q) { return !q.no; });
        if (good.length && good[0].pick !== undefined) { // 고를 자리가 모두 들어오게 가운데와 확대를 맞춘다
          var xs = good.map(function (q) { return q.at[0]; }), ys = good.map(function (q) { return q.at[1]; }), x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
          at = [(x0 + x1) / 2, (y0 + y1) / 2]; z = Math.max(1, Math.min(z * (narrow() ? 1.8 : 1.4), (W - 84) / (w * (x1 - x0) / 100 || 1), (H - 96) / (h * (y1 - y0) / 100 || 1)));
        }
        var pos = function (V, size, c) { return size * z <= V ? (V - size * z) / 2 : Math.min(0, Math.max(V - size * z, V / 2 - size * z * c / 100)); };
        box.style.width = w + "px"; box.style.height = h + "px";
        box.style.transform = "translate(" + pos(W, w, at[0]) + "px," + pos(H, h, at[1]) + "px) scale(" + z + ")";
        box.style.setProperty("--z", z); tagSpots(w, h, z, pos(H, h, at[1]), H, W, pos(W, w, at[0]));
        requestAnimationFrame(function () { box.style.transition = ""; });
      };
      if (im.complete) place(); else im.onload = place;
    }
    // 자리 크기는 손가락에 맞추되 옆자리와 겹치지 않게 하고, 이름표는 빈 쪽(아래, 위, 오른쪽, 한 줄 더 위. 자리가 세로로 늘어서면 오른쪽부터)에 단다. 다 막히면 올렸을 때만 보인다
    function tagSpots(w, h, z, top, H, W, left) {
      var put = [], hit = function (a, c) { return a[0] < c[2] && a[2] > c[0] && a[1] < c[3] && a[3] > c[1]; };
      var L = $$(".spot").map(function (b) { return { b: b, no: b.classList.contains("no"), x: parseFloat(b.style.left) / 100 * w * z, y: top + parseFloat(b.style.top) / 100 * h * z }; });
      L.forEach(function (o) {
        var gap = 1e9, d = o.b.dataset.w / 100 * w * z;
        L.forEach(function (q) { if (q !== o && !q.no) gap = Math.min(gap, Math.hypot(q.x - o.x, q.y - o.y)); });
        d = o.no ? d : Math.max(22, Math.min(Math.max(d, 38), gap - 5));
        o.b.style.width = d / z + "px"; o.r = d / 2; o.box = [o.x - d * 0.4, o.y - d * 0.4, o.x + d * 0.4, o.y + d * 0.4];
      });
      var good = L.filter(function (o) { return !o.no; }), column = good.length > 2 && good.every(function (o) { return Math.abs(o.x - good[0].x) < 30; });
      // 옆자리가 모두 찼을 때: 가장 가까운 빈 곳을 찾아 앉히고 선으로 잇는다. 이름표는 하나도 숨기지 않는다
      var away = function (o, em, t) {
        var near = null, dist = 1e9, x, y, d, tight, ln = o.b.querySelector(".ln");
        for (tight = 0; tight < 2 && !near; tight++) for (y = 14; y <= H - 14; y += 5) for (x = t + 3 - left; x <= W - t - 3 - left; x += 5) {
          d = Math.hypot(Math.max(0, Math.abs(x - o.x) - t), y - o.y);
          var box = [x - t, y - 12, x + t, y + 12];
          if (d >= dist || put.some(function (q) { return hit(box, q); }) || (!tight && L.some(function (q) { return !q.no && hit(box, q.box); }))) continue;
          near = [x, y, box]; dist = d;
        }
        if (!near) near = [o.x, o.y, [o.x - t, o.y - 12, o.x + t, o.y + 12]];
        var ex = Math.max(near[0] - t + 6, Math.min(near[0] + t - 6, o.x)) - o.x, ey = near[1] - o.y, a = Math.atan2(ey, ex); // 선은 이름표의 가까운 쪽에 닿는다
        put.push(near[2]);
        em.style.translate = (near[0] - o.x) / z + "px " + ey / z + "px";
        ln.style.width = Math.max(0, Math.hypot(ex, ey) - o.r) / z + "px";
        ln.style.transform = "rotate(" + a + "rad) translateX(" + o.r / z + "px)";
      };
      var lay = function (list, all) { // 이름표를 차례로 앉히고, 바로 옆에 못 앉힌 수를 돌려준다. all 이면 못 앉힌 것도 빈 곳에 앉힌다
        var mum = 0, rest = []; put = [];
        list.forEach(function (o) {
          var em = o.b.querySelector("em"), side = 0;
          if (!em) return;
          var t = em.offsetWidth * z / 2 + 1;
          var ways = [[1, o.y + o.r + 5], [-1, o.y - o.r - 28], [3, o.y - 12, o.x + o.r + 6 + t], [4, o.y - 12, o.x - o.r - 6 - t], [-2, o.y - o.r - 54], [2, o.y + o.r + 31]].concat([0.6, -0.6, 0.95, -0.95].reduce(function (a, k) { return a.concat([[1, o.y + o.r + 3, o.x + k * t], [-1, o.y - o.r - 26, o.x + k * t]]); }, []));
          if (column) ways.unshift(ways.splice(2, 1)[0]);
          ways.forEach(function (c) {
            var x = c[2] || Math.max(t + 3 - left, Math.min(W - t - 3 - left, o.x)), box = // 판 가장자리에서는 이름표를 안쪽으로 당긴다
              [x - t, c[1], x + t, c[1] + 23];
            if (side || box[1] < 2 || box[3] > H - 2 || (c[2] && (box[2] + left > W - 2 || box[0] + left < 2)) || put.some(function (q) { return hit(box, q); }) || L.some(function (q) { return q !== o && !q.no && hit(box, q.box); })) return;
            put.push(box); side = c[0]; em.style.translate = c[0] > 2 ? "" : (x - o.x) / z + "px";
          });
          o.b.classList.toggle("up", side < 0); o.b.classList.toggle("up2", side === -2); o.b.classList.toggle("rt", side === 3); o.b.classList.toggle("lt", side === 4); o.b.classList.toggle("dn2", side === 2); o.b.classList.toggle("far", !side);
          if (!side) { mum++; rest.push([o, em, t]); }
        });
        if (all) rest.forEach(function (q) { away(q[0], q[1], q[2]); });
        return mum;
      };
      // 자리가 붙어 있으면 앉히는 순서에 따라 못 앉는 이름표가 생긴다. 가장 많이 앉는 순서로 놓는다
      var by = function (f) { return L.slice().sort(function (a, b) { return f(a) - f(b); }); };
      var orders = [L, L.slice().reverse(), by(function (o) { return o.y; }), by(function (o) { return -o.y; }), by(function (o) { return o.x; }), by(function (o) { return -o.x; })], best = L, least = 1e9;
      orders.some(function (c) { var n = lay(c); if (n < least) { least = n; best = c; } return !n; });
      if (least) lay(best, true);
    }
    function drawTry(first) {
      var u = thePlay(), s = state.play, st = s.path[s.i], busy = !!st, cur = s.act !== null ? u.acts[s.act] : null, last = s.i === s.path.length - 1;
      $(".loop").innerHTML = u.loop.map(function (t, i) { var at = !busy ? 0 : st.l !== undefined ? st.l : s.out !== null ? 2 : 1; return loopLi(t, i, i < at ? "done" : i === at ? "now" : ""); }).join(""); drawLtip();
      $(".tray").innerHTML = u.counts.filter(function (c) { return !c.hide; }).map(function (c) {
        var d = s.diff[c.k], show = c.show ? c.show[s.v[c.k]] : s.v[c.k];
        return '<li class="' + (d ? (d > 0 ? "up" : "dn") : "") + '">' + (c.img ? '<img src="' + attr(pic(c.img)) + '" alt="">' : "") + "<span>" + esc(c.name) + "</span><b>" + esc(show) + "</b>" + (d && !c.show ? "<i>" + (d > 0 ? "+" : "−") + Math.abs(d) + "</i>" : "") + "</li>";
      }).join("");
      drawCam(first);
      var pcs = $(".pcs"); pcs.classList.toggle("busy", busy); pcs.classList.toggle("many", u.acts.length > 6);
      pcs.innerHTML = u.acts.map(function (a, i) {
        var l = i === s.act && s.i ? null : lacking(a.steps, s.v);
        return '<button type="button" class="pc' + (l && !busy ? " no" : "") + '" data-play="' + i + '" aria-pressed="' + (s.act === i) + '"' + (busy && s.i ? " disabled" : "") + '><img src="' + attr(pic(a.img)) + '" alt=""><span>' + esc(a.name) + "<small>" + esc(l && !busy ? lackText(l) : a.sub || costText(a.steps)) + "</small></span></button>";
      }).join("");
      var say = $(".say"), side = function (name, rules, tags) { var q = hasCards() ? railCards(tags || []) : ""; $(".res").innerHTML = (rules ? "<div><h5>" + esc(name) + "</h5><ul>" + rules.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>" : "") + (q ? "<div><h5>" + esc(T.confusing) + "</h5>" + q + "</div>" : ""); };
      say.className = "say" + (s.bad ? " bad" : "");
      if (!busy) {
        var none = u.per && s.v[u.per] < 1, t = none ? u.done : u.intro;
        say.innerHTML = '<div aria-live="polite"><h4>' + esc(t[0]) + "</h4><p>" + esc(t[1]) + '</p></div><div class="ctl">' + u.outs.map(function (o, i) { for (var k in o.unless || {}) if ([].concat(o.unless[k]).indexOf(s.v[k]) >= 0) return ""; return '<button type="button" class="' + (none && !i ? "go" : "lk") + '" data-out="' + i + '">' + esc(o.name) + "</button>"; }).join("") + "</div>";
        side(u.sideName || T.myTurn, u.rules, u.introTags);
        return;
      }
      var owner = cur || u.outs[s.out], lack = cur && !s.i ? lacking(s.path, s.v) : null, sp = playSpots(), good = sp.filter(function (q) { return !q.no; });
      // 판 위에 자리가 없는 선택만 단추로 보인다
      var rest = (st.pick || []).map(function (o, i) { return !fits(o, s.v) || sp.some(function (q) { return q.pick === i; }) ? "" : pickBtn(o, i); }).join("");
      say.innerHTML = '<div aria-live="polite"><h4>' + esc(s.bad ? s.bad[0] : st.h) + "</h4>" + (s.bad || st.p ? "<p>" + esc(s.bad ? s.bad[1] : st.p) + "</p>" : "") + (good.length && !s.bad ? '<p class="tap">' + esc(st.pick ? T.tapSpot : T.tapNext) + "</p>" : !s.bad && st.pick && lack ? '<p class="tap">' + esc(lackText(lack)) + "</p>" : "") + "</div>" +
        '<div class="ctl">' + (cur && !s.i ? '<button type="button" class="lk" data-pback>' + esc(T.other) + "</button>" : "") +
        (st.pick ? "" : '<button type="button" class="go" data-pnext' + (lack ? " disabled" : "") + ">" + esc(lack ? lackText(lack) : st.btn || (cur && !s.i ? T.doIt : last ? u.back : T.next)) + "</button>") + "</div>" +
        (rest ? '<div class="pks">' + rest + "</div>" : "");
      side(owner.name, owner.rules, owner.tags);
      if (owner.asset && $(".res>div")) $(".res>div").insertAdjacentHTML("beforeend", '<button type="button" class="lk" data-asset="' + attr(owner.asset) + '">' + esc(T.parts) + "</button>");
    }
    function pickBtn(o, i) {
      var l = pickLack(o), c = costText([o]);
      return '<button type="button" data-ppick="' + i + '"' + (l ? " disabled" : "") + ">" + esc(o.name) + (l || c ? "<small>" + esc(l ? lackText(l) : c) + "</small>" : "") + "</button>";
    }

    // ------------------------------------------------ 헷갈리는 규칙: 판정이 먼저 보이는 목록
    // 입력 칸은 적는 동안 목록을 걸러 주고, 보내면 AI 에게 묻는다
    function matchScore(c, words) {
      var s = (c.question + " " + c.headline + " " + (c.body || "") + " " + (c.tags || []).join(" ")).toLowerCase();
      return words.reduce(function (n, w) { return n + (s.indexOf(w) >= 0 || (w.length > 2 && s.indexOf(w.slice(0, -1)) >= 0) ? 1 : 0); }, 0);
    }
    function found() {
      var words = $(".ask textarea").value.toLowerCase().split(/[\s?!.,]+/).filter(function (w) { return w.length > 1; });
      if (!words.length) return state.content.cards;
      var need = words.length < 3 ? 1 : Math.ceil(words.length * 0.6);
      return state.content.cards.map(function (c) { return { c: c, n: matchScore(c, words) }; }).filter(function (o) { return o.n >= need; }).sort(function (a, b) { return b.n - a.n; }).map(function (o) { return o.c; });
    }
    // 글이 몇 개 안 되는 분류는 첫 분류에 합친다
    function kindsOf() {
      if (kindsOf.of !== state.content) {
        var by = {}, n = {};
        state.content.cards.forEach(function (c) { by[c.id] = faqKind(c); n[by[c.id]] = (n[by[c.id]] || 0) + 1; });
        Object.keys(by).forEach(function (id) { if (n[by[id]] < 3) by[id] = 0; });
        kindsOf.of = state.content; kindsOf.by = by;
      }
      return kindsOf.by;
    }
    // 많이 물어본 순서, 아직 기록이 없으면 분류마다 하나씩
    function popular() {
      var K = kindsOf(), L = state.content.cards, out = L.filter(function (c) { return c.asks > 1; }).sort(function (a, b) { return b.asks - a.asks; }).slice(0, 4);
      FAQ_KINDS.forEach(function (_, i) {
        var c = L.filter(function (x) { return K[x.id] === i && x.question.length < 28 && out.indexOf(x) < 0; })[0];
        if (c && out.length < 4) out.push(c);
      });
      return out;
    }
    // 이 판정과 이어지는 정리 글: 제목에 태그가 들어 있는 글
    function chapterFor(c) {
      var best = null;
      ["how_to_play", "setup"].forEach(function (sec) {
        chapters(sec).forEach(function (x, i) {
          var t = x.title.replace(/\s/g, ""), n = (c.tags || []).reduce(function (m, w, k) { return m + (w.length > 1 && t.indexOf(w) >= 0 ? 5 - Math.min(k, 3) : 0); }, 0);
          if (n && x.game_id === c.game_id && (!best || n > best.n)) best = { n: n, sec: sec, i: i, title: x.title };
        });
      });
      return best;
    }
    function renderFaq() {
      var box = $(".fq");
      if (!box) return;
      var base = found(), K = kindsOf(), has = function (i) { return base.filter(function (c) { return K[c.id] === i; }); };
      var tag = state.tag, L = tag !== null ? has(tag) : base, old = $(".fq .trk"), left = old ? old.parentNode.scrollLeft : 0;
      var pop = $(".ask textarea").value.trim() ? [] : popular();
      var kinds = FAQ_KINDS.map(function (_, i) { return i; }).filter(function (i) { return i === tag || has(i).length; });
      box.innerHTML = (pop.length ? '<div class="sx pop"><span>' + esc(T.popular) + "</span>" + pop.map(function (c) { return '<button type="button" data-faq="' + attr(c.id) + '">' + esc(c.question) + "</button>"; }).join("") + "</div>" : "") +
        '<div class="sx"><div class="trk" role="group">' + [null].concat(kinds).map(function (i) {
          return '<button type="button" data-tag="' + (i === null ? "" : i) + '" aria-pressed="' + (i === tag) + '">' + esc(i === null ? T.all : FAQ_KINDS[i][lang]) + "<b>" + (i === null ? base : has(i)).length + "</b></button>";
        }).join("") + "</div></div>" + (L.map(function (c) {
        var o = state.openCard === c.id;
        return '<div class="q' + (o ? " open" : "") + '" data-qid="' + attr(c.id) + '"><button type="button" data-q="' + attr(c.id) + '" aria-expanded="' + o + '"><span class="v ' + esc(c.verdict) + '"><i aria-hidden="true">' + esc(VI[c.verdict] || "i") + "</i>" + esc(VL[c.verdict] || VL.info) + '</span><span class="w"><span class="t">' + esc(c.question) +
          (c.is_expansion ? " · " + esc(shortTitle(c.game_title)) : "") + '</span><span class="h">' + esc(headOf(c)) + '</span></span><span class="ar" aria-hidden="true"></span></button>' + (o ? cardBlock(c, null, true) : "") + "</div>";
      }).join("") || '<div class="none"><p><b>' + esc(T.noMatch) + "</b></p><p>" + esc(T.noMatch2) + "</p></div>");
      $(".fq .trk").parentNode.scrollLeft = left;
    }
    function openFaq(id) {
      closeInspector();
      state.tab = "clarification"; state.tag = null; state.openCard = id;
      $(".ask textarea").value = "";
      renderTabs(); renderPanel();
      var q = $('[data-qid="' + id + '"]');
      if (q) q.scrollIntoView({ block: "center" });
    }

    // ------------------------------------------------ 답변 카드 (질문 답과 '헷갈리는 규칙' 탭 공용)
    var VI = { yes: "✓", no: "✕", partial: "△", info: "i" };
    var VL = lang === "en" ? { yes: "Yes", no: "No", partial: "Depends", info: "Info" } : { yes: "네", no: "아니요", partial: "조건부", info: "설명" };
    function vtag(v) { return (VI[v] || "i") + " " + (VL[v] || VL.info); }
    function headOf(c) { var m = /^(네|아니요|아니오)[,.]\s*(?=\S)/.exec(c.headline); return m && VL[c.verdict] === m[1].replace("오", "요") ? c.headline.slice(m[0].length) : c.headline; } // 판정 글자와 겹치는 첫머리는 뺀다
    function hasCards() { return !!(state.content && Array.isArray(state.content.cards) && state.content.cards.length); }
    function shortTitle(t) {
      var base = state.content && state.content.game && state.content.game.title;
      t = String(t || "");
      return base && t.indexOf(base + ":") === 0 ? t.slice(base.length + 1).trim() : t.replace(/^.*:\s*/, "");
    }
    // 질문에 확장 이름이 들어 있으면 그 확장 판정을 먼저 보여 준다
    function orderVariants(c, question) {
      var vs = (c.variants || []).slice(), q = String(question || "");
      vs.sort(function (a, b) { return (q.indexOf(shortTitle(b.game_title)) >= 0) - (q.indexOf(shortTitle(a.game_title)) >= 0); });
      var first = vs.length && q.indexOf(shortTitle(vs[0].game_title)) >= 0;
      return { list: vs, expFirst: !!first };
    }
    // bare: 목록에서 펼칠 때. 판정과 결론은 줄에 이미 보이므로 뺀다
    function cardBlock(c, question, bare) {
      var assets = (state.content && state.content.assets) || {};
      var meta = [];
      if (c.verified && c.card_no) meta.push('<span class="no">' + esc(T.cardNo) + c.card_no + "</span>");
      if (!c.verified) meta.push('<span class="dr">' + esc(T.draft) + "</span>");
      if (c.is_expansion) meta.push("<span>" + esc(T.rule.replace("{x}", shortTitle(c.game_title))) + "</span>");
      var flow = (c.flow || []).filter(function (f) { return f && f.label; }).slice(0, 6);
      var fl = flow.length > 1 ? '<div class="fl"><div class="flt">' + esc(T.order) + '</div><div class="fls">' + flow.map(function (f, i) {
        var src = imageOf(assets, f.asset_code), a = f.asset_code && assets[f.asset_code];
        return (i ? '<span class="fa" aria-hidden="true">→</span>' : "") + '<div class="fs">' +
          (src ? '<img src="' + attr(src) + '" alt="' + attr((a && a.title) || f.label) + '" loading="lazy">' : '<b class="fn">' + (i + 1) + "</b>") +
          "<span>" + esc(f.label) + "</span></div>";
      }).join("") + "</div></div>" : "";
      var ov = orderVariants(c, question), vr = "";
      if (ov.list.length) {
        var baseOpt = '<div class="vo"><b>' + esc(T.base) + '</b><div class="vh">' + esc(c.headline) + "</div></div>";
        var expOpts = ov.list.map(function (v) {
          return '<div class="vo"><b>' + esc(T.withExp.replace("{x}", shortTitle(v.game_title))) + '</b><div class="vh">' + esc(v.headline) + "</div>" +
            (v.body ? '<div class="vb">' + esc(v.body) + "</div>" : "") + "</div>";
        }).join("");
        vr = '<div class="vr"><div class="vt">' + esc(T.differs) + "</div>" + (ov.expFirst ? expOpts + baseOpt : baseOpt + expOpts) + "</div>";
      }
      var rel = related(c).map(function (r) { return '<button type="button" data-rel="' + attr(r.id) + '">' + esc(r.question) + "</button>"; }).join("");
      var head = ov.expFirst ? ov.list[0] : c;
      var verdict = ov.expFirst ? (ov.list[0].verdict || c.verdict) : c.verdict, jump;
      return '<div class="acard" data-card="' + attr(c.id) + '">' +
        (bare ? "" : '<div class="vband ' + esc(verdict) + '"><span class="vi">' + esc(vtag(verdict)) + "</span><span>" + esc(head.headline) + "</span></div>") +
        '<div class="ab">' + (meta.length ? '<div class="am">' + meta.join("") + "</div>" : "") +
        (question && question !== c.question ? '<div class="aq">' + esc(c.question) + "</div>" : "") +
        '<div class="tx">' + inlineIcons(md(c.body), assets) + "</div>" +
        (c.caution ? '<div class="cau"><b>⚠ ' + esc(T.caution) + "</b>" + esc(c.caution) + "</div>" : "") +
        fl + vr +
        '<div class="src"><span>' + (c.source_ref ? esc(T.source) + ": " + esc(c.source_ref) : "") + '</span><button type="button" data-report="' + attr(c.id) + '">' + esc(T.report) + "</button></div>" +
        '<div class="rpbox"></div>' +
        (bare && (jump = chapterFor(c)) ? '<button type="button" class="jump" data-goto="' + jump.sec + "|" + jump.i + '">' + esc(T.ruleSee.replace("{x}", jump.title)) + " →</button>" : "") +
        (rel ? '<div class="rel"><span class="lab">' + esc(T.related) + "</span>" + rel + "</div>" : "") +
        "</div></div>";
    }
    // 태그가 겹치는 다른 카드 (최대 4개)
    function related(c) {
      if (!hasCards() || !(c.tags || []).length) return [];
      var mine = {};
      c.tags.forEach(function (t) { mine[t] = true; });
      return state.content.cards.filter(function (x) { return x.id !== c.id; }).map(function (x) {
        return { x: x, n: (x.tags || []).filter(function (t) { return mine[t]; }).length };
      }).filter(function (o) { return o.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 4).map(function (o) { return o.x; });
    }
    function findCardById(id) {
      if (state.lastCard && state.lastCard.id === id) return state.lastCard;
      return hasCards() ? state.content.cards.filter(function (c) { return c.id === id; })[0] : null;
    }
    // 카드 안 버튼: 오답 제보, 관련 질문
    root.addEventListener("click", async function (e) {
      var rb = e.target.closest("[data-report]");
      if (rb) {
        var box = rb.closest(".acard").querySelector(".rpbox");
        if (box.querySelector(".rp")) return;
        box.innerHTML = '<div class="rp"><textarea maxlength="2000" placeholder="' + attr(T.reportPh) + '"></textarea><button type="button" class="go" data-send="' + attr(rb.getAttribute("data-report")) + '">' + esc(T.sendFix) + "</button></div>";
        box.querySelector("textarea").focus();
        return;
      }
      var sb = e.target.closest("[data-send]");
      if (sb) {
        sb.disabled = true;
        var bx = sb.closest(".rpbox"), note = bx.querySelector("textarea").value.trim();
        var r = await req("POST", "/v1/cards/report", { card_id: sb.getAttribute("data-send"), note: note || undefined, anonymous_key: isMember ? undefined : anonKey() });
        bx.innerHTML = '<div class="muted" style="padding:2px 0">' + esc(r.status === 200 ? (r.body.accepted ? T.reported : T.already) : (r.body.message || T.fail)) + "</div>";
        return;
      }
      var rel = e.target.closest("[data-rel]");
      if (rel) {
        var c = findCardById(rel.getAttribute("data-rel"));
        if (!c) return;
        openFaq(c.id);
      }
    });
    function showCard(c, question) {
      state.lastCard = c; state.lastQuestion = question;
      $(".out").innerHTML = cardBlock(c, question);
    }

    // ------------------------------------------------ 구성물 자세히 (전체 화면)
    var KINDS = [["all", T.all], ["card", T.kCard], ["board", T.kBoard], ["token", T.kToken]];
    function kindOf(a) { return /card/.test(a.category) ? "card" : /board/.test(a.category) ? "board" : "token"; }
    var insp = null, lastFocus = null, off = [0, 0], drag = null, moved = false;
    // 규칙서 예시·준비 장면·아이콘 표는 구성물이 아니라서 구성물 목록에 넣지 않는다(글 속 장면에는 그대로 나온다)
    var NOTPART = /(^|[\s·])예($|[\s:(])|예시|아이콘 안내|읽는 법|이해하기|배치도|준비$|준비된 |준비 그림|배치 전체|단계$|흐름|순서 요약|요약$|시점 표|차례 안내|구성물 목록|자세히|칸 아이콘/;
    function assetList(kind) {
      var A = state.content.assets;
      return Object.keys(A).filter(function (k) { return imageOf(A, k) && (k === (insp && insp.code) || !NOTPART.test(A[k].title || "")) && (kind === "all" || kindOf(A[k]) === kind); });
    }
    function inspect(code) {
      if (!state.content.assets[code]) return;
      if (!insp) lastFocus = root.activeElement;
      insp = { code: code, tab: "spec", kind: (insp && insp.kind === kindOf(state.content.assets[code]) && insp.kind) || "all", zoom: 1 };
      drawInspector();
      var b = $('.reel [aria-current=true]');
      if (b) b.parentNode.scrollLeft = b.offsetLeft - b.parentNode.clientWidth / 2 + 56;
      $(".dtop .x").focus({ preventScroll: true });
    }
    // 이 구성물을 다루는 판정과 정리 글 (목록에 개수를 다 보여 주므로 한 번 찾은 것은 기억해 둔다)
    var aboutMemo = { of: null, by: {} };
    function aboutAsset(code) {
      if (aboutMemo.of !== state.content) aboutMemo = { of: state.content, by: {} };
      return aboutMemo.by[code] || (aboutMemo.by[code] = findAbout(code));
    }
    function findAbout(code) {
      var a = state.content.assets[code], w = (a.words || []).concat([String(a.title || "").replace(/\s*[(（].*$/, "")]).filter(function (x) { return x && x.length > 1; });
      var cards = (hasCards() ? state.content.cards : []).map(function (c) {
        var n = w.reduce(function (m, x) { return m + ((c.tags || []).indexOf(x) >= 0 ? 3 : 0) + ((c.question + c.headline).indexOf(x) >= 0 ? 2 : 0) + (String(c.body).indexOf(x) >= 0 ? 1 : 0); }, 0);
        return { c: c, n: n };
      }).filter(function (o) { return o.n > 1; }).sort(function (x, y) { return y.n - x.n; }).slice(0, 6).map(function (o) { return o.c; });
      var ch = [];
      SECTIONS.forEach(function (s) {
        chapters(s.key).forEach(function (c, i) { var sc = c.highlight_scene; if (sc && (sc.items || []).some(function (x) { return x.asset_code === code; })) ch.push({ sec: s.key, i: i, title: c.title, text: firstLine(c.content_md) }); });
      });
      return { cards: cards, ch: ch.slice(0, 6), n: cards.length + Math.min(ch.length, 6) };
    }
    // 글의 첫 문장만, 꾸밈 기호 없이
    function firstLine(src) {
      var l = String(src || "").split("\n").filter(function (x) { return x.trim() && !/^\s*(#|\||!\[)/.test(x); })[0] || "";
      l = l.replace(/^\s*(?:[-*]|\d+\.)\s+/, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "");
      return (/^.*?[.!?](?=\s|$)/.exec(l) || [l])[0];
    }
    function drawInspector() {
      var A = state.content.assets, a = A[insp.code], about = aboutAsset(insp.code), looks = lookOf(insp.code), mine = asked[insp.code] || [], spec = ((ui().spec || {})[insp.code]) || [];
      var reel = $(".reel"), left = reel ? reel.scrollLeft : 0, L = assetList(insp.kind), at = L.indexOf(insp.code), body;
      var src = about.cards.map(function (c) { return c.source_ref; }).filter(function (x, i, all) { return x && all.indexOf(x) === i; });
      if (insp.tab === "src" && !src.length) insp.tab = "spec";
      if (insp.tab === "spec") {
        body = (a.desc ? "<p>" + esc(a.desc) + "</p>" : "") + (spec.length ? "<dl>" + spec.map(function (r) { return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") + "</dl>" : "") +
          (looks.length ? "<h5>" + esc(T.partIn) + '</h5><ol class="lks">' + looks.map(function (k, i) { return '<li data-lk="' + i + '"' + (insp.look === i ? ' class="on"' : "") + "><i>" + (i + 1) + "</i><span><b>" + esc(k[2]) + "</b><span>" + esc(k[3]) + "</span></span></li>"; }).join("") + "</ol>" : "") +
          (a.callouts ? "<ol>" + a.callouts.map(function (c) { return "<li><i>" + esc(String(c.n)) + "</i><span><b>" + esc(c.label || "") + "</b>" + (c.desc ? "<br>" + esc(c.desc) : "") + "</span></li>"; }).join("") + "</ol>" : "");
      } else if (insp.tab === "rules") {
        var tags = [];
        about.cards.forEach(function (c) { (c.tags || []).forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
        body = (about.ch.length ? "<h5>" + esc(T.ruleCh) + "</h5>" + about.ch.map(function (c) { return '<button type="button" class="rbx" data-goto="' + c.sec + "|" + c.i + '"><strong>' + esc(c.title) + "</strong>" + (c.text ? "<span>" + esc(c.text) + "</span>" : "") + "</button>"; }).join("") : "") +
          (about.cards.length ? "<h5>" + esc(T.qna) + "</h5>" + about.cards.map(function (c) { return '<button type="button" class="rbx" data-faq="' + attr(c.id) + '"><strong>' + esc(c.question) + '</strong><span><b class="v ' + esc(c.verdict) + '">' + esc(VL[c.verdict] || VL.info) + "</b>" + esc(headOf(c)) + "</span>" + (c.source_ref ? "<small>" + esc(c.source_ref) + "</small>" : "") + "</button>"; }).join("") : "") +
          (tags.length ? "<h5>" + esc(T.tagsT) + '</h5><div class="tgs">' + tags.slice(0, 8).map(function (t) { return '<button type="button" data-find="' + attr(t) + '">' + esc(t) + "</button>"; }).join("") + "</div>" : "");
      } else if (insp.tab === "mine") {
        body = mine.map(function (x, i) {
          var c = x.card;
          return '<div class="pa"><p class="q">' + esc(x.q) + "</p>" + (c ? '<p class="hd"><b class="v ' + esc(c.verdict) + '">' + esc(VL[c.verdict] || VL.info) + "</b><span>" + esc(c.headline) + '</span></p><p class="bd">' + esc(String(c.body || "").replace(/[*_`]/g, "")) + "</p>" + (c.source_ref ? "<small>" + esc(c.source_ref) + "</small>" : "") + '<button type="button" data-mine="' + i + '">' + esc(T.partFull) + "</button>" :
            '<p class="bd' + (x.wait ? " muted" : "") + '"' + (x.wait ? ' role="status"' : "") + ">" + esc(x.wait ? T.thinking : x.text) + "</p>") + "</div>";
        }).join("");
      } else {
        body = src.length ? "<p>" + esc(T.srcOf) + "</p><ol>" + src.map(function (x) { return "<li><span>" + esc(x) + "</span></li>"; }).join("") + "</ol>" : "";
      }
      var tab = function (k, t, n) { return '<button type="button" data-it="' + k + '" aria-pressed="' + (insp.tab === k) + '">' + esc(t) + (n ? "<b>" + n + "</b>" : "") + "</button>"; };
      var ov = $(".ov"), draft = $(".pq input") ? $(".pq input").value : "";
      ov.innerHTML = '<div class="dlg" role="dialog" aria-modal="true" aria-label="' + attr(a.title || "") + '">' +
        '<div class="dtop"><strong>' + esc(state.content.game.title || "") + '</strong><div class="sx"><div class="trk">' + KINDS.map(function (k) { return '<button type="button" data-kind="' + k[0] + '" aria-pressed="' + (k[0] === insp.kind) + '">' + esc(k[1]) + "<b>" + assetList(k[0]).length + "</b></button>"; }).join("") + '</div></div>' + FBB + '<button type="button" class="x" data-iclose aria-label="' + T.close + '">×</button></div>' +
        '<div class="vbox"><h4>' + esc(a.title || "") + '</h4><div class="vw' + onPaper(insp.code) + '><img src="' + attr(imageOf(A, insp.code)) + '" alt="' + attr(a.title || "") + '" draggable="false"><div class="zm"><button type="button" data-full aria-label="' + T.full + '" title="' + T.full + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button><button type="button" data-z="1" aria-label="' + T.bigger + '">+</button><button type="button" data-z="-1" aria-label="' + T.smaller + '">−</button></div></div>' +
        '<div class="vnav"><button type="button" data-step="-1"' + (at > 0 ? "" : " disabled") + ">‹ " + esc(T.prev) + "</button><span>" + (at + 1) + " / " + L.length + '</span><button type="button" data-step="1"' + (at < L.length - 1 ? "" : " disabled") + ">" + esc(T.next) + " ›</button></div></div>" +
        '<div class="sd"><div class="dtabs">' + tab("spec", T.spec) + tab("rules", T.rulesQa, about.n) + (mine.length ? tab("mine", T.partMine, mine.length) : src.length ? tab("src", T.srcTab) : "") + '</div><div class="sdb">' + (body || '<p class="muted">' + esc(T.empty) + "</p>") + '</div><form class="pq"><input type="text" maxlength="400" autocomplete="off" enterkeyhint="send" placeholder="' + attr(T.partAsk) + '" aria-label="' + attr(T.partAsk) + '"><button>' + esc(T.ask) + "</button></form></div>" +
        '<div class="film"><p>' + esc(T.nParts.replace("{n}", L.length)) + '</p><div class="reel">' +
        L.map(function (k) { var n = aboutAsset(k).n, kd = kindOf(A[k]); return '<button type="button" data-comp="' + attr(k) + '"' + (k === insp.code ? ' aria-current="true"' : "") + '><span><img src="' + attr(imageOf(A, k)) + '" alt="" loading="lazy"></span><em>' + esc(A[k].title || k) + "</em><small><span>" + esc(KINDS.filter(function (x) { return x[0] === kd; })[0][1]) + "</span>" + (n ? "<span>" + esc(T.nRules.replace("{n}", n)) + "</span>" : "") + "</small></button>"; }).join("") + "</div></div></div>";
      ov.hidden = false;
      ov.classList.toggle("big", !!insp.big);
      $(".reel").scrollLeft = left;
      $(".pq input").value = draft;
      $(".vw").insertAdjacentHTML("beforeend", looks.map(function (k, i) { return [k].concat(k[4] || []).map(function (at) { return '<button type="button" class="lkn' + (insp.look === i ? " on" : "") + '" data-lk="' + i + '" data-at="' + (+at[0]) + "," + (+at[1]) + '" aria-label="' + attr(k[2]) + '">' + (i + 1) + "</button>"; }).join(""); }).join(""));
      $(".vw img").addEventListener("load", zoom);
      zoom();
    }
    // ui.look = { 구성물 코드: [[가로 %, 세로 %, 이름, 설명, [더 찍을 자리]], ...] } 그림 위 번호와 오른쪽 설명이 짝이다
    function lookOf(code) { return (ui().look || {})[code] || []; }
    function pickLook(i) {
      insp.look = insp.look === i && insp.tab === "spec" ? null : i;
      if (insp.tab !== "spec") { insp.tab = "spec"; drawInspector(); }
      $$("[data-lk]").forEach(function (x) { x.classList.toggle("on", +x.dataset.lk === insp.look); });
      var li = $(".lks .on"); if (li) li.scrollIntoView({ block: "nearest" });
    }
    // 이 구성물에 대한 질문. 이름을 안 적고 "이거 몇 개야?" 라고 물어도 되게 구성물 이름을 앞에 붙여 보낸다
    var asked = {};
    async function askPart(q) {
      var code = insp.code, a = state.content.assets[code], name = String(a.title || "").replace(/\s*[(（].*$/, ""), one = { q: q, wait: 1 };
      var known = (a.words || []).concat([name]).some(function (w) { return w && q.indexOf(w) >= 0; });
      (asked[code] = asked[code] || []).unshift(one);
      insp.tab = "mine"; $(".pq input").value = ""; drawInspector();
      try {
        var r = await req("POST", "/v1/ask", Object.assign(gameBody(), { question: known ? q : name + ": " + q })), b = r.body;
        if (r.status !== 200) one.text = r.status === 429 ? T.limit : r.status === 503 ? T.busy : (b.message || T.fail);
        else if (b.card) one.card = b.card;
        else one.text = (b.grounded === false ? T.noGround + "\n" : "") + String(b.answer || "").replace(/[*_`#]/g, "");
      } catch (e) { one.text = T.fail; }
      one.wait = 0;
      if (insp && insp.code === code && insp.tab === "mine" && !fb) drawInspector();
    }
    // 앞뒤 구성물로 넘기고 목록도 따라가게 한다
    function stepPart(by) {
      var L = assetList(insp.kind), k = L[L.indexOf(insp.code) + by];
      if (!k) return;
      insp.code = k; insp.zoom = 1; insp.look = null; drawInspector();
      var b = $(".reel [aria-current=true]"), r = b.parentNode;
      if (b.offsetLeft < r.scrollLeft || b.offsetLeft + b.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollLeft = b.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2;
    }
    function zoom() {
      if (insp.zoom === 1) off = [0, 0];
      $(".vw img").style.transform = "translate(" + off[0] + "px," + off[1] + "px) scale(" + insp.zoom + ")";
      var box = $(".vw").getBoundingClientRect(), m = $(".vw img").getBoundingClientRect(), at;
      $$(".lkn").forEach(function (b) { at = b.dataset.at.split(","); b.style.left = (m.left - box.left + m.width * at[0] / 100) + "px"; b.style.top = (m.top - box.top + m.height * at[1] / 100) + "px"; });
      $(".vw").classList.toggle("z", insp.zoom > 1);
    }
    function closeInspector() {
      if (!insp) return;
      insp = null; drag = null;
      $(".ov").hidden = true; $(".ov").innerHTML = "";
      if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
    }
    $(".ov").addEventListener("click", function (e) {
      var b = e.target.closest("button"), d = b && b.dataset;
      if (e.target === $(".ov")) { closeInspector(); return; } // 창 바깥을 누르면 닫는다
      var lk = e.target.closest("[data-lk]");
      if (lk) { pickLook(+lk.dataset.lk); return; }
      if (!b) { if (e.target.closest(".vw") && !moved) { insp.zoom = insp.zoom > 1 ? 1 : 2.4; zoom(); } return; }
      if ("iclose" in d) closeInspector();
      else if ("full" in d) { insp.big = !insp.big; insp.zoom = 1; drawInspector(); $("[data-full]").focus({ preventScroll: true }); }
      else if (d.step) stepPart(+d.step);
      else if (d.find) { closeInspector(); state.tab = "clarification"; state.tag = null; state.openCard = null; $(".ask textarea").value = d.find; renderTabs(); renderPanel(); }
      else if (d.z) { insp.zoom = Math.min(4, Math.max(1, insp.zoom + d.z * 0.7)); if (insp.zoom < 1.05) insp.zoom = 1; zoom(); }
      else if (d.it) { insp.tab = d.it; drawInspector(); }
      else if (d.kind) { insp.kind = d.kind; var L = assetList(d.kind); if (L.length && L.indexOf(insp.code) < 0) { insp.code = L[0]; insp.zoom = 1; insp.look = null; } drawInspector(); }
      else if (d.comp) { insp.code = d.comp; insp.zoom = 1; insp.look = null; if (insp.tab === "mine") insp.tab = "spec"; drawInspector(); }
      else if (d.faq) openFaq(d.faq);
      else if (d.mine) { var it = asked[insp.code][+d.mine]; closeInspector(); state.tab = "clarification"; renderTabs(); renderPanel(); $(".ask.top").hidden = false; showCard(it.card, it.q); $(".out").scrollIntoView({ block: "center" }); }
      else if (d.goto) { var g = d.goto.split("|"); closeInspector(); goChapter(g[0], +g[1]); }
    });
    $(".ov").addEventListener("submit", function (e) { e.preventDefault(); var q = $(".pq input").value.trim(); if (q) askPart(q); });
    $(".ov").addEventListener("pointerdown", function (e) { moved = false; if (insp && insp.zoom > 1 && e.target.closest(".vw") && !e.target.closest("button")) drag = [e.clientX - off[0], e.clientY - off[1]]; });
    $(".ov").addEventListener("pointermove", function (e) { if (drag && insp) { moved = true; off = [e.clientX - drag[0], e.clientY - drag[1]]; zoom(); } });
    ["pointerup", "pointercancel"].forEach(function (t) { $(".ov").addEventListener(t, function () { drag = null; }); });
    document.addEventListener("keydown", function (e) {
      if (!host.isConnected || fb) return;
      if (insp) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (insp.big) { insp.big = false; insp.zoom = 1; drawInspector(); } else closeInspector(); }
        else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && root.activeElement !== $(".pq input")) {
          stepPart(e.key === "ArrowRight" ? 1 : -1);
        }
      } else if (e.key === "Escape" && state.pin !== null && $(".stage")) { e.stopPropagation(); pickPin(null); }
    }, true);

    function goChapter(sec, i, order) {
      state.tab = sec;
      if (order != null) chapters(sec).forEach(function (c, k) { if (c.game_id === state.content.game.id && c.step_order === order) i = k; });
      state.read[sec] = i;
      if (sec === "how_to_play") state.view = "all";
      renderTabs(); renderPanel();
      var rb = $(".rb"); if (rb) rb.scrollIntoView({ block: "start" });
    }

    $(".panel").addEventListener("click", function (e) {
      var b = e.target.closest("button,[data-asset]"), d = b && b.dataset;
      if (!b || b.disabled) return;
      if (d.pin) pickPin(state.pin === +d.pin ? null : +d.pin);
      else if (d.count) { state.count = d.count; renderPanel(); }
      else if ("whole" in d) pickPin(null);
      else if (d.tip) {
        var p = pinsNow()[state.pin], n = pinsNow().length;
        if (d.tip === "close") pickPin(null);
        else if (d.tip === "next") pickPin((state.pin + 1) % n);
        else if (d.tip === "prev") pickPin((state.pin + n - 1) % n);
        else if (d.tip === "asset") inspect(p.asset);
        else readAt(chapters().indexOf(chapterOf(p)), true);
      }
      else if ("start" in d) { state.tab = "how_to_play"; renderTabs(); renderPanel(); $(".head").scrollIntoView({ block: "nearest" }); }
      else if (d.read) readAt(+d.read, narrow() || !b.closest(".rl"));
      else if (d.gal) { state.galPick = d.gal; redrawScene(b); }
      else if (d.view) { state.view = d.view; renderPanel(); }
      else if ("reset" in d) { state.rail = state.play = null; drawPlay(); }
      else if (d.play) playGo("act", +d.play);
      else if (d.side) { state.side = +d.side; state.play = null; b.parentNode.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); drawPlay(); }
      else if (d.out) playGo("out", +d.out);
      else if (d.ppick) playPick(+d.ppick);
      else if (d.spot) playSpot(+d.spot);
      else if ("pnext" in d) playNext();
      else if ("pback" in d) { jot(["b"]); state.play.act = null; state.play.path = []; drawTry(); }
      else if (d.turn) { var i = chapters().map(function (c) { return c.game_id === state.content.game.id ? c.step_order : -1; }).indexOf(+d.turn); if (i >= 0) readAt(i); }
      else if (d.act) { var s = state.rail; s.act = +d.act; s.x = 0; s.step = 1; drawRail(); }
      else if (d.x) { state.rail.x += +d.x; drawRail(); }
      else if ("rnext" in d) railNext();
      else if ("rback" in d) { state.rail.step = 1; drawRail(); }
      else if (d.asset) inspect(d.asset);
      else if (d.goto) { var g = d.goto.split("|"); goChapter(g[0], +g[1]); }
      else if (d.post) opts.posts.open(state.posts.filter(function (x) { return String(x.id) === d.post; })[0]);
      else if (d.psort) { state.psort = d.psort; drawPosts(); }
      else if ("pwrite" in d) opts.posts.write(state.content.game);
      else if (d.lstep) { state.lstep = state.lstep === +d.lstep ? null : +d.lstep; drawLtip(); }
      else if ("lclose" in d) { state.lstep = null; drawLtip(); }
      else if (d.faq) openFaq(d.faq);
      else if ("tag" in d) { state.tag = d.tag ? +d.tag : null; state.openCard = null; renderFaq(); }
      else if (d.q) { state.openCard = state.openCard === d.q ? null : d.q; renderFaq(); var q = $('[data-q="' + d.q + '"]'); if (q) q.focus({ preventScroll: true }); }
    });
    function redrawScene(el) {
      var h = el.closest("[data-scene]"), c = h && chapters().filter(function (x) { return x.id === h.getAttribute("data-scene"); })[0];
      if (c) h.innerHTML = sceneHtml(c);
    }

    // 그림 단계 넘기기 (정리 글과 AI 답 공용)
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sstep]");
      if (!b || b.disabled) return;
      var host_ = b.closest("[data-scene]"), step = Number(b.getAttribute("data-sstep"));
      if (!host_) return;
      var key = host_.getAttribute("data-scene");
      if (key === "answer") {
        state.answerStep = step;
        host_.innerHTML = sceneBlock(state.answerScene, step, state.content && state.content.assets, "ans", lang, narrow());
        return;
      }
      state.steps[key] = step; state.galPick = null;
      redrawScene(b);
    });

    $(".tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".tab");
      if (!b) return;
      state.tab = b.getAttribute("data-k");
      renderTabs();
      renderPanel();
    });

    // ------------------------------------------------ 의견 보내기
    // 단추를 누르면 지금 보는 화면(탭, 글, 해 보기에서 한 일, 수치)과 방금 누른 순서를 담아 보낸다. 설명을 안 써도 어디인지 알 수 있다.
    var fb = null, trail = [];
    function nameOf(el) {
      var im = el.querySelector && el.querySelector("img[alt]");
      return (el.getAttribute("aria-label") || el.innerText || (im && im.alt) || el.alt || "").replace(/\s+/g, " ").trim().slice(0, 40);
    }
    root.addEventListener("click", function (e) { // 방금 누른 것 20개
      var b = e.target.closest && e.target.closest("button,a,[data-asset]");
      if (!b || b.closest(".fbp") || b.hasAttribute("data-fb") || (fb && !fb.done)) return;
      trail.push(nameOf(b)); if (trail.length > 20) trail.shift();
    }, true);
    function seen(sel) { var e = $(sel); return e && e.offsetParent !== null ? e.innerText.replace(/\s+/g, " ").trim() : ""; }
    function whereNow() { // 사람이 읽는 자리(place)와 화면을 다시 만들 값(context)
      var sec = SECTIONS.filter(function (x) { return x.key === state.tab; })[0], out = [sec ? sec[lang] || sec.ko || sec.key : state.tab], c = {
        v: global.RuleMaster.version, lang: lang, tab: state.tab, view: state.view, width: Math.round($(".box").getBoundingClientRect().width), screen: [global.innerWidth, global.innerHeight],
        exp: ((state.content && state.content.expansions) || []).map(function (x) { return x.id; }), trail: trail.slice(),
      };
      var tabEl = $('.tab[aria-selected="true"]'); if (tabEl) out[0] = tabEl.innerText.trim();
      var add = function (t) { t = String(t || "").trim(); if (t && out[out.length - 1] !== t) out.push(t.slice(0, 80)); };
      if (state.tab === "clarification") {
        c.tag = state.tag; c.card = state.openCard;
        var k = ((state.content && state.content.cards) || []).filter(function (x) { return x.id === state.openCard; })[0];
        if (k) add(k.question);
        if ($(".out") && $(".out .acard") && state.lastCard) { c.answer = { id: state.lastCard.id || null, question: state.lastQuestion || null, headline: state.lastCard.headline || null }; if (!k) add(state.lastQuestion || state.lastCard.headline); }
      } else if (state.tab === "how_to_play" && $(".loop") && state.view !== "all") {
        var vb = $('[data-view][aria-pressed="true"]'); add(vb && vb.innerText);
        if (state.view !== "end") {
          if (state.play) {
            var u = thePlay(), sb = $('[data-side][aria-pressed="true"]'), a = state.play.act !== null ? u.acts[state.play.act] : state.play.out !== null ? u.outs[state.play.out] : null;
            c.side = state.side || 0; c.log = state.play.log; c.v0 = state.play.v; if (sb) add(sb.innerText); if (a) add(a.name);
          } else if (state.rail) c.rail = state.rail;
          add(seen(".say h4") || seen(".res h4")); c.counts = seen(".tray").slice(0, 400);
        }
      } else {
        var ch = chapters()[readIdx()];
        if (state.tab === "setup" && state.pin !== null && $(".stage")) { var pn = pinsNow()[state.pin]; c.pin = state.pin; add((state.pin + 1) + ". " + ((pn && (pn.name || pn.title)) || seen(".tip h4"))); }
        else if (ch) { c.read = readIdx(); c.chapter = ch.id; c.step = state.steps[ch.id] || 0; c.gal = state.galPick; add(ch.title); }
        c.count = state.count;
      }
      if (insp) { c.insp = { code: insp.code, tab: insp.tab, kind: insp.kind }; add((state.content.assets[insp.code] || {}).title || insp.code); }
      c.text = (insp ? $(".dlg .vbox") : $(".panel")).innerText.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim().slice(0, 1500);
      return { place: out.join(" › ").slice(0, 300), context: c };
    }
    function closeFb() {
      $$(".fpin").forEach(function (x) { x.remove(); });
      $(".fbp").hidden = true; fb = null; $$(".mking").forEach(function (x) { x.classList.remove("mking"); });
      $$(".fbb").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
    }
    function openFb(btn) {
      if (fb) { closeFb(); return; }
      if (!state.content) return;
      var w = whereNow(), q = btn.getBoundingClientRect(), box = $(".fbp");
      fb = { at: w, kind: null, mark: null, back: btn };
      btn.setAttribute("aria-expanded", "true");
      box.innerHTML = "<header><b>" + esc(T.fbBtn) + '</b><button type="button" data-fx aria-label="' + attr(T.close) + '">×</button></header><p class="at"><small>' + esc(T.fbHere) + "</small><b>" + esc(w.place) + '</b></p><p class="mk">' + esc(T.fbMark) + '</p><div class="ks">' +
        Object.keys(T.fbKinds).map(function (k) { return '<button type="button" data-fk="' + k + '" aria-pressed="false">' + esc(T.fbKinds[k]) + "</button>"; }).join("") + '</div><textarea maxlength="1000" rows="2" placeholder="' + attr(T.fbPh) + '" aria-label="' + attr(T.fbPh) + '"></textarea><button type="button" class="go" data-fs>' + esc(T.fbSend) + '</button><p class="sf" role="status">' + esc(T.fbSafe) + "</p>";
      box.hidden = false; box.setAttribute("aria-label", T.fbBtn);
      box.style.top = Math.max(12, Math.min(q.bottom + 8, global.innerHeight - 380)) + "px";
      box.style.left = Math.max(12, Math.min(q.right - 348, global.innerWidth - 360)) + "px";
      (insp ? $(".ov") : $(".box")).classList.add("mking");
      $("[data-fs]").focus({ preventScroll: true });
    }
    // 창이 열려 있는 동안 화면을 누르면 동작하지 않고 그 자리에 표시만 한다
    root.addEventListener("click", function (e) {
      if (!fb || fb.done || e.target.closest(".fbp") || e.target.closest("[data-fb]")) return;
      var base = insp ? $(".dlg") : $(".box");
      if (!base.contains(e.target)) { closeFb(); e.stopPropagation(); return; }
      e.stopPropagation(); e.preventDefault();
      var q = base.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top, el = e.target.closest("button,img,h4,p,li,td,span,em") || e.target;
      var im = el.tagName === "IMG" ? el : null, bg = im && im.getBoundingClientRect();
      fb.mark = { x: +(x / q.width * 100).toFixed(2), y: Math.round(y), text: nameOf(el), img: im ? (im.getAttribute("src") || "").split("/").pop().slice(0, 80) : null, imgAt: im ? [+((e.clientX - bg.left) / bg.width * 100).toFixed(1), +((e.clientY - bg.top) / bg.height * 100).toFixed(1)] : null };
      $$(".fpin").forEach(function (n) { n.remove(); });
      base.insertAdjacentHTML("beforeend", '<i class="fpin" style="left:' + x + "px;top:" + y + 'px"></i>');
      var mk = $(".fbp .mk"); mk.textContent = T.fbMarked; mk.classList.add("on");
    }, true);
    root.addEventListener("pointerdown", function (e) { if (fb && !fb.done && !e.target.closest(".fbp")) e.stopPropagation(); }, true); // 표시하는 동안 끌기를 막는다
    root.addEventListener("click", async function (e) {
      var b = e.target.closest("button"), d = b && b.dataset;
      if (!b) return;
      if ("fb" in d) openFb(b);
      else if ("fx" in d) { var back = fb && fb.back; closeFb(); if (back && back.isConnected) back.focus({ preventScroll: true }); }
      else if (d.fk && fb) { fb.kind = fb.kind === d.fk ? null : d.fk; $$("[data-fk]").forEach(function (x) { x.setAttribute("aria-pressed", String(x.dataset.fk === fb.kind)); }); }
      else if ("fs" in d && fb) {
        b.disabled = true;
        var me = fb, c = Object.assign({}, fb.at.context, { mark: fb.mark });
        try {
          var r = await req("POST", "/v1/opinion", { game_id: state.content.game.id, kind: fb.kind || undefined, note: $(".fbp textarea").value.trim() || undefined, place: fb.at.place, context: c, anonymous_key: isMember ? undefined : anonKey() });
          if (fb !== me) return;
          if (r.status !== 200) { $(".fbp .sf").textContent = r.status === 429 ? T.fbMany : T.fbFail; b.disabled = false; return; }
          fb.done = 1; $$(".mking").forEach(function (x) { x.classList.remove("mking"); });
          $(".fbp").innerHTML = '<p class="ok" role="status">' + esc(T.fbDone) + "</p>";
          setTimeout(function () { if (fb === me) closeFb(); }, 2600);
        } catch (err) { if (fb === me) { $(".fbp .sf").textContent = T.fbFail; b.disabled = false; } }
      }
    });
    document.addEventListener("keydown", function (e) { if (fb && e.key === "Escape" && host.isConnected) { e.stopImmediatePropagation(); e.preventDefault(); closeFb(); } }, true);

    // 받은 의견(context)대로 화면을 다시 만든다 (관리 페이지 RuleMaster.replay)
    // context 는 누구나 보낼 수 있는 값이라 정해진 모양의 숫자와 이름만 쓴다
    function replayAt(raw) {
      var num = function (v) { return typeof v === "number" && isFinite(v) ? v : null; }, one = function (v, L) { return L.indexOf(v) >= 0 ? v : null; }, id = function (v) { return typeof v === "string" && /^[\w-]{1,80}$/.test(v) ? v : null; };
      var c = { card: id(raw.card), side: num(raw.side) || 0, chapter: id(raw.chapter), step: num(raw.step) || 0, gal: id(raw.gal) };
      state.tab = one(raw.tab, SECTIONS.map(function (x) { return x.key; })) || state.tab;
      state.view = one(raw.view, ["turn", "end", "all"]); state.tag = num(raw.tag); state.count = id(raw.count);
      if (num(raw.pin) !== null) c.pin = raw.pin;
      if (num(raw.read) !== null) c.read = raw.read;
      if (raw.insp && id(raw.insp.code)) c.insp = { code: raw.insp.code, tab: one(raw.insp.tab, ["spec", "rules", "src"]) || "spec", kind: id(raw.insp.kind) || "all" };
      if (raw.mark && num(raw.mark.x) !== null && num(raw.mark.y) !== null) c.mark = { x: raw.mark.x, y: raw.mark.y };
      var rl = raw.rail, n5 = rl && ui().rail && ui().rail.acts.length;
      if (n5 && Array.isArray(rl.order) && rl.order.length === n5 && rl.order.every(function (i) { return num(i) !== null && i >= 0 && i < n5; })) c.rail = { order: rl.order.slice(), act: num(rl.act) !== null && rl.act >= 0 && rl.act < n5 ? rl.act : null, x: num(rl.x) || 0, step: num(rl.step) || 0, brk: num(rl.brk) || 0, used: num(rl.used) || 0 };
      c.log = Array.isArray(raw.log) ? raw.log.filter(function (o) { return Array.isArray(o) && (o[0] === "c" ? Array.isArray(o[1]) && num(o[1][0]) !== null && num(o[1][1]) !== null : one(o[0], ["act", "out", "n", "p", "b"]) && (o[1] === undefined || num(o[1]) !== null)); }) : [];
      state.openCard = c.card || null; state.side = c.side || 0; state.rail = c.rail || null; state.play = null; state.pin = c.pin === undefined ? null : c.pin;
      if (c.read !== undefined) { var at = chapters().map(function (x) { return x.id; }).indexOf(c.chapter); state.read[state.tab] = at < 0 ? c.read : at; state.steps[c.chapter] = c.step || 0; state.galPick = c.gal || null; }
      renderTabs(); renderPanel();
      (state.play && c.log || []).forEach(function (o) {
        if (o[0] === "act" || o[0] === "out") playGo(o[0], o[1], true); else if (o[0] === "n") playNext(); else if (o[0] === "p") playPick(o[1]);
        else if (o[0] === "c") state.play.chose = o[1]; else if (o[0] === "b") { state.play.act = null; state.play.path = []; drawTry(); }
      });
      if (c.insp && state.content.assets[c.insp.code]) { inspect(c.insp.code); insp.tab = c.insp.tab; insp.kind = c.insp.kind; drawInspector(); }
      if (c.mark) setTimeout(function () { var b = c.insp ? $(".dlg") : $(".box"), n = b.getBoundingClientRect(); b.insertAdjacentHTML("beforeend", '<i class="fpin" style="left:' + c.mark.x / 100 * n.width + "px;top:" + c.mark.y + 'px"></i>'); }, 60);
    }

    // 함께 쓸 확장 칩: 이용자가 직접 켜고 끈다
    function renderExp(body) {
      var box = $(".exp"), avail = body.available_expansions || [], on = {};
      (body.expansions || []).forEach(function (e) { on[e.id] = true; });
      if (!picker || !avail.length) {
        box.className = "exp";
        box.textContent = (body.expansions || []).map(function (e) { return "+ " + e.title; }).join("  ");
        return;
      }
      var base = body.game.title;
      box.className = "exp pick";
      box.innerHTML = '<span class="lab">' + esc(lang === "en" ? "Expansions" : "함께 쓸 확장") + "</span>" + avail.map(function (e) {
        var t = e.title.indexOf(base + ":") === 0 ? e.title.slice(base.length + 1).trim() : e.title; // "테라포밍 마스: 서곡" → "서곡"
        var auto = on[e.id] && state.autoExp && state.autoExp[e.id];
        return '<button type="button" class="chip' + (auto ? " auto" : "") + '" data-exp="' + esc(e.id) + '" aria-pressed="' + (on[e.id] ? "true" : "false") + '" title="' + esc(e.title) + (auto ? " · " + esc(T.autoOn) : "") + '">' + esc(t) + "</button>";
      }).join("") + (state.autoExp && Object.keys(state.autoExp).some(function (k) { return on[k]; }) ? '<span class="note">' + esc(T.autoOn) + "</span>" : "");
    }
    $(".exp").addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".chip");
      if (!b || !state.content) return;
      var sel = (state.content.expansions || []).map(function (x) { return x.id; }), id = b.getAttribute("data-exp"), i = sel.indexOf(id);
      if (i >= 0) sel.splice(i, 1); else sel.push(id);
      if (state.autoExp) delete state.autoExp[id];
      state.expSel = sel.slice(0, 10);
      state.picked = true;
      try { localStorage.setItem(expKey, JSON.stringify(state.expSel)); } catch (err) { /* 기억 못 해도 이번 화면엔 반영 */ }
      root.querySelectorAll(".exp .chip").forEach(function (c) { c.disabled = true; });
      b.setAttribute("aria-pressed", i >= 0 ? "false" : "true");
      closeInspector();
      state.steps = {};
      load();
    });

    async function load(given) {
      renderTabs();
      if (!isMember && !opts.widgetKey) {
        state.error = lang === "en" ? "Widget key is missing." : "위젯 키가 없습니다. 관리 페이지 고객사 탭에서 만든 위젯 키(rmw_...)를 넣어 주세요.";
        renderPanel();
        return;
      }
      state.error = null;
      try {
        var r = given && given.sections ? { status: 200, body: given } : await req("GET", "/v1/content?" + gameQuery());
        if (r.status === 400 && state.expSel && !state.picked) { // 기억해 둔 확장이 더는 안 맞으면 고객사 기본값으로
          state.expSel = null;
          try { localStorage.removeItem(expKey); } catch (e) { /* 무시 */ }
          r = await req("GET", "/v1/content?" + gameQuery());
        }
        if (r.status !== 200) throw new Error(r.body.message || T.fail);
        state.content = r.body; state.posts = null;
        // 켠 확장에 맞춰 본판 그림에 확장 단계를 끼우거나 뺀다
        var active = {};
        (r.body.expansions || []).forEach(function (e) { active[e.id] = true; });
        Object.keys(r.body.sections || {}).forEach(function (k) {
          (r.body.sections[k] || []).forEach(function (c) { c.highlight_scene = forExpansions(c.highlight_scene, active); });
        });
        // 관리 페이지에서 올린 그림은 '/v1/image/<id>' 로 오므로 API 주소를 붙인다
        Object.keys(r.body.assets || {}).forEach(function (k) {
          var a = r.body.assets[k];
          if (a && /^\/v1\/image\//.test(a.image_url || "")) a.image_url = api + a.image_url;
        });
        // 규칙서 그림에 따로 없던 작은 말들(ui.parts)을 구성물로 넣는다
        var extraParts = {};
        (ui().parts || []).forEach(function (p) { if (pic(p.img)) extraParts[p.code] = { title: p.name, desc: p.text, category: p.kind || "token", words: p.words, image_url: pic(p.img) }; });
        r.body.assets = Object.assign(extraParts, r.body.assets);
        $(".title").textContent = r.body.game.title;
        if (ui().felt) host.style.setProperty("--rm-felt", ui().felt); else host.style.removeProperty("--rm-felt");
        if (!opts.accent && ui().accent) host.style.setProperty("--rm-accent", ui().accent);
        renderExp(r.body);
        if (state.lastCard && $(".out .acard")) showCard(state.lastCard, state.lastQuestion);
        // 첫 탭이 비어 있으면 내용 있는 탭으로
        if (!(r.body.sections[state.tab] || []).length) {
          var first = SECTIONS.filter(function (s) { return (r.body.sections[s.key] || []).length; })[0];
          if (first) state.tab = first.key;
        }
      } catch (e) {
        state.error = e.message || T.fail;
      }
      renderTabs();
      renderPanel();
    }

    // 위키: 누구나 바로 고치기 + 고친 기록. item = { type, id, title?, text, locked, edited_at }
    function wikiBox(box, item, onSaved) {
      box.className = "wiki";
      // 회원만 고치는 설정이면, 회원 토큰이 없는 위젯의 "고치기"는 고치는 사이트(로그인)로 가는 링크가 된다
      var wk = (state.content && state.content.wiki) || {};
      var away = !isMember && wk.member_only ? (wk.edit_url ? wk.edit_url.replace("{type}", encodeURIComponent(item.type)).replace("{id}", encodeURIComponent(item.id)) : "") : null;
      var editBtn = !wikiEditOn || away === "" ? "" : away ? '<a class="away" href="' + esc(away) + '" target="_blank" rel="noopener" title="' + esc(T.editAway) + '">' + esc(T.edit) + " ↗</a>" :
        '<button type="button" data-w="edit">' + esc(T.edit) + "</button>";
      var bar = '<div class="bar">' + (item.locked ? '<span class="note">🔒 ' + esc(T.locked) + "</span>" : editBtn) +
        '<button type="button" data-w="hist">' + esc(T.hist) + "</button>" +
        (item.edited_at ? '<span class="note">' + esc(T.edited) + " · " + esc(day(item.edited_at)) + "</span>" : "") + '<span class="note msg"></span></div>';
      box.innerHTML = bar + '<div class="area"></div>';
      var area = box.querySelector(".area"), msg = box.querySelector(".msg");
      box.onclick = async function (e) {
        var b = e.target.closest("button[data-w]");
        if (!b) return;
        var w = b.getAttribute("data-w");
        if (w === "edit") {
          area.innerHTML = '<form>' + (item.type === "chapter" ? '<input name="t" maxlength="200" placeholder="' + esc(T.titlePh) + '">' : "") +
            '<textarea name="x" maxlength="' + (item.type === "chapter" ? 20000 : 4000) + '"></textarea>' +
            '<input name="n" maxlength="300" placeholder="' + esc(T.notePh) + '"><div class="hint">' + esc(T.editHint) + "</div>" +
            '<div class="row2"><button type="button" data-w="cancel">' + esc(T.cancel) + '</button><button type="submit">' + esc(T.save) + "</button></div></form>";
          var f = area.querySelector("form");
          if (f.t) f.t.value = item.title || "";
          f.x.value = item.text || "";
          f.x.focus();
          f.onsubmit = async function (ev) {
            ev.preventDefault();
            var sb = f.querySelector("[type=submit]"); sb.disabled = true;
            var body = { type: item.type, id: item.id, text: f.x.value.trim(), note: f.n.value.trim() || undefined };
            if (f.t) body.title = f.t.value.trim() || undefined;
            if (!isMember) body.anonymous_key = anonKey();
            var r = await req("POST", "/v1/edit", body);
            sb.disabled = false;
            if (r.status === 200) {
              area.innerHTML = "";
              msg.textContent = T.saved;
              if (r.body.saved) onSaved({ title: body.title || item.title, text: body.text, edited_at: new Date().toISOString() });
            } else {
              msg.textContent = r.status === 423 ? T.locked : r.status === 429 ? T.editLimit : (r.body.message || T.fail);
              if (r.status === 401 && r.body.edit_url) { area.innerHTML = '<a class="away" href="' + esc(r.body.edit_url) + '" target="_blank" rel="noopener">' + esc(T.editAway) + " ↗</a>"; }
            }
          };
        } else if (w === "cancel") {
          area.innerHTML = "";
        } else if (w === "hist") {
          if (area.querySelector("ol.h")) { area.innerHTML = ""; return; }
          area.innerHTML = '<div class="hint">' + esc(T.loading) + "</div>";
          var r = await req("GET", "/v1/history?type=" + item.type + "&id=" + encodeURIComponent(item.id));
          var list = (r.status === 200 && r.body.revisions) || [];
          area.innerHTML = !list.length ? '<div class="hint">' + esc(r.status === 200 ? T.noHist : (r.body.message || T.fail)) + "</div>" :
            '<ol class="h">' + list.map(function (v) {
              return "<li><span class=\"who\">" + esc(v.editor) + " · " + esc(day(v.created_at)) + (v.is_revert ? " · " + esc(T.revert) : "") + "</span>" +
                (v.note && !v.is_revert ? " " + esc(v.note) : "") +
                "<details><summary>" + esc(T.before) + "</summary><pre>" + esc((v.before.title ? v.before.title + "\n" : "") + (v.before.text || "")) + "</pre></details></li>";
            }).join("") + "</ol>";
        }
      };
    }
    function day(iso) {
      var d = new Date(iso);
      if (isNaN(d)) return "";
      var p = function (n) { return (n < 10 ? "0" : "") + n; };
      return (d.getMonth() + 1) + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
    }

    function renderAnswer(r) {
      var out = $(".out");
      var b = r.body;
      if (r.status === 429) { out.innerHTML = '<div class="err">' + esc(T.limit) + "</div>"; return; }
      if (r.status === 503) { out.innerHTML = '<div class="err">' + esc(T.busy) + "</div>"; return; }
      if (r.status !== 200) { out.innerHTML = '<div class="err">' + esc(b.message || T.fail) + "</div>"; return; }
      state.lastCard = null;
      if (b.card) {
        showCard(b.card, r.question);
        // 확장 전용 규칙이면 그 확장 칩을 켜 둔다 (탭 둘러보기용, 답은 칩과 상관없음)
        var autoIds = (b.auto_expansion_ids || []).filter(function (x) { return x; });
        if (picker && autoIds.length && state.content) {
          var sel = (state.content.expansions || []).map(function (x) { return x.id; });
          var add = autoIds.filter(function (x) { return sel.indexOf(x) < 0; });
          if (add.length) {
            state.autoExp = state.autoExp || {};
            add.forEach(function (x) { state.autoExp[x] = true; });
            state.expSel = sel.concat(add).slice(0, 10);
            state.picked = true;
            try { localStorage.setItem(expKey, JSON.stringify(state.expSel)); } catch (err) { /* 무시 */ }
            load();
          }
        }
        if (typeof opts.onAnswer === "function") { try { opts.onAnswer(b); } catch (e) { /* 무시 */ } }
        return;
      }
      if (b.source === "ai" && b.grounded === false && !b.qa_id) {
        out.innerHTML = '<div class="ans opinion"><div class="muted" style="padding:0 0 4px">' + esc(T.noGround) + '</div><div class="md" style="padding:0">' + md(b.answer || "") + "</div></div>";
        return;
      }
      var opinion = /^(참고 의견|Opinion)\s*:/.test(b.answer || "");
      var text = opinion ? b.answer.replace(/^(참고 의견|Opinion)\s*:\s*/, "") : b.answer;
      var chips = [];
      if (opinion) chips.push('<span class="chip">' + esc(T.opinion) + "</span>");
      if (b.is_verified) chips.push('<span class="chip v">' + esc(T.verified) + "</span>");
      else if (b.source === "cache") chips.push('<span class="chip">' + esc(T.cached) + "</span>");
      else chips.push('<span class="chip">' + esc(T.fresh) + "</span>");
      (b.sources || []).forEach(function (s) {
        var sec = SECTIONS.filter(function (x) { return x.key === s.section; })[0];
        chips.push('<span class="chip">' + esc(T.source) + ": " + esc(sec ? sec[lang] : s.rule_category) + (s.source_ref ? " · " + esc(s.source_ref) : "") + "</span>");
      });
      if (typeof b.remaining === "number") chips.push('<span class="chip">' + esc(T.left) + " " + b.remaining + "</span>");
      var steps = "";
      if (isScene(b.scene_json)) {
        state.answerScene = b.scene_json; state.answerStep = 0;
        steps = '<div data-scene="answer">' + sceneBlock(b.scene_json, 0, state.content && state.content.assets, "ans", lang, narrow()) + "</div>";
      } else if (b.scene_json && b.scene_json.steps && b.scene_json.steps.length > 1) {
        steps = '<ol class="steps">' + b.scene_json.steps.map(function (s) { return "<li>" + esc(s.text) + "</li>"; }).join("") + "</ol>";
      }
      var fb = "";
      if (b.qa_id) {
        fb = '<div class="fb"><button data-fb="upvote">👍 ' + esc(T.helpful) + '</button><button data-fb="wrong">' + esc(T.wrong) + '</button><span class="note"></span></div>';
      }
      out.innerHTML = '<div class="ans' + (opinion ? " opinion" : "") + '"><div class="meta">' + chips.join("") + "</div>" +
        (b.grounded === false ? '<div class="muted" style="padding:0 0 4px">' + esc(T.noGround) + "</div>" : "") +
        '<div class="md" style="padding:0">' + md(text) + "</div>" + steps + fb + "</div>";
      if (b.qa_id) {
        wireFeedback(b.qa_id);
        var wb = document.createElement("div");
        $(".out .ans").appendChild(wb);
        wikiBox(wb, { type: "answer", id: b.qa_id, text: b.answer, locked: b.locked, edited_at: b.edited_at }, function (v) {
          b.answer = v.text; b.is_verified = false; b.edited_at = v.edited_at;
          renderAnswer({ status: 200, body: b });
        });
      }
      if (typeof opts.onAnswer === "function") { try { opts.onAnswer(b); } catch (e) { /* 콜백 오류는 무시 */ } }
    }

    function wireFeedback(qaId) {
      var box = $(".out .fb");
      var note = box.querySelector(".note");
      async function send(type, fix) {
        var r = await req("POST", "/v1/feedback", { qa_id: qaId, type: type, suggested_fix: fix || undefined, anonymous_key: isMember ? undefined : anonKey() });
        note.textContent = r.status === 200 ? (r.body.accepted ? T.thanks : T.already) : (r.body.message || T.fail);
      }
      box.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-fb]");
        if (!b) return;
        if (b.getAttribute("data-fb") === "upvote") { b.disabled = true; send("upvote"); return; }
        if (box.querySelector(".fix")) return;
        var f = document.createElement("div");
        f.className = "fix";
        f.innerHTML = '<textarea maxlength="2000" placeholder="' + esc(T.fixPh) + '"></textarea><button>' + esc(T.sendFix) + "</button>";
        box.appendChild(f);
        f.querySelector("button").addEventListener("click", function () {
          f.querySelector("button").disabled = true;
          send("errata_report", f.querySelector("textarea").value.trim());
        });
      });
    }

    $("form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var ta = $("textarea"), btn = $("button.go");
      var q = ta.value.trim();
      if (!q) return;
      btn.disabled = true;
      $(".out").innerHTML = '<div class="muted">' + esc(T.thinking) + "</div>";
      try {
        var ar = await req("POST", "/v1/ask", Object.assign(gameBody(), { question: q }));
        ar.question = q;
        renderAnswer(ar);
      } catch (err) {
        $(".out").innerHTML = '<div class="err">' + esc(T.fail) + "</div>";
      }
      btn.disabled = false;
    });
    $("textarea").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("form").requestSubmit(); }
    });
    $("textarea").addEventListener("input", function () { state.openCard = null; if (state.content && hasCards()) renderFaq(); });

    // 관리 페이지 미리보기: 서버에 묻지 않고 받은 카드 하나를 이용자 화면과 똑같이 그린다 (RuleMaster.previewCard)
    if (opts.preview) {
      state.content = opts.preview.content;
      $(".box").innerHTML = '<div class="ask top"><div class="out">' + cardBlock(opts.preview.card, opts.preview.question || null) + "</div></div>";
      root.querySelectorAll("[data-report],[data-rel]").forEach(function (b) { b.disabled = true; });
      return { reload: function () {}, setGame: function () {} };
    }
    if (opts.replay) { // 서버에 묻지 않고 받은 내용으로 의견 보낸 사람이 보던 화면을 그린다
      load(opts.replay.content).then(function () { replayAt(opts.replay.context); if (opts.replay.done) opts.replay.done(whereNow()); });
      return { reload: function () {}, setGame: function () {} };
    }
    load();
    return {
      reload: load,
      setGame: function (g) {
        Object.assign(opts, g);
        if (g.api) api = String(g.api).replace(/\/$/, "");
        if (g.token) token = g.token;
        closeInspector();
        state.content = null; state.error = null; state.steps = {}; state.read = {}; state.pin = null; state.seen = {}; state.rail = null; state.play = null; state.side = 0; state.view = null; state.tag = null; state.openCard = null;
        $(".out").innerHTML = ""; $("textarea").value = ""; load();
      },
    };
  }

  // 관리 페이지 미리보기용으로 그림 함수와 스타일도 내보낸다
  // card: 카드(관리 API 모양 그대로), content: { game: {id,title}, assets: {code: {image_url,title}}, cards: [같은 게임 카드들] }
  function previewCard(target, card, content, o) {
    return mount(target, Object.assign({ api: "about:blank", widgetKey: "preview" }, o || {}, { preview: { card: card, content: content, question: (o && o.question) || null } }));
  }
  // 관리 페이지: 의견 보낸 사람이 보던 화면. content = GET /v1/content 와 같은 모양, context = 의견에 담긴 것
  function replay(target, content, context, o) {
    return mount(target, Object.assign({ api: "about:blank", widgetKey: "replay", expansionPicker: false, wikiEdit: false }, o || {}, { gameId: content.game.id, replay: { content: content, context: context || {}, done: o && o.done } }));
  }
  global.RuleMaster = { mount: mount, previewCard: previewCard, replay: replay, version: "2.7.1", renderScene: renderScene, sceneBlock: sceneBlock, isScene: isScene, forExpansions: forExpansions, css: CSS };
})(typeof window !== "undefined" ? window : this);

/**
 * [MOBILE SHELL] 모바일 전용 공통 뼈대 — 하단 고정 탭바 + 아바타 드로어 + 더보기 시트
 * 🌟 [신규] PC index.html의 로그인 박스(auth.js renderWidget)를 그대로 재사용하지 않고,
 *    "데이터 조회 로직은 동일하게, 화면 마크업만 모바일 전용으로 새로 작성"하는 원칙으로 만듦.
 *    Boako.db/Boako.state는 core.js를 그대로 공유하므로 PC와 로그인 세션이 완전히 동일하게 유지됨.
 * 🌟 [버그수정] Boako.Team.syncStatus()가 profiles.full_name을 조회해서
 *    Boako.state.user.nickname을 채우는 유일한 지점이었는데(PC auth.js도 로그인마다 이걸 부름),
 *    처음엔 여기서 이걸 안 불러서 닉네임이 항상 비어 하드코딩된 "사용자"만 뜨던 문제 — init()/
 *    onAuthStateChange 양쪽에서 호출하도록 수정. 팀 소속 여부(Boako.state.team)도 같은 함수가
 *    채움 — PC 전용 DOM 참조는 전부 null 가드돼있어 모바일에서 그대로 불러도 안전해서 재구현 없이
 *    그대로 재사용(드로어에 팀 소속 배지도 같이 추가).
 * 🌟 [버그수정] 상단바 아바타가 항상 👤 고정 이모지였던 문제 — 드로어의 프사 계산(커스텀/카카오)과
 *    같은 값으로 상단바 이미지도 함께 갱신하도록 renderDrawer()에서 한 번에 처리(두 곳이 따로
 *    놀지 않도록 단일 지점에서 동기화).
 * 🌟 [2단계: 화면별 포팅] "랭킹"(mobile_team.js), "소식지"(mobile_newsfeed.js),
 *    "토너먼트"(mobile_tournament.js) 연결 완료. 더보기 시트를 다른 화면(시즌 선택 등)이
 *    재사용할 수 있도록 openMoreSheet/openCustomSheet 추가.
 *    앱 최초 로드 시 PC의 View.render('main')과 동일하게 소식지 탭을 기본으로 자동 로드.
 * 🌟 [명칭 정정] 하단 탭/더보기 시트의 항목 라벨을 PC 상단 메뉴바(index.html #boako-main-nav-bar)와
 *    완전히 통일 — 처음에 "팀"이라는 이름을 임의로 붙였던 걸 PC의 실제 메뉴명("🏆 랭킹")으로 수정,
 *    더보기 시트도 PC 나머지 메뉴 항목을 라벨/순서 그대로(임의 작명 없이) 채움.
 * 🌟 [신규] 더보기 버튼/개별 시트 항목에 알림 배지 — PC의 checkTogetherBadge/checkBoardRequestBadge와
 *    동일한 조회 로직 재사용. "더보기" 안에 숨은 항목에 뭔가 있으면 더보기 버튼 자체에 점을 찍어서
 *    열어보도록 유도(집계 점) + 시트를 열면 각 항목 옆에 실제 숫자 표시. realtime 구독으로 항상 최신 유지.
 *    팀챗 안읽음은 PC에서도 세션 중 증가하는 방식(DB 단순 COUNT 불가)이라 아직 집계에 안 넣음 —
 *    팀챗 화면을 모바일로 포팅할 때 실시간 구독과 함께 추가 예정.
 * 🌟 [신규] 친구 초대 링크 적용 — captureReferralParam()/applyPendingReferral()이 이 파일 자체엔
 *    없었고 auth.js에만 정의돼있어서 로드는 되지만 아무도 안 부르고 있었음(초대 링크로 모바일에서
 *    가입해도 추천인 연결이 안 됐던 문제). 두 함수 다 DOM 의존이 없어 그대로 재사용해서 init()/
 *    onAuthStateChange 양쪽에서 호출하도록 추가.
 * 🌟 [신규] BGA 닉네임 설정 — PC의 requireBgaNickname()/saveInitialNick()은 마지막에
 *    Boako.Auth.renderWidget()을 불러 PC 전용 DOM(#login-widget-area)에서 에러가 나므로 그대로
 *    재사용 불가. 같은 조회/저장 로직(profiles.is_nick_changed, full_name)을 유지하되 화면은
 *    모바일 원칙대로 중앙 모달 대신 풀스크린 시트로 새로 작성.
 * 🌟 [신규] 실시간 알림 4종(쪽지/업적/라이벌결과/추천보너스) 구독 — achievements.js/rival_notify.js/
 *    recommend_notify.js는 자기 완결형 풀스크린 오버레이만 그려서 PC DOM 의존이 없어 그대로 재사용.
 *    messenger.js만 예외 — startRealtime() 콜백이 Boako.Auth.renderWidget()을 무조건 불러서 모바일에서
 *    에러가 나(토스트까지 못 뜨고 멈춤), 안읽은 개수 갱신+토스트만 필요한 부분을 모바일 전용으로 새로 작성.
 * 🌟 [3단계: 화면별 포팅] 더보기 시트의 "🛡️ 팀 창단"(무소속이면 "팀 창단", 소속이면 "팀 관리"로
 *    라벨 자동 전환)과 드로어의 "💬 팀챗"에 openTeamHub() 연결 — js/mobile_team_hub.js(팀 본부+
 *    작전회의실)로 진입. 팀챗은 별도 배지 없이도 바로 채팅 탭으로 들어갈 수 있게 tab 인자로 구분.
 * 🌟 [4단계: 화면별 포팅] 드로어의 "📬 쪽지"에 openMessenger() 연결 — js/mobile_messenger.js로
 *    진입. 실시간 쪽지 채널(startMessengerRealtime)이 이미 안읽은 배지 갱신용으로 구독 중이므로,
 *    쪽지함 화면이 별도 채널을 새로 만들지 않고 이 채널의 콜백에 편승(handleRealtimeInsert 호출).
 * 🌟 [5단계: 화면별 포팅] 상단바 🔍 아이콘에 openSearch() 연결 — js/mobile_search.js(통합검색)로 진입.
 * 🌟 [6단계: 화면별 포팅] 드로어의 "🔬 전력분석실"에 openPowerAnalysis() 연결 —
 *    js/mobile_power_analysis.js로 진입.
 * 🌟 [7단계: 화면별 포팅] 더보기 시트의 "👥 팀 목록"에 openTeamList() 연결 —
 *    js/mobile_team_list.js로 진입.
 * 🌟 [8단계: 화면별 포팅] 드로어의 "🎒 인벤토리"에 openInventory() 연결 —
 *    js/mobile_inventory.js로 진입.
 * 🌟 [9단계: 화면별 포팅] 더보기 시트의 "🤝 같이 하자"에 openTogether() 연결 —
 *    js/mobile_together.js로 진입.
 * 🌟 [10단계: 화면별 포팅] 더보기 시트의 "📅 일정표"에 openSchedule() 연결 —
 *    js/mobile_schedule.js로 진입.
 * 🌟 [11단계: 화면별 포팅] 더보기 시트의 "⚡ 라이벌 매치"에 openRival() 연결 —
 *    js/mobile_rival.js로 진입.
 * 🌟 [12단계: 화면별 포팅] 더보기 시트의 "📝 게시판"에 openBoard() 연결 —
 *    js/mobile_board.js로 진입.
 * 🌟 [13단계: 화면별 포팅] 더보기 시트의 "⚔️ 대항전"에 openMatch() 연결 —
 *    js/mobile_match.js로 진입. 이와 함께, Boako.View.render('team')이 실제로 팀 본부의 "대항전" 탭(record)까지 연결되도록
 *    전역 View.render 패치를 확장(그 외 인자는 기존처럼 조용히 무시).
 * 🌟 [14단계: 화면별 포팅] 더보기 시트의 "🎯 리그 콘텐츠"에 openLeague() 연결 —
 *    js/mobile_league.js로 진입. 모바일 화면 포팅 전체 예정 목록의 마지막 단계.
 * 🌟 [전역 패치] Boako.Auth.renderWidget()과 Boako.View.render(...)를 모바일 세션 전체에서
 *    안전한 버전으로 재정의(init() 최상단) — shop.js/league.js 등 앞으로 재사용할 PC 모듈들이
 *    구매·처리 완료 후 관용적으로 부르는 이 두 함수를 화면마다 개별 우회할 필요가 없어짐.
 * 🌟 [버그수정] refreshMoreBadge — 관리자 공지(is_notice=true)가 "요청" 카테고리에 등록돼있으면
 *    댓글이 안 달리는 게 당연한데도 "미답변 요청"으로 잘못 집계되던 문제. PC auth.js와 동일하게
 *    공지글은 제외.
 * 🌟 [15단계: 화면별 포팅 + 버그수정] 더보기 시트의 "📋 전적기록" 항목이 다른 항목들과 달리
 *    onclick 자체가 빠져있던 걸 발견 — openArchive() 진입점을 추가해서 js/mobile_archive.js로 연결.
 * 🌟 [버그수정] "☕ 카페" 항목이 window.open()으로 새 창을 열려고 했는데 모바일 웹뷰에서 팝업이
 *    막혀서 안 열리던 문제 — BGA 링크(requireBgaNickname)처럼 실제 <a href target="_blank"> 태그로 교체.
 * 🌟 [4단계 추가] 대항전 소통채널/같이하자/챌린지 그룹채팅 3종 + 일정투표/모집상태/매칭상태 변화까지
 *    총 6개 테이블을 실시간 구독(mobile-group-chats-changes 채널). 도입 당시엔 PC의 탭 리더 선출
 *    구조에 편승하지 않고 DM 채널과 동일하게 탭마다 무조건 구독했으나, 이후 모바일 전용 미니
 *    코디네이터로 리팩토링됨(자세한 내용은 아래 별도 주석 참고).
 * 🌟 [신규] PC/모바일 자동분기 Cloudflare Worker(boako-device-router)와 짝을 맞추는 수동 전환 링크
 *    "🖥️ PC 버전으로 보기" — 드로어 맨 아래, 로그인 여부와 무관하게 항상 보이는 위치에 배치
 *    (로그인 전엔 카카오 로그인 버튼 아래, 로그인 후엔 로그아웃 버튼 바로 옆). PC 쪽의 짝
 *    (js/auth.js 로그인 위젯 "📱 모바일 버전으로 보기")도 동일하게 "계정 영역 맨 아래, 로그아웃
 *    버튼 옆"에 둬서 양쪽 위치가 서로 대응되도록 통일함. Worker의 /__view/desktop 경로로
 *    이동하면 Worker가 쿠키(force_desktop=1)를 심고 루트(/)로 리다이렉트함.
 * 🌟 [리팩토링] 쪽지/그룹채팅/더보기 배지 실시간 3종(mobile-messages-changes,
 *    mobile-group-chats-changes, mobile-more-badge-global)이 모바일 탭마다 무조건 각자
 *    구독돼서 탭 수에 비례해 Realtime 동시 연결이 계속 늘어나던 문제 수정 — 유저 한 명이
 *    탭만 늘려도 Supabase 프로젝트 전체의 Peak Connections를 혼자 잠식할 수 있는 구조였음.
 *    js/realtime_coordinator.js의 화면 전용 미니 코디네이터(createGroup('mobile-shell'))를
 *    도입해 "같은 브라우저의 모바일 탭들"끼리만 리더 선출 — 리더 탭 하나만 실제 소켓 3개를
 *    열고 나머지는 중계만 받아서, 탭을 몇 개 열어도 이 브라우저가 차지하는 소켓 수는 항상
 *    최대 3개로 고정됨. PC의 전역 RealtimeCoordinator(messenger.js가 쓰는 것)와는 별개의
 *    독립된 그룹이라 여전히 PC 탭과 리더를 다투지 않음(그 이유는 아래 startMessengerRealtime
 *    주석 참고) — 그래서 PC 탭 + 모바일 탭을 동시에 켜둔 경우엔 최대 2세트(각 플랫폼당 1개)
 *    까지만 늘고, 그 이상은 탭을 아무리 늘려도 늘지 않음.
 */
window.Boako = window.Boako || {};
Boako.MobileShell = {

    activeTab: 'feed',

    // 🌟 [신규] 시즌 스플래시 — 모바일은 auth.js의 로그인 흐름을 쓰지 않아서 PC처럼 자동으로 안 떴음.
    // 팀 소속자는 'global', 무소속/비로그인은 'ranking' 규칙(season_splash.js가 둘을 구분)을 그대로 사용.
    // 하루 1회 노출 여부와 중복 방지는 season_splash.js 내부에서 판단.
    triggerSeasonSplash: async () => {
        try {
            if (!Boako.SeasonSplash) await Boako.Util.loadScript('/js/season_splash.js');
            const isTeamMember = !!(Boako.state.team && Boako.state.team.info);
            await Boako.SeasonSplash.maybeShow(isTeamMember ? 'global' : 'ranking');   // 스플래시를 띄웠다면 확인 버튼을 누를 때까지 기다림
        } catch (e) { console.warn('시즌 스플래시 로드 실패', e); }
    },

    init: async () => {
        // 🌟 [신규] 친구 초대 링크(?ref=추천인id) 캡처 — PC auth.js와 동일하게, Boako.db 생성보다도
        // 먼저(로그인 여부 무관하게) 실행돼야 함. Boako.Auth.captureReferralParam은 DOM 의존이
        // 전혀 없어(localStorage만 다룸) 그대로 재사용 가능.
        Boako.Auth.captureReferralParam();

        // 🌟 [전역 버그 회피] 여러 PC 모듈(shop.js/league.js/match.js 등)이 구매·처리 완료 후
        // 관용적으로 Boako.Auth.renderWidget()(로그인 위젯 갱신)과 Boako.View.render(...)(PC
        // 화면 전환)를 호출하는데, 모바일엔 둘 다 대응하는 게 없어서 에러가 남 — Boako.View는
        // core.js가 페이지 로드 시 미리 빈 객체({})로 선언해둬서 .render 자체가 없어 즉시 에러.
        // 매 화면(mobile_*.js)마다 개별적으로 이 두 함수를 우회하는 대신, 모바일 세션 전체에서
        // 한 번만 안전한 버전으로 재정의해서 앞으로 재사용할 모든 PC 모듈이 자동으로 안전해지도록 함.
        Boako.Auth.renderWidget = () => Boako.MobileShell.renderDrawer();
        Boako.View.render = async (page) => {
            // 🌟 [13단계] PC 모듈이 팀 본부로 보낼 때
            // Boako.View.render('team').then(() => Boako.View.switchTeamTab('record'))를 부름 —
            // match.js 파일은 건드리지 않고, 이 경로만 실제로 모바일 팀 본부의 "대항전" 탭으로 연결.
            if (page === 'team') {
                await Boako.MobileShell.openTeamHub('record');
                return;
            }
            // 그 외 페이지는 모바일이 각 mobile_*.js 자신의 재렌더 함수로 갱신을 담당하므로,
            // PC 모듈이 관용적으로 부르는 이 호출은 에러만 나지 않게 조용히 무시함
        };
        // 🌟 [13단계] PC 전용 팀 페이지 내부 탭 전환 함수 — 위에서 render('team')이 이미
        // openTeamHub('record')로 목적지 탭까지 확정해서 보여주므로, 뒤이어 불리는 이 함수는
        // 할 일이 없어 조용히 무시(없으면 .then() 체인에서 함수 없음 에러가 남).
        Boako.View.switchTeamTab = () => {};

        // core.js가 Boako.db를 만들지 않으므로(원래 auth.js의 init 초반부가 하던 일) 여기서 직접 생성
        if (!Boako.db) {
            Boako.db = supabase.createClient(Boako.config.url, Boako.config.key);
        }

        const { data: { session } } = await Boako.db.auth.getSession();
        if (session?.user) {
            Boako.state.user = session.user;
        }

        // 🌟 [버그수정] Boako.Team.syncStatus()가 profiles.full_name을 조회해서
        // Boako.state.user.nickname을 채우는 유일한 지점이었는데(PC auth.js도 로그인마다 이걸 부름),
        // 여기서 안 부르니 닉네임이 항상 비어서 하드코딩된 "사용자"만 뜨던 문제.
        // 팀 소속 여부(Boako.state.team)도 같은 함수가 채움 — PC 전용 DOM 참조는 전부
        // null 가드돼있어 모바일에서 그대로 불러도 안전해서 재구현 없이 그대로 재사용.
        if (Boako.state.user) {
            if (!Boako.Team.syncStatus) await Boako.Util.loadScript('/js/team.js');
            await Boako.Team.syncStatus();

            // 🌟 [신규] 대기 중인 추천인이 있으면 적용(1회성, 이미 있으면 무시) —
            // Boako.Auth.applyPendingReferral도 DOM 의존 없이 RPC만 부르므로 그대로 재사용.
            await Boako.Auth.applyPendingReferral();

            // 🌟 [신규] BGA 닉네임 미설정 유저는 기록이 영원히 매칭 안 되므로 최우선으로 확인.
            // PC의 requireBgaNickname()/saveInitialNick()은 마지막에 Boako.Auth.renderWidget()을
            // 불러 PC 전용 DOM(#login-widget-area)에서 에러가 나서, 모바일 전용으로 새로 작성.
            await Boako.MobileShell.requireBgaNickname();

            // 🌟 [신규] 실시간 알림 4종 구독. achievements/rival_notify/recommend_notify는
            // 자기 완결형 풀스크린 오버레이만 그려서 PC 전용 DOM 의존이 없어 그대로 재사용 가능.
            // messenger.js만 예외 — startRealtime() 콜백이 Boako.Auth.renderWidget()을 무조건
            // 불러서 모바일에서 에러가 나(토스트까지 못 뜨고 멈춤), 그 부분만 모바일 전용으로 새로 작성.
            Boako.MobileShell.startMessengerRealtime();
            if (!Boako.Achievements) await Boako.Util.loadScript('/js/achievements.js');
            Boako.Achievements.startRealtime();
            Boako.Achievements.checkUnseenAchievements();
            if (!Boako.RivalNotify) await Boako.Util.loadScript('/js/rival_notify.js');
            Boako.RivalNotify.startRealtime();
            Boako.RivalNotify.checkUnseenResults();
            if (!Boako.RecommendNotify) await Boako.Util.loadScript('/js/recommend_notify.js');
            Boako.RecommendNotify.startRealtime();
            Boako.RecommendNotify.checkUnseenResults();
        }

        Boako.MobileShell.bindTabBar();
        await Boako.MobileShell.renderDrawer();
        Boako.MobileShell.renderSheet();

        // 🌟 [신규] "더보기" 안에 숨은 항목 중 알림이 있으면, 더보기 버튼 자체에 점을 찍어서
        // 클릭을 유도. PC의 checkTogetherBadge/checkBoardRequestBadge와 동일한 조회 로직 재사용.
        Boako.MobileShell.refreshMoreBadge();
        Boako.MobileShell.subscribeMoreBadge();

        // 🌟 [신규] PC가 첫 로드 시 View.render('main')(=소식지)을 그리는 것과 동일하게,
        // 모바일도 앱을 열자마자 하단 탭바의 기본 탭(소식지)을 자동으로 로드
        Boako.MobileShell.switchTab('feed');
        // 🌟 [신규] 사용법 영상 안내 — 모바일은 기록기 설치 안내가 없어서 앱을 열 때 직접 호출 (이미 답했으면 안 뜸).
        // 시즌 스플래시가 먼저 뜨면 그 확인이 끝난 뒤에 이어서 노출.
        Boako.MobileShell.triggerSeasonSplash().finally(() => Boako.Auth.maybeShowUsageVideoPrompt());

        // 로그인 상태 변화(로그아웃 등)에도 드로어 내용이 갱신되도록
        Boako.db.auth.onAuthStateChange(async (e, s) => {
            if (e === 'INITIAL_SESSION') return;
            Boako.state.user = s?.user || null;
            if (Boako.state.user) {
                if (!Boako.Team.syncStatus) await Boako.Util.loadScript('/js/team.js');
                await Boako.Team.syncStatus();
                await Boako.Auth.applyPendingReferral();
                await Boako.MobileShell.requireBgaNickname();

                Boako.MobileShell.startMessengerRealtime();
                if (!Boako.Achievements) await Boako.Util.loadScript('/js/achievements.js');
                Boako.Achievements.startRealtime();
                Boako.Achievements.checkUnseenAchievements();
                if (!Boako.RivalNotify) await Boako.Util.loadScript('/js/rival_notify.js');
                Boako.RivalNotify.startRealtime();
                Boako.RivalNotify.checkUnseenResults();
                if (!Boako.RecommendNotify) await Boako.Util.loadScript('/js/recommend_notify.js');
                Boako.RecommendNotify.startRealtime();
                Boako.RecommendNotify.checkUnseenResults();
                Boako.MobileShell.triggerSeasonSplash();
            } else {
                Boako.state.team = null;
                Boako.MobileShell.stopMessengerRealtime();
                if (Boako.Achievements?.stopRealtime) Boako.Achievements.stopRealtime();
                if (Boako.RivalNotify?.stopRealtime) Boako.RivalNotify.stopRealtime();
                if (Boako.RecommendNotify?.stopRealtime) Boako.RecommendNotify.stopRealtime();
            }
            await Boako.MobileShell.renderDrawer();
        });
    },

    // ========== 🌟 [신규] BGA 닉네임 설정 (PC requireBgaNickname/saveInitialNick과 동일 로직,
    // 모달 대신 모바일 원칙에 따라 풀스크린 시트로 새로 작성) ==========
    requireBgaNickname: async () => {
        if (document.getElementById('mobile-nick-modal')) return;

        try {
            const { data: profile } = await Boako.db.from('profiles')
                .select('is_nick_changed')
                .eq('id', Boako.state.user.id)
                .single();
            if (profile && profile.is_nick_changed === 1) return; // 이미 설정한 유저 — 다시 안 띄움
        } catch (e) {
            console.error('닉네임 변경 여부 확인 실패:', e);
            return; // 확인 자체가 실패하면 억지로 안 띄움 (PC와 달리 재시도 없이 조용히 넘어감)
        }

        const modalHtml = `
            <div id="mobile-nick-modal" style="position:fixed; inset:0; z-index:9999; background:#fff; display:flex; flex-direction:column; padding:24px 20px; padding-top:calc(24px + env(safe-area-inset-top));">
                <div style="text-align:center; margin-top:24px;">
                    <div style="font-size:40px; margin-bottom:10px;">🎮</div>
                    <div style="font-size:18px; font-weight:900; color:#1e293b;">BGA 닉네임 설정</div>
                    <div style="font-size:12px; color:#94a3b8; font-weight:700; margin-top:6px;">리그 기록 연동을 위해 꼭 필요해요!</div>
                </div>
                <div style="margin-top:28px;">
                    <div style="font-size:12.5px; color:#64748b; font-weight:700; text-align:center; line-height:1.6; margin-bottom:14px;">
                        보드게임 아레나에서 사용 중인<br><span style="color:#ef4444;">정확한 닉네임</span>을 입력해주세요.
                    </div>
                    <a href="https://boardgamearena.com/" target="_blank" rel="noopener" style="display:block; text-align:center; font-size:12px; font-weight:900; color:#4f46e5; margin-bottom:16px;">BGA에서 내 닉네임 확인하러 가기 →</a>
                    <input type="text" id="mobile-nick-input" value="${Boako.Util.escapeHtml(Boako.state.user.nickname || '')}" placeholder="대소문자 구별하여 정확히 입력" style="width:100%; border:2px solid #e2e8f0; border-radius:12px; padding:14px; text-align:center; font-weight:900; font-size:16px; color:#1e293b;">
                </div>
                <div style="flex:1;"></div>
                <button onclick="Boako.MobileShell.saveInitialNick()" style="width:100%; background:#1e293b; color:#fff; font-weight:900; font-size:14px; padding:15px; border-radius:12px;">확인 및 설정 완료</button>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    saveInitialNick: async () => {
        const inputEl = document.getElementById('mobile-nick-input');
        const newValue = inputEl.value.trim();
        if (!newValue) {
            Boako.Util.toast('닉네임을 입력해 주세요!');
            inputEl.focus();
            return;
        }

        try {
            const { error } = await Boako.db.from('profiles').update({
                full_name: newValue,
                is_nick_changed: 1
            }).eq('id', Boako.state.user.id);
            if (error) throw new Error(error.message);

            Boako.state.user.nickname = newValue;
            document.getElementById('mobile-nick-modal')?.remove();
            await Boako.MobileShell.renderDrawer(); // 🌟 PC의 renderWidget() 대신 모바일 드로어 갱신
            Boako.Util.toast('🎉 BGA 닉네임이 완벽하게 연동되었습니다!');
        } catch (e) {
            Boako.Util.toast('수정 실패: ' + e.message);
        }
    },

    // ========== 🌟 [리팩토링] 쪽지/그룹채팅/더보기 배지 실시간 3종을 모바일 전용 미니
    // 코디네이터(createGroup('mobile-shell'))로 통합 구독. 예전엔 모바일 탭을 열 때마다
    // (같은 브라우저에서 탭이 여러 개면 탭 수만큼) 무조건 이 3개 채널을 각자 구독해서
    // Realtime 동시 연결 수가 탭 수에 정비례해 계속 늘어나던 문제가 있었음 — 유저 한 명이
    // 그냥 탭만 늘려도 프로젝트 전체 Peak Connections를 혼자 잠식할 수 있는 구조였음.
    // 이제 "같은 브라우저의 모바일 탭들"끼리만 리더 선출해서 리더 탭 하나만 실제 소켓 3개를
    // 열고 나머지는 중계만 받음 — 탭을 몇 개 열어도 이 브라우저가 차지하는 소켓 수는 항상
    // 최대 3개로 고정됨.
    // 🌟 PC의 전역 RealtimeCoordinator(js/messenger.js가 쓰는 것)와는 독립된 별도 그룹이라
    // PC 탭과 리더를 다투지 않음 — messenger.js가 모바일에 없는 PC 전용 DOM을 직접 호출하는
    // 문제(아래 원래 사유 참고)는 여전히 피하면서, "모바일끼리는" 탭 수에 비례해 늘어나던
    // 문제만 제거함. (PC 탭 + 모바일 탭을 동시에 켜두면 messenger.js 그룹 최대 1개 + 이 그룹
    // 최대 1개, 즉 상수 개수만 추가되고, 더 이상 "각자의 탭 수"에 비례해 늘지 않음.)
    _rtGroup: null,
    _messengerChannel: null,
    _groupChatChannel: null,
    _moreBadgeChannel: null,

    _ensureRtGroup: () => {
        if (!Boako.MobileShell._rtGroup) {
            Boako.MobileShell._rtGroup = Boako.RealtimeCoordinator.createGroup('mobile-shell');
            Boako.MobileShell._rtGroup.onRelay('dm', (msg) => Boako.MobileShell._onDmInsert(msg));
            Boako.MobileShell._rtGroup.onRelay('group-chat', (evt) => Boako.MobileShell._onGroupChatRelay(evt));
            Boako.MobileShell._rtGroup.onRelay('more-badge', () => Boako.MobileShell.refreshMoreBadge());
            Boako.MobileShell._rtGroup.onBecomeLeader(() => Boako.MobileShell._subscribeShellAsLeader());
        }
        Boako.MobileShell._rtGroup.start();
    },

    // 🌟 [신규] 쪽지 실시간 알림 (모바일 전용 — messenger.js의 startRealtime()을
    // 그대로 재사용하지 않는 유일한 예외). PC 버전은 새 쪽지 도착 시 Boako.Auth.renderWidget()과
    // Boako.Messenger.View.refreshRoomList()를 무조건 부르는데, 둘 다 PC 전용 DOM(#login-widget-area,
    // #chat-room-list 등)이 없으면 에러가 나서 그 뒤에 있는 토스트 코드까지 실행이 안 됨.
    // 안읽은 개수 갱신(=아바타 드로어 재렌더)과 토스트만 필요한 부분이라 가볍게 새로 작성.
    // 🌟 [4단계 추가] 대항전 소통채널/같이하자/챌린지 그룹채팅 3종 + 일정투표/모집상태/매칭상태
    // 변화까지 총 6개 테이블을 PC(js/messenger.js _subscribeChannelsAsLeader)와 동일하게 구독.
    // PC 그대로 재사용하지 않는 이유: PC의 _subscribeChannelsAsLeader()는 탭 리더로 선출되는
    // 순간 리더 탭 안에서 PC 전용 View.refreshRoomList()/View.openRoom()을 직접 호출하도록
    // 하드코딩돼있어서, 모바일 탭이 리더가 되면 그 시점에 바로 에러가 남 — 그래서 PC의 전역 탭
    // 리더 선출에 직접 편승하지 않고, 위 모바일 전용 미니 코디네이터(_rtGroup)로 구독함.
    startMessengerRealtime: () => {
        if (!Boako.state.user) return;
        Boako.MobileShell._ensureRtGroup();
        // onBecomeLeader는 "리더가 되는 순간"에만 발화하므로, 이미 리더인 탭에서 로그인이
        // 나중에 일어난 경우(더보기 배지 구독이 로그인 전에 먼저 시작된 경우 등)를 대비해
        // 지금 리더 상태면 쪽지/그룹챗 구독을 바로 한 번 더 시도해줌.
        if (Boako.MobileShell._rtGroup.isLeader()) Boako.MobileShell._subscribeMessengerAsLeader();
    },

    // 🌟 이 탭이 리더일 때만(그리고 아직 구독 안 했을 때만) 실제 채널 구독 — 더보기 배지는
    // 로그인 여부와 무관하게 항상 구독하고, 쪽지/그룹챗은 로그인 상태일 때만 구독함.
    _subscribeShellAsLeader: () => {
        if (!Boako.MobileShell._moreBadgeChannel) {
            Boako.MobileShell._moreBadgeChannel = Boako.RT.channel('mobile-more-badge-global')
                .on('postgres_changes', { event: '*', schema: 'public', table: 'together_posts' }, () => Boako.MobileShell._onMoreBadgeChange())
                .on('postgres_changes', { event: '*', schema: 'public', table: 'board_posts' }, () => Boako.MobileShell._onMoreBadgeChange())
                .on('postgres_changes', { event: '*', schema: 'public', table: 'board_comments' }, () => Boako.MobileShell._onMoreBadgeChange())
                .subscribe();
        }
        if (Boako.state.user) Boako.MobileShell._subscribeMessengerAsLeader();
    },

    _subscribeMessengerAsLeader: () => {
        if (!Boako.MobileShell._messengerChannel) {
            // 🛡️ 전체 사용자의 쪽지를 받지 않고 내가 받는/보내는 쪽지만 구독 (DB 부하 감소)
            const _onMsg = async (payload) => {
                await Boako.MobileShell._onDmInsert(payload.new);
                if (Boako.MobileShell._rtGroup) Boako.MobileShell._rtGroup.broadcast('dm', payload.new);
            };
            const _myUid = Boako.state.user.id;
            Boako.MobileShell._messengerChannel = Boako.RT.channel('mobile-messages-changes')
                .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${_myUid}` }, _onMsg)
                .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `sender_id=eq.${_myUid}` }, _onMsg)
                .subscribe();
        }

        // 🌟 [4단계 추가] 그룹채팅 3종 + 부가 상태변화 3종, PC와 동일한 반응(방 목록 갱신/열려있으면
        // 즉시 재렌더/아니면 토스트)을 Boako.MobileMessenger.handleGroupChatEvent에 위임
        if (Boako.MobileShell._groupChatChannel) return;
        Boako.MobileShell._groupChatChannel = Boako.RT.channel('mobile-group-chats-changes')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'grandprix_match_chats' }, (payload) => {
                Boako.MobileShell._relayGroupChatEvent('match_channel', `match_channel_${payload.new.room_id}`, payload.new, '📣 [대항전] 채널에 새 메시지가 도착했습니다!');
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_polls' }, (payload) => {
                Boako.MobileShell._relayGroupChatEvent('match_channel', `match_channel_${payload.new?.target_id}`, null, null);
            })
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'together_chats' }, (payload) => {
                Boako.MobileShell._relayGroupChatEvent('together', `together_${payload.new.post_id}`, payload.new, '🎲 [같이하자] 채팅방에 새 메시지가 도착했습니다!');
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'together_posts' }, () => {
                Boako.MobileShell._relayGroupChatEvent(null, null, null, null);
            })
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'challenge_chats' }, (payload) => {
                Boako.MobileShell._relayGroupChatEvent('challenge', `challenge_${payload.new.challenge_id}`, payload.new, '🔥 [챌린지] 채팅방에 새 메시지가 도착했습니다!');
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'challenges' }, () => {
                Boako.MobileShell._relayGroupChatEvent(null, null, null, null);
            })
            .subscribe();
    },

    // 🌟 리더가 실제 그룹챗 이벤트를 받으면 로컬 반응 + 팔로워 탭에 중계
    _relayGroupChatEvent: (type, roomId, payload, toastMsg) => {
        const evt = { type, roomId, payload, toastMsg };
        Boako.MobileShell._onGroupChatRelay(evt);
        if (Boako.MobileShell._rtGroup) Boako.MobileShell._rtGroup.broadcast('group-chat', evt);
    },

    // 🌟 리더가 더보기 배지 변화를 받으면 로컬 반응 + 팔로워 탭에 중계
    _onMoreBadgeChange: () => {
        Boako.Util.debounce('more-badge', () => {
            Boako.MobileShell.refreshMoreBadge();
            if (Boako.MobileShell._rtGroup) Boako.MobileShell._rtGroup.broadcast('more-badge', null);
        });
    },

    // 🌟 리더/팔로워 공통 반응 로직 (쪽지)
    _onDmInsert: async (newMsg) => {
        const myId = Boako.state.user?.id;
        if (!myId) return;
        if (newMsg.receiver_id === myId || newMsg.sender_id === myId) {
            // 그 대화를 지금 보고 있을 때는 울리지 않음
            const openRoom = document.getElementById('mobile-msg-thread') && Boako.MobileMessenger?.activeConversation?.roomId;
            const isReading = !document.hidden && openRoom === (newMsg.match_id || newMsg.sender_id);
            if (newMsg.receiver_id === myId && !isReading) Boako.Util.messageChime(newMsg.message_id);
            await Boako.MobileShell.renderDrawer(); // 안읽은 쪽지 수 재조회 + 상단바/드로어 배지 갱신
            // 🌟 [신규] 쪽지함 화면이 지금 열려있으면 그 화면도 실시간으로 갱신 (모듈이 로드 안 됐으면 조용히 무시)
            if (Boako.MobileMessenger && Boako.MobileMessenger.handleRealtimeInsert) {
                Boako.MobileMessenger.handleRealtimeInsert(newMsg);
            }
            if (newMsg.receiver_id === myId) Boako.Util.toast(`💬 ${newMsg.sender_name_override}님의 쪽지가 도착했습니다!`);
        }
    },

    // 🌟 리더/팔로워 공통 반응 로직 (그룹채팅)
    _onGroupChatRelay: (evt) => {
        Boako.MobileMessenger?.handleGroupChatEvent?.(evt.type, evt.roomId, evt.payload, evt.toastMsg);
    },

    stopMessengerRealtime: () => {
        if (Boako.MobileShell._messengerChannel) {
            Boako.RT.removeChannel(Boako.MobileShell._messengerChannel);
            Boako.MobileShell._messengerChannel = null;
        }
        if (Boako.MobileShell._groupChatChannel) {
            Boako.RT.removeChannel(Boako.MobileShell._groupChatChannel);
            Boako.MobileShell._groupChatChannel = null;
        }
    },

    // ========== 하단 탭바 ==========
    bindTabBar: () => {
        document.querySelectorAll('.mobile-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => Boako.MobileShell.switchTab(btn.dataset.tab));
        });
        Boako.MobileShell.updateTabBarStyle();
    },

    switchTab: (tab) => {
        Boako.MobileShell.activeTab = tab;
        Boako.MobileShell.updateTabBarStyle();
        const area = document.getElementById('mobile-content-area');
        if (!area) return;

        // 🌟 [2단계: 화면별 포팅] "랭킹"에 이어 "소식지"/"토너먼트"도 연결. 나머지는 아직 placeholder.
        if (tab === 'ranking') {
            (async () => {
                area.innerHTML = `<div style="padding:40px 0; text-align:center; color:#94a3b8; font-weight:700; font-size:13px;">불러오는 중...</div>`;
                if (!Boako.MobileTeam) await Boako.Util.loadScript('/js/mobile_team.js');
                Boako.MobileTeam.render(area);
            })();
        } else if (tab === 'feed') {
            (async () => {
                area.innerHTML = `<div style="padding:40px 0; text-align:center; color:#94a3b8; font-weight:700; font-size:13px;">불러오는 중...</div>`;
                if (!Boako.MobileNewsfeed) await Boako.Util.loadScript('/js/mobile_newsfeed.js');
                Boako.MobileNewsfeed.render(area);
            })();
        } else if (tab === 'tournament') {
            (async () => {
                area.innerHTML = `<div style="padding:40px 0; text-align:center; color:#94a3b8; font-weight:700; font-size:13px;">불러오는 중...</div>`;
                if (!Boako.MobileTournament) await Boako.Util.loadScript('/js/mobile_tournament.js');
                Boako.MobileTournament.render(area);
            })();
        } else {
            area.innerText = `"${tab}" 탭 선택됨 (화면 포팅 예정)`;
        }
    },

    updateTabBarStyle: () => {
        document.querySelectorAll('.mobile-tab-btn').forEach(btn => {
            const isActive = btn.dataset.tab === Boako.MobileShell.activeTab;
            btn.style.color = isActive ? '#4f46e5' : '#64748b';
        });
    },

    // 🌟 [신규] "🛡️ 팀 창단"(시트)/"💬 팀챗"(드로어) 공통 진입점 — 열려있던 시트/드로어를 닫고
    // 본문 영역에 팀 본부 화면(js/mobile_team_hub.js)을 그림. tab 인자로 시작 탭(info/chat) 지정.
    // 팀 화면은 하단 고정 4탭(소식지/토너먼트/랭킹/더보기)에 없는 화면이라, 탭바 활성 표시는
    // 건드리지 않고(더보기가 눌린 상태 그대로 두는 것도 부자연스러워서) 그대로 둠.
    openTeamHub: async (tab) => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileTeamHub) await Boako.Util.loadScript('/js/mobile_team_hub.js');
        Boako.MobileTeamHub.activeTab = tab || 'info';
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileTeamHub.render(area);
    },

    // 🌟 [신규] 드로어의 "📬 쪽지" 진입점 — 열려있던 드로어를 닫고 본문 영역에 쪽지함(js/mobile_messenger.js)을 그림
    openMessenger: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileMessenger) await Boako.Util.loadScript('/js/mobile_messenger.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileMessenger.render(area);
    },

    // 🌟 [신규] 상단바 🔍 아이콘 진입점 — 본문 영역에 통합검색(js/mobile_search.js)을 그림
    openSearch: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileSearch) await Boako.Util.loadScript('/js/mobile_search.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileSearch.render(area);
    },

    // 🌟 [신규] 드로어의 "🔬 전력분석실" 진입점 — 본문 영역에 전력분석실(js/mobile_power_analysis.js)을 그림
    openPowerAnalysis: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobilePowerAnalysis) await Boako.Util.loadScript('/js/mobile_power_analysis.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobilePowerAnalysis.render(area);
    },

    // 🌟 [신규] 더보기 시트의 "👥 팀 목록" 진입점 — 본문 영역에 팀 목록(js/mobile_team_list.js)을 그림
    openTeamList: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileTeamList) await Boako.Util.loadScript('/js/mobile_team_list.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileTeamList.render(area);
    },

    // 🌟 [신규] 드로어의 "🎒 인벤토리" 진입점 — 본문 영역에 인벤토리(js/mobile_inventory.js)를 그림
    openInventory: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileInventory) await Boako.Util.loadScript('/js/mobile_inventory.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileInventory.render(area);
    },

    // 🌟 [신규] 더보기 시트의 "🤝 같이 하자" 진입점 — 본문 영역에 같이하자(js/mobile_together.js)를 그림
    openTogether: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileTogether) await Boako.Util.loadScript('/js/mobile_together.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileTogether.render(area);
    },

    // 🌟 [신규] 더보기 시트의 "📅 일정표" 진입점 — 본문 영역에 일정표(js/mobile_schedule.js)를 그림
    openSchedule: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileSchedule) await Boako.Util.loadScript('/js/mobile_schedule.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileSchedule.render(area);
    },

    // 🌟 [신규] 더보기 시트의 "⚡ 라이벌 매치" 진입점 — 본문 영역에 라이벌 매치(js/mobile_rival.js)를 그림
    openRival: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileRival) await Boako.Util.loadScript('/js/mobile_rival.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileRival.render(area);
    },

    // 🌟 [12단계: 신규] 더보기 시트의 "📝 게시판" 진입점 — 본문 영역에 게시판(js/mobile_board.js)을 그림
    openBoard: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileBoard) await Boako.Util.loadScript('/js/mobile_board.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileBoard.render(area);
    },

    // 🌟 [13단계: 신규] 더보기 시트의 "⚔️ 대항전" 진입점 — 본문 영역에 대항전(js/mobile_match.js)을 그림
    openMatch: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileMatch) await Boako.Util.loadScript('/js/mobile_match.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileMatch.render(area);
    },

    // 🌟 [15단계: 신규] 더보기 시트의 "🎯 리그 콘텐츠" 진입점 — 본문 영역에 리그 콘텐츠(js/mobile_league.js)를 그림
    openLeague: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileLeague) await Boako.Util.loadScript('/js/mobile_league.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileLeague.render(area);
    },

    // 🌟 [버그수정] 더보기 시트의 "📋 전적기록" 항목이 onclick 자체가 빠져있어 눌러도 아무 반응이
    // 없던 문제 — 본문 영역에 전적기록(js/mobile_archive.js)을 그리는 진입점을 추가해서 연결.
    openArchive: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileArchive) await Boako.Util.loadScript('/js/mobile_archive.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileArchive.render(area);
    },

    // ========== 아바타 드로어 / 더보기 시트 열고 닫기 ==========
    openDrawer: () => {
        document.getElementById('mobile-drawer').style.transform = 'translateX(0)';
        Boako.MobileShell._showDim();
    },
    openSheet: () => {
        document.getElementById('mobile-sheet').style.transform = 'translateY(0)';
        Boako.MobileShell._showDim();
    },
    // 🌟 [신규] 하단 탭바 "더보기" 전용 — 다른 화면(예: mobile_team.js 시즌 선택)이 같은 시트 껍데기를
    // 빌려 쓴 뒤 남겨둔 내용이 있을 수 있으므로, 열기 전에 항상 기본 메뉴로 다시 그림
    openMoreSheet: () => {
        Boako.MobileShell.renderSheet();
        Boako.MobileShell.openSheet();
    },
    // 🌟 [신규] 화면별 포팅 단계에서 시트 컴포넌트를 재사용하기 위한 범용 열기 함수
    // (예: mobile_team.js의 시즌 선택 목록). 별도 UI를 새로 안 만들고 이 시트 껍데기를 빌려 씀.
    openCustomSheet: (html) => {
        const wrap = document.getElementById('mobile-sheet-content');
        if (wrap) wrap.innerHTML = html;
        Boako.MobileShell.openSheet();
    },
    closeAll: () => {
        document.getElementById('mobile-drawer').style.transform = 'translateX(100%)';
        document.getElementById('mobile-sheet').style.transform = 'translateY(100%)';
        const dim = document.getElementById('mobile-dim');
        dim.style.opacity = '0';
        dim.style.pointerEvents = 'none';
    },
    _showDim: () => {
        const dim = document.getElementById('mobile-dim');
        dim.style.opacity = '1';
        dim.style.pointerEvents = 'auto';
    },

    // ========== 아바타 드로어 내용 (PC 로그인 박스와 동일한 데이터, 마크업만 새로 그림) ==========
    renderDrawer: async () => {
        const wrap = document.getElementById('mobile-drawer-content');
        if (!wrap) return;
        const user = Boako.state.user;

        if (!user) {
            wrap.innerHTML = `
                <button onclick="Boako.Auth.login()" style="width:100%; background:#fee500; color:#181600; font-weight:900; font-size:14px; padding:12px; border-radius:10px;">🟡 카카오 로그인</button>
                <a href="/__view/desktop" style="display:block; text-align:center; margin-top:10px; font-size:12px; font-weight:700; color:#94a3b8;">🖥️ PC 버전으로 보기</a>
            `;
            return;
        }

        // 🌟 [1단계] PC renderWidget()과 동일한 조회 로직(프로필/커스텀 아바타/안읽은 쪽지 개수)을
        // 그대로 재사용 — 단, 화면 마크업은 여기서 모바일 전용으로 새로 그림.
        let customAvatarUrl = null;
        let unreadCount = 0;
        try {
            const { data: profileRow } = await Boako.db.from('profiles').select('custom_avatar_url').eq('id', user.id).single();
            customAvatarUrl = profileRow?.custom_avatar_url || null;

            const res = await Boako.db.from('messages')
                .select('message_id', { count: 'exact', head: true })
                .eq('receiver_id', user.id)
                .eq('is_read', false);
            unreadCount = res.count || 0;
        } catch (e) {
            console.error('모바일 드로어 데이터 조회 실패:', e);
        }

        const kakaoAvatarUrl = user.user_metadata?.avatar_url?.replace('http://', 'https://') || null;
        const displayAvatarUrl = customAvatarUrl || kakaoAvatarUrl;

        // 상단바의 알림 점(unread 뱃지)도 같이 갱신
        const dot = document.getElementById('mobile-avatar-dot');
        if (dot) dot.classList.toggle('hidden', unreadCount === 0);

        // 🌟 [버그수정] 상단바 아바타가 항상 👤 이모지 고정이었던 문제 — 드로어 계산과 같은
        // displayAvatarUrl로 상단바 이미지도 동시에 갱신 (두 군데 로직이 따로 놀지 않도록 한 곳에서 처리)
        const topbarImg = document.getElementById('mobile-avatar-img');
        const topbarEmoji = document.getElementById('mobile-avatar-emoji');
        if (displayAvatarUrl) {
            if (topbarImg) { topbarImg.src = displayAvatarUrl; topbarImg.classList.remove('hidden'); }
            if (topbarEmoji) topbarEmoji.classList.add('hidden');
        } else {
            if (topbarImg) topbarImg.classList.add('hidden');
            if (topbarEmoji) topbarEmoji.classList.remove('hidden');
        }

        // 🌟 [신규] PC renderWidget()의 팀 소속 배지와 동일 — Boako.state.team은 이제
        // init()/onAuthStateChange에서 부른 Team.syncStatus()가 채워둠
        const teamBadgeHtml = Boako.state.team?.info
            ? `<div style="display:inline-flex; align-items:center; gap:5px; margin-top:6px; padding:4px 10px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; font-size:11px; font-weight:900; color:#1e40af;">
                   <img src="${Boako.Util.cdn(Boako.state.team.info.logo_url || '')}" style="width:14px; height:14px; border-radius:50%; object-fit:cover; border:1px solid #93c5fd;">
                   ${Boako.Util.escapeHtml(Boako.state.team.info.team_name)} 멤버
               </div>`
            : `<div style="margin-top:6px; padding:4px 8px; background:#f1f5f9; border-radius:6px; font-size:11px; font-weight:700; color:#64748b;">🛡️ 아카이브 멤버</div>`;

        wrap.innerHTML = `
            <div style="display:flex; flex-direction:column; align-items:center; gap:8px; padding-bottom:16px; border-bottom:1px solid #e2e8f0; margin-bottom:14px;">
                <div style="width:56px; height:56px; border-radius:50%; background:#e2e8f0; overflow:hidden; display:flex; align-items:center; justify-content:center; font-size:26px;">
                    ${displayAvatarUrl ? `<img src="${Boako.Util.safeAttrUrl(displayAvatarUrl)}" style="width:100%; height:100%; object-fit:cover;">` : '👤'}
                </div>
                <span style="font-size:14px; font-weight:900;">${Boako.Util.escapeHtml(user.nickname || '사용자')}</span>
                ${teamBadgeHtml}
            </div>
            <div style="display:flex; flex-direction:column; gap:2px;">
                <div onclick="Boako.MobileShell.openMessenger()" style="display:flex; align-items:center; justify-content:space-between; padding:11px 4px; cursor:pointer;">
                    <span style="font-size:13px; font-weight:700;">📬 쪽지</span>
                    ${unreadCount > 0 ? `<span style="font-size:12px; color:#ef4444; font-weight:900;">${unreadCount}</span>` : ''}
                </div>
                <div onclick="Boako.MobileShell.openTeamHub('chat')" style="padding:11px 4px; font-size:13px; font-weight:700; cursor:pointer;">💬 팀챗</div>
                <div onclick="Boako.MobileShell.openPowerAnalysis()" style="padding:11px 4px; font-size:13px; font-weight:700; cursor:pointer;">🔬 전력분석실</div>
                <div onclick="Boako.MobileShell.openInventory()" style="padding:11px 4px; font-size:13px; font-weight:700; cursor:pointer;">🎒 인벤토리</div>
                <div onclick="Boako.Auth.copyReferralLink && Boako.Auth.copyReferralLink()" style="padding:11px 4px; font-size:13px; font-weight:700; color:#92400e;">🎁 내 초대 링크 복사</div>
            </div>
            <div style="margin-top:16px; padding-top:12px; border-top:1px solid #e2e8f0;">
                <div onclick="Boako.Auth.logout && Boako.Auth.logout()" style="padding:11px 4px; font-size:13px; font-weight:700; color:#94a3b8;">로그아웃</div>
                <a href="/__view/desktop" style="display:block; text-align:center; padding:11px 4px; font-size:12px; font-weight:700; color:#94a3b8; text-decoration:none;">🖥️ PC 버전으로 보기</a>
            </div>
        `;
    },

    // ========== 더보기 시트 내용 ==========
    // 🌟 [수정] PC 상단 메뉴바(index.html #boako-main-nav-bar)의 나머지 항목을 라벨/순서 그대로 반영.
    // (하단 탭바에 이미 있는 소식지/토너먼트/랭킹만 제외) — 임의로 이름 짓지 않고 PC와 완전히 통일.
    // 관리자 전용(검수센터)/팀장 전용(기록 인증) 메뉴는 권한 체크 로직을 아직 안 붙여서 우선 제외.
    // 🌟 [신규] 같이 하자/게시판 항목에 PC와 동일한 배지 숫자(moreBadgeCounts)를 같이 표시.
    renderSheet: () => {
        const wrap = document.getElementById('mobile-sheet-content');
        if (!wrap) return;
        const c = Boako.MobileShell.moreBadgeCounts;
        const badge = (n) => n > 0 ? `<span style="background:#ef4444; color:#fff; font-size:11px; font-weight:900; min-width:18px; height:18px; border-radius:999px; display:inline-flex; align-items:center; justify-content:center; padding:0 5px;">${n}</span>` : '';
        wrap.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:2px;">
                <div onclick="Boako.MobileShell.openRival()" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">⚡ 라이벌 매치</div>
                <div onclick="Boako.MobileShell.openMatch()" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">⚔️ 대항전${Boako.LeagueNudge?.pill(Boako.LeagueNudge.matchState()) || ''}</div>
                <div onclick="Boako.MobileShell.openLeague()" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">🎯 리그 콘텐츠${Boako.LeagueNudge?.pill(Boako.LeagueNudge.leagueBadge()) || ''}</div>
                <div onclick="Boako.MobileShell.openArchive()" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">📋 전적기록</div>
                <div onclick="Boako.MobileShell.openTogether()" style="display:flex; align-items:center; justify-content:space-between; padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">
                    <span>🤝 같이 하자</span>${badge(c.together)}
                </div>
                <div onclick="Boako.MobileShell.openTeamHub('info')" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">🛡️ ${Boako.state.team ? '팀 관리' : '팀 창단'}</div>
                <div onclick="Boako.MobileShell.openTeamList()" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">👥 팀 목록</div>
                <!-- 🌟 [버그수정] window.open()으로 새 창을 열려고 했는데 모바일 웹뷰에서 팝업이
                     막혀서 안 열리던 문제 — BGA 링크(requireBgaNickname)처럼 실제 <a> 태그로 교체 -->
                <a href="https://cafe.naver.com/boardgamearena" target="_blank" rel="noopener" style="display:block; padding:12px 4px; font-size:14px; font-weight:700; color:inherit; text-decoration:none;">☕ 카페</a>
                <div onclick="Boako.MobileShell.openBoard()" style="display:flex; align-items:center; justify-content:space-between; padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">
                    <span>📝 게시판</span>${badge(c.boardRequest)}
                </div>
                <div onclick="Boako.MobileShell.openShop()" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">🛒 포인트 샵</div>
                <div onclick="Boako.MobileShell.openSchedule()" style="padding:12px 4px; font-size:14px; font-weight:700; cursor:pointer;">📅 일정표</div>
                <!-- 🌟 [신규] 사용법 영상 다시 보기 — 영상 안내에서 "나중에"를 눌러도 여기서 언제든 찾을 수 있게 맨 아래에 둠.
                     모바일 웹뷰에서 window.open이 막히는 경우가 있어 실제 <a> 태그 사용 -->
                <a href="${Boako.Auth.usageVideoUrl}" target="_blank" rel="noopener" style="display:block; padding:12px 4px; font-size:14px; font-weight:700; color:inherit; text-decoration:none;">📺 사용법 영상</a>
                <div style="display:flex; gap:12px; padding:12px 4px; font-size:12px;">
                    <a href="/terms.html" target="_blank" rel="noopener" style="color:#94a3b8;">이용약관</a>
                    <a href="/privacy.html" target="_blank" rel="noopener" style="color:#94a3b8; font-weight:700;">개인정보처리방침</a>
                </div>
            </div>
        `;
    },

    // 🌟 [신규] 더보기 시트의 "🛒 포인트 샵" 진입점 — 본문 영역에 포인트 샵(js/mobile_shop.js)을 그림
    openShop: async () => {
        Boako.MobileShell.closeAll();
        if (!Boako.MobileShop) await Boako.Util.loadScript('/js/mobile_shop.js');
        const area = document.getElementById('mobile-content-area');
        if (area) await Boako.MobileShop.render(area);
    },

    // ========== 🌟 [신규] "더보기" 안에 숨은 항목의 알림 집계 (더보기 버튼 자체에 점 찍기) ==========
    // PC auth.js의 checkTogetherBadge/checkBoardRequestBadge와 완전히 동일한 조회 로직 재사용,
    // 마크업(개별 시트 행 배지 + 더보기 버튼 점)만 모바일 전용으로 새로 그림.
    // 🌟 팀챗 안읽음은 PC에서도 realtime 세션 중 증가하는 방식(DB로 단순 COUNT 불가)이라
    // 아직 여기 집계에 안 넣음 — 팀챗 화면을 모바일로 포팅할 때 실시간 구독과 함께 추가 예정.
    moreBadgeCounts: { together: 0, boardRequest: 0 },

    refreshMoreBadge: async () => {
        try {
            const { count } = await Boako.db.from('together_posts')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'RECRUITING')
                .gt('scheduled_date', new Date().toISOString());
            Boako.MobileShell.moreBadgeCounts.together = count || 0;
        } catch (e) { console.error('같이하자 배지 조회 실패:', e); }

        try {
            // 🌟 [버그수정] 관리자 공지(is_notice=true)가 "요청" 카테고리에 등록돼있으면 댓글이
            // 안 달리는 게 당연한데도 "미답변 요청"으로 잘못 집계되던 문제 — PC auth.js와 동일하게 제외.
            const { data: posts } = await Boako.db.from('board_posts')
                .select('id').eq('category', '요청').eq('is_deleted', false).eq('is_draft', false).eq('is_notice', false);
            const postIds = (posts || []).map(p => p.id);
            let unanswered = 0;
            if (postIds.length > 0) {
                const { data: comments } = await Boako.db.from('board_comments')
                    .select('post_id').eq('is_deleted', false).in('post_id', postIds);
                const answeredIds = new Set((comments || []).map(c => c.post_id));
                unanswered = postIds.filter(id => !answeredIds.has(id)).length;
            }
            Boako.MobileShell.moreBadgeCounts.boardRequest = unanswered;
        } catch (e) { console.error('게시판 요청 배지 조회 실패:', e); }

        Boako.MobileShell.updateMoreDot();
    },

    updateMoreDot: () => {
        const c = Boako.MobileShell.moreBadgeCounts;
        // 대항전·리그 콘텐츠에 지금 할 일이 있을 때도 더보기 버튼에 점을 찍음
        const leagueTodo = [Boako.LeagueNudge?.matchState(), Boako.LeagueNudge?.leagueBadge()].some(b => b && b.tone === 'hot');
        const dot = document.getElementById('mobile-more-dot');
        if (dot) dot.classList.toggle('hidden', c.together + c.boardRequest === 0 && !leagueTodo);
    },

    // 🌟 [리팩토링] 더보기 배지 채널도 위 _rtGroup(모바일 전용 리더 선출)에 통합 —
    // 로그인 여부와 무관하게 항상 필요하므로 startMessengerRealtime과 별개로 호출되지만,
    // 같은 그룹을 재사용해서(_ensureRtGroup이 이미 있으면 그대로 씀) 소켓을 추가로 늘리지 않음.
    subscribeMoreBadge: () => {
        Boako.MobileShell._ensureRtGroup();
    }
};

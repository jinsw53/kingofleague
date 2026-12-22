/**
 * [UTIL] 공통 유틸리티 (토스트, 프리뷰 + 동적 파일 배달원 + 자동 스크롤)
 * 🌟 sfx.diceRoll: 오늘의 주사위 연출(던지기→포물선→착지→굴러가며 통통 튐(점점 감소)→정지, 총 3초)과
 *    정확히 타이밍을 맞춘 합성 효과음. showDiceRollOverlay의 keyframe 퍼센트/시간을 바꾸면 여기 숫자도 같이 바꿔야 함.
 *    최종 정지(3.0초) 타이밍에는 buy.mp3(실제 음원)를 추가로 재생해서 "보상 획득" 느낌을 강조함.
 * 🌟 [이전] 오늘의 주사위(showDiceRollOverlay/dismissDiceOverlay/tryRollDailyDice)를 board.js에서 이곳으로 이전.
 *    모든 페이지에서 항상 로드되는 파일이라, 게시글 작성뿐 아니라 라이벌전/토너먼트/같이하자 등
 *    "팀 리그 외" 활동 어디서든 하루 1회 무료 주사위를 발동시킬 수 있게 하기 위함 (결제 없는 순수 보상 연출).
 * 🌟 getTitleSponsor / applyTitleSponsorPrefix: 팀 리그 타이틀 스폰서(네이밍권) 공용 조회+표시 함수.
 *    랭킹/대항전/리그콘텐츠/전적기록 4개 배너가 전부 이 함수만 공유해서 사용 (단순 알약 모양 배지, 원래 디자인으로 복원).
 * 🌟 getTitleSponsorForSeason / setTitleSponsorBadge: 전적기록(archive.js) 시즌 드롭다운 전용.
 *    시즌 번호를 직접 받아서 그 시즌의 스폰서만 조회하고, 기존 배지를 지운 뒤 다시 그려서
 *    시즌을 바꿀 때마다 배지가 즉시 갱신되도록 함.
 * 🌟 [신규] getTitleSponsor/getTitleSponsorForSeason이 이제 문자열 대신 {name, url} 객체를 반환함.
 *    url은 관리자가 검수센터에서 승인한 경우에만 채워짐 — 미승인이면 null이라 배지가 그냥 텍스트로만 보임
 *    (이상한 사이트로 바로 연결되는 걸 막기 위한 안전장치). 호출부(league.js/ranking.js/match.js)도 함께 수정됨.
 * 🌟 sfx.achievementUnlock: 업적 달성 풀스크린 오버레이(achievements.js) 전용 — 저음 임팩트 + 옥타브로
 *    두껍게 겹친 상승 아르페지오 + C-E-G 3화음을 길게 서스테인시켜 웅장하게 들리도록 설계.
 * 🌟 [신규] sfx 자동재생 잠금 대응: 페이지 진입 직후(첫 클릭 전) 자동으로 뜨는 알림(업적 등)은
 *    브라우저가 AudioContext를 잠가둬서 무음일 수 있음 — 재생 직후에도 여전히 suspended면 큐에 담아뒀다가
 *    사용자가 화면 어디든 처음 클릭/터치/키입력하는 순간 자동으로 재생되도록 모든 sfx 함수를 래핑함.
 * 🌟 [신규] navigateToLink의 RIVAL_MATCH 케이스 — 라이벌 매치 소식 클릭 시 화면만 열던 것에서
 *    "응원하기"(승자 예측 투표) 탭으로 바로 진입하도록 수정.
 * 🌟 [신규] navigateToLink에 BOARD_CATEGORY 케이스 추가 — ④번 활성화 시나리오(크롬 확장의
 *    "확장 사용 어려움" 오버레이)에서 요청 게시판으로 바로 이동시키는 용도. linkId = 카테고리명.
 * 🌟 [신규] navigateToLink에 ARCHIVE 케이스 추가 — 5연속 전적 기록("수배전단") 소식 클릭 시
 *    전적기록실(archive)로 이동. 특정 유저로 필터링하는 기능은 아직 없어 일단 전체 화면만 염.
 * 🌟 [신규] navigateToLink에 TERRITORY_MAP 케이스 추가 — 매일 자동 생성되는 "어제의 영향력 지도"
 *    소식지 카드 클릭 시 전적기록실을 열고 "히스토리" 탭으로 바로 전환 (RIVAL_MATCH가 "응원하기" 탭으로
 *    바로 들어가는 것과 동일한 패턴).
 * 🌟 [신규] shareToKakao — 카카오톡 공유(피드 템플릿) 공용 함수. 같이하자/토너먼트/팀 모집 카드에서
 *    공통으로 재사용. index.html/mobile/index.html에서 Kakao JS SDK 로드+init 완료를 전제로 함.
 */
Boako.Util = {
    // ⏱️ [리얼타임 부하 완화] 같은 key 로 연달아 오는 실시간 이벤트를 모아서 한 번만 처리(+접속자 동시 재조회 분산용 랜덤 지연)
    _debTimers: {},
    debounce: (key, fn, ms) => {
        clearTimeout(Boako.Util._debTimers[key]);
        Boako.Util._debTimers[key] = setTimeout(fn, (ms || 1200) + Math.random() * 1500);
    },
    // 🛡️ [보안] 사용자 입력(채팅/닉네임/글 내용 등)을 innerHTML 에 넣기 전에 반드시 통과시키는 이스케이프
    escapeHtml: (str) => String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
    // 🛡️ [보안] DB에 저장된 리치 HTML(공지 본문 등)을 화면에 넣기 전에 통과시키는 정화 함수.
    // 게시판 상세의 Boako.Board.sanitizeContent 와 같은 기준(script/style/object/embed/link/meta/base/form/svg/math 제거,
    // 유튜브(youtube-nocookie) 외 iframe 제거, on* 속성·javascript:/vbscript: 링크·data: URL(이미지 제외) 제거).
    // board.js 는 필요할 때만 로드돼서, 항상 로드되는 util.js 에 공용으로 둔다.
    sanitizeHtml: (html) => {
        const tpl = document.createElement('template');   // template 으로 파싱하면 <img onerror> 가 정화 전에 실행되지 않음
        tpl.innerHTML = String(html ?? '');
        const div = tpl.content;
        div.querySelectorAll('script, style, object, embed, link, meta, base, form, svg, math').forEach(el => el.remove());
        div.querySelectorAll('iframe').forEach(el => {
            const src = el.getAttribute('src') || '';
            if (!/^https:\/\/www\.youtube-nocookie\.com\/embed\//.test(src)) el.remove();
            else el.removeAttribute('srcdoc');
        });
        div.querySelectorAll('*').forEach(el => {
            [...el.attributes].forEach(attr => {
                const name = attr.name.toLowerCase();
                const value = attr.value.toLowerCase().replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
                if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction' ||
                    /^(javascript|vbscript):/.test(value) ||
                    (/^data:/.test(value) && !(name === 'src' && /^data:image\/(png|jpe?g|gif|webp);/.test(value)))) {
                    el.removeAttribute(attr.name);
                }
            });
        });
        const out = document.createElement('div');
        out.appendChild(div);
        return out.innerHTML;
    },
    // 🛡️ [보안] onclick="fn('...')" 처럼 HTML 속성 안의 JS 문자열 리터럴에 값을 넣을 때 사용
    // 이미 escapeHtml 된 문자열 안의 BGA 주소(https://boardgamearena.com/...)만 새 창 링크로 변환 (다른 도메인은 그대로 글자)
    linkifyBga: (escapedHtml, style = 'text-decoration:underline; font-weight:800; word-break:break-all;') =>
        String(escapedHtml ?? '').replace(/https:\/\/boardgamearena\.com\/[A-Za-z0-9_\-.\/?=%#]*/g,
            (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="${style}">${u}</a>`),

    escapeJsAttr: (str) => String(str ?? '').replace(/[\\'"<>&\n\r`$]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')),
    // 💬 1. 알림창 띄우기 (기존 코드 그대로)
    // 쪽지 도착음. 탭을 여러 개(PC·모바일 화면 포함) 열어둬도 쪽지 하나에 한 탭만 울린다.
    // 소리를 낼 수 있는 탭이 먼저 잠금을 잡고, 아직 한 번도 안 눌린 탭은 잠시 양보했다가 아무도 안 울렸을 때만 맡는다.
    messageChime: async (messageId) => {
        if (!window.sfx || !window.sfx.message) return;
        if (!navigator.locks) { window.sfx.message(); return; }
        if (!window.sfx.ready()) await new Promise(r => setTimeout(r, 700));
        navigator.locks.request(`boako-message-chime-${messageId}`, { ifAvailable: true }, (lock) => {
            if (!lock) return;
            window.sfx.message();
            return new Promise(r => setTimeout(r, 5000));
        });
    },

    toast: (msg) => {
        const t = document.getElementById('boako-toast');
        if(!t) return;
        // 🌟 [모션] 이미 떠 있는 상태에서 다시 호출되면 타이머를 새로 잡고(먼저 걸린 타이머가 새 메시지를
        //    일찍 닫아버리던 문제 방지) 살짝 튀어 "갱신됐다"는 걸 알려준다.
        const wasShown = t.classList.contains('show');
        t.innerText = msg; t.classList.add('show');
        if (wasShown) { t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); }
        clearTimeout(Boako.Util._toastTimer);
        Boako.Util._toastTimer = setTimeout(() => t.classList.remove('show', 'bump'), 3000);
        // 🌟 [모션] "…입력해 주세요/확인해 주세요" 류 경고면, 지금 포커스된 입력창을 흔들어 어디가 문제인지 알려준다.
        const a = document.activeElement;
        if (window.Boako.Motion && a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && /입력|선택|확인해|필요/.test(String(msg))) {
            Boako.Motion.shake(a);
        }
    },

    // 🌟 [신규] 카카오톡 공유 — 피드 템플릿(이미지+제목/본문+버튼 1개)으로 공유 시트 오픈
    // opts: { title, description, imageUrl, view, postId }
    //  - view: main.js가 읽는 딥링크용 화면 이름 (예: 'together')
    //  - postId: 있으면 링크에 &post=ID 추가 (특정 글로 자동 스크롤+하이라이트)
    // 🌟 [수정] 버튼을 "보러가기"/"친구 초대" 2개로 나눴던 걸 1개로 통합.
    // 어차피 fn_apply_referral()이 referred_by가 이미 있으면 아무것도 안 하는 1회성 RPC라
    // 로그인된 유저 본인이나 이미 추천인이 있는 사람이 눌러도 안전 — 버튼을 굳이 나눌 이유가 없었음.
    shareToKakao: (opts) => {
        if (!window.Kakao || !Kakao.isInitialized()) {
            Boako.Util.toast('카카오톡 공유를 불러오지 못했어요. 잠시 후 다시 시도해주세요.');
            return;
        }
        const base = `${window.location.origin}${window.location.pathname}`;
        const deepLink = `${base}?view=${opts.view}${opts.postId ? `&post=${encodeURIComponent(opts.postId)}` : ''}`;
        const link = Boako.state.user
            ? `${deepLink}&ref=${Boako.state.user.id}`
            : deepLink;

        Kakao.Share.sendDefault({
            objectType: 'feed',
            content: {
                title: opts.title,
                description: opts.description,
                imageUrl: Boako.Util.cdn(opts.imageUrl) || 'https://cdn.boakoarchive.co.kr/storage/v1/object/public/teams/etc/challenge%20(1).png',
                link: { webUrl: link, mobileWebUrl: link }
            },
            buttons: [
                { title: opts.buttonTitle || '보러가기', link: { webUrl: link, mobileWebUrl: link } }
            ]
        });
    },

    // 🖼️ 2. 이미지 미리보기 (기존 코드 그대로)
    handleImgPreview: (input) => {
        const file = input.files[0];
        const preview = document.getElementById('preview-container');
        const placeholder = document.getElementById('upload-placeholder');
        const img = document.getElementById('logo-preview-img');
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => { 
                img.src = e.target.result; 
                preview.style.display = 'flex'; 
                placeholder.style.display = 'none'; 
            }
            reader.readAsDataURL(file);
        }
    },

    // ❌ 3. 이미지 미리보기 삭제 (기존 코드 그대로)
    removeImgPreview: (e) => {
        e.stopPropagation();
        document.getElementById('team_logo').value = "";
        document.getElementById('preview-container').style.display = 'none';
        document.getElementById('upload-placeholder').style.display = 'block';
    },

    // 🚚 4. [신규 추가] 인덱스 다이어트용 동적 파일 배달원 엔진!
    // 호출되면 서버에서 해당 주소의 JS 파일을 실시간으로 수송해 옵니다.
    loadScript: function(src) {
        return new Promise((resolve, reject) => {
            // 이미 로드된 스크립트가 있다면 중복 로드 방지
            if (document.querySelector(`script[src="${src}"]`)) {
                return resolve();
            }
            const script = document.createElement('script');
            script.src = src;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error(`파일 배달 실패: ${src}`));
            document.body.appendChild(script);
        });
    }, // <-- 🌟 쉼표(,) 추가됨

    // 🎯 5. [신규 추가] 메뉴바 자동 스크롤 엔진!
    // 인벤토리/팀쳇 클릭 시 해당 메뉴가 화면 중앙으로 스르륵 따라오게 만듭니다.
    scrollToMenu: (menuId) => {
        const targetBtn = document.getElementById(menuId);
        if (targetBtn) {
            targetBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
    },

    // 🌟 [신규] 이미지 URL을 클라우드플레어 CDN 주소로 바꿔치는 함수
    // 저장은 원본 슈파베이스 주소 그대로 두고, 화면에 그릴 때만 여기를 거쳐서 캐싱 혜택을 받음
    // 🔒 [보안] URL을 HTML 속성/CSS url()/JS 문자열 어디에 넣어도 안 깨지도록 따옴표·공백·꺾쇠·역슬래시를 %XX로 바꿈
    _neutralizeUrl: (u) => String(u).replace(/[\s"'<>`\\]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')),
    // 🔒 [보안] <img src> / url() 용 — javascript:/vbscript:/data:(이미지 제외) 차단 + 속성 탈출 문자 무력화
    safeAttrUrl: (u) => {
        if (!u || typeof u !== 'string') return '';
        if (/^\s*(javascript:|vbscript:|data:(?!image\/(png|jpe?g|gif|webp)[;,]))/i.test(u)) return '';
        return Boako.Util._neutralizeUrl(u.trim());
    },
    // 🔒 [보안] 링크(href)/새 창 열기용 — http(s)만 허용. 아니면 빈 문자열
    safeUrl: (u) => {
        if (!u || typeof u !== 'string') return '';
        const t = u.trim();
        if (!/^https?:\/\//i.test(t)) return '';
        return Boako.Util._neutralizeUrl(t);
    },
    // href="..." 안에 바로 넣는 용도 (유효하지 않으면 '#')
    safeHref: (u) => Boako.Util.escapeHtml(Boako.Util.safeUrl(u) || '#'),
    // onclick="Boako.Util.openExternal('${Boako.Util.escapeJsAttr(url)}')" 형태로 사용
    openExternal: (u) => {
        const s = Boako.Util.safeUrl(u);
        if (s) window.open(s, '_blank', 'noopener,noreferrer');
    },
    cdn: (url) => {
        if (!url || typeof url !== 'string') return url;
        const rewritten = url
            .replace(/^http:\/\//i, 'https://')
            .replace('qrredwrxdnvqwdxzanba.supabase.co', 'cdn.boakoarchive.co.kr');
        return Boako.Util.safeAttrUrl(rewritten);
    },

    // 🌟 [신규] 헤더 통합 검색바 실행 — 입력값을 읽어서 검색 결과 페이지로 이동
    executeSearch: () => {
        const inputEl = document.getElementById('main-search');
        if (!inputEl) return;
        const query = inputEl.value.trim();
        if (!query) {
            Boako.Util.toast('검색어를 입력해주세요!');
            return;
        }
        Boako.View.render('search', query);
    },

    // 🌟 [신규] 실시간 이슈/소식지/전광판/검색결과 공통 이동 라우터
    // link_type + link_id만 주면 알맞은 화면으로 이동시켜줌
    navigateToLink: async (linkType, linkId) => {
        try {
            switch (linkType) {
                case 'BOARD_POST':
                    await Boako.View.render('board');
                    setTimeout(() => {
                        if (Boako.Board && typeof Boako.Board.openDetail === 'function') {
                            Boako.Board.openDetail(Number(linkId));
                        }
                    }, 150);
                    break;
                // 🌟 [신규] ④번 활성화 시나리오(확장 사용 어려움) — 크롬 확장 오버레이에서 "요청 게시판"으로
                // 바로 이동시킬 때 사용. linkId = 카테고리명(예: '요청').
                case 'BOARD_CATEGORY':
                    await Boako.View.render('board');
                    setTimeout(() => {
                        if (Boako.Board && typeof Boako.Board.switchCategory === 'function') {
                            Boako.Board.switchCategory(linkId);
                        }
                    }, 150);
                    break;
                case 'TOURNAMENT':
                    await Boako.View.render('tournament');
                    break;
                case 'TOGETHER_POST':
                    await Boako.View.render('together');
                    break;
                case 'RIVAL_MATCH':
                    // 🌟 [수정] 라이벌 매치 화면만 열던 것 → "응원하기"(투표) 탭으로 바로 진입하도록 변경
                    await Boako.View.render('rival');
                    setTimeout(() => {
                        if (Boako.Rival && typeof Boako.Rival.switchTab === 'function') {
                            Boako.Rival.switchTab('cheer');
                        }
                    }, 150);
                    break;
                case 'TEAM':
                    await Boako.View.render('team_list');
                    break;
                case 'SEASON_RANKING':
                    await Boako.View.render('ranking');
                    break;
                case 'CHALLENGE':
                case 'GRANDPRIX':
                    await Boako.View.render('league');
                    break;
                case 'GAME':
                    // 🌟 [수정] 검색결과의 '게임' 항목 클릭 시 리그 콘텐츠가 아니라
                    // 그 게임의 공략 게시판으로 바로 진입 (linkId = 게임명 문자열)
                    await Boako.View.render('board');
                    setTimeout(() => {
                        if (Boako.Board && typeof Boako.Board.openGuideForGame === 'function') {
                            Boako.Board.openGuideForGame(linkId);
                        }
                    }, 150);
                    break;
                case 'USER':
                    // 🌟 [신규] 검색결과의 '유저' 항목 클릭 시 팀 목록에서 소속 팀을 찾아보도록 안내
                    await Boako.View.render('team_list');
                    break;
                // 🌟 [신규] 5연속 전적 기록("수배전단") 소식 클릭 시 전적기록실로 이동
                case 'ARCHIVE':
                    await Boako.View.render('records');
                    break;
                // 🌟 [신규] 매일 자동 생성되는 "어제의 영향력 지도" 소식지 클릭 시
                // 전적기록실을 열고 "히스토리" 탭으로 바로 전환
                case 'TERRITORY_MAP':
                    await Boako.View.render('records');
                    setTimeout(() => {
                        if (Boako.Archive && typeof Boako.Archive.switchTab === 'function') {
                            Boako.Archive.switchTab('territory_map');
                        }
                    }, 150);
                    break;
                default:
                    console.warn('알 수 없는 link_type:', linkType);
            }
        } catch (err) {
            console.error('링크 이동 실패:', err);
        }
    },

    // 🎨 6. [신규] 네이티브 <select> 대체용 공용 커스텀 드롭다운
    //    options: [{ value, label }], onSelectFn: 문자열로 된 전역 함수 경로 (예: 'Boako.Match.Chat.changeFixedTime')
    renderCSelect: (id, options, selectedValue, buttonClass, onSelectFn) => {
        const selectedOpt = options.find(o => String(o.value) === String(selectedValue)) || options[0] || { label: '' };
        const itemsHtml = options.map(o => `
            <div onclick="Boako.Util.selectCSelect('${id}', '${Boako.Util.escapeJsAttr(String(o.value))}', '${Boako.Util.escapeJsAttr(String(o.label))}', '${onSelectFn}')"
                 class="px-3 py-2 text-xs font-bold cursor-pointer hover:bg-indigo-50 transition-colors ${String(o.value) === String(selectedValue) ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700'}">
                ${o.label}
            </div>
        `).join('');

        return `
            <div class="relative" id="cselect-${id}">
                <button type="button" onclick="event.stopPropagation(); Boako.Util.toggleCSelect('${id}')" class="${buttonClass} flex justify-between items-center gap-2">
                    <span id="cselect-${id}-label">${selectedOpt.label}</span>
                    <svg class="w-3 h-3 shrink-0 opacity-60" fill="currentColor" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"></path></svg>
                </button>
                <div id="cselect-${id}-menu" class="hidden absolute z-50 mt-1 w-full max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg custom-scrollbar">
                    ${itemsHtml}
                </div>
            </div>
        `;
    },

    toggleCSelect: (id) => {
        // 다른 곳에 열려있는 드롭다운은 전부 닫고 이것만 토글
        document.querySelectorAll('[id^="cselect-"][id$="-menu"]').forEach(el => {
            if (el.id !== `cselect-${id}-menu`) el.classList.add('hidden');
        });
        document.getElementById(`cselect-${id}-menu`)?.classList.toggle('hidden');
    },

    selectCSelect: (id, value, label, onSelectFn) => {
        const labelEl = document.getElementById(`cselect-${id}-label`);
        if (labelEl) labelEl.innerText = label;
        document.getElementById(`cselect-${id}-menu`)?.classList.add('hidden');

        if (onSelectFn) {
            const fn = onSelectFn.split('.').reduce((o, k) => (o ? o[k] : undefined), window);
            if (typeof fn === 'function') fn(value);
        }
    },

    // ========== 🌟 [이전됨: board.js → util.js] 오늘의 주사위 (하루 1회 무료 보상 연출) ==========
    // 옆에서 툭 던져짐(포물선) → 착지 → 데구르르 굴러가며 통통 튐(점점 잦아듦) → 정지 (dice: 1~6). 총 3초.
    // 굴러가는 동안 눈이 실제로 랜덤하게 계속 바뀌다가 착지 직전(2.85초)에 진짜 결과값으로 고정됨.
    // 자동으로 안 사라지고 클릭해야 닫힘. 결제 없는 순수 활동 보상이라 게시글/라이벌전/토너먼트/같이하자 등
    // "팀 리그 외" 활동 어디서든 호출 가능 (fn_roll_daily_dice가 유저+날짜 기준으로 하루 1회만 보장).
    showDiceRollOverlay: (dice) => {
        if (document.getElementById('board-dice-overlay')) return;

        if (!document.getElementById('board-dice-style')) {
            const style = document.createElement('style');
            style.id = 'board-dice-style';
            style.innerHTML = `
                @keyframes board-dice-roll-in {
                    0%   { transform: translateX(-160vw) translateY(-40px) rotate(0deg) scale(0.85); opacity: 0; }
                    6%   { opacity: 1; }
                    35%  { transform: translateX(-45vw) translateY(-160px) rotate(540deg) scale(1.05); }
                    55%  { transform: translateX(0) translateY(0) rotate(1080deg) scale(1); }
                    65%  { transform: translateX(0) translateY(-38px) rotate(1170deg); }
                    75%  { transform: translateX(0) translateY(0) rotate(1260deg); }
                    83%  { transform: translateX(0) translateY(-16px) rotate(1305deg); }
                    90%  { transform: translateX(0) translateY(0) rotate(1350deg); }
                    95%  { transform: translateX(0) translateY(-5px) rotate(1372deg); }
                    100% { transform: translateX(0) translateY(0) rotate(1440deg) scale(1); }
                }
                @keyframes board-dice-caption-in {
                    from { opacity: 0; transform: translateY(10px) scale(0.9); }
                    to   { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes board-dice-hint-in {
                    from { opacity: 0; }
                    to   { opacity: 1; }
                }
                @keyframes board-dice-fade-out {
                    from { opacity: 1; }
                    to   { opacity: 0; }
                }
                .board-dice-face { animation: board-dice-roll-in 3s linear forwards; }
                .board-dice-caption { animation: board-dice-caption-in 0.35s ease-out 2.95s both; }
                .board-dice-hint { animation: board-dice-hint-in 0.4s ease-out 3.45s both; }
                .board-dice-overlay-exit { animation: board-dice-fade-out 0.35s ease-in forwards; }
            `;
            document.head.appendChild(style);
        }

        const faces = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
        const overlay = document.createElement('div');
        overlay.id = 'board-dice-overlay';
        overlay.style.cssText = 'position:fixed; inset:0; z-index:99999; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.55); backdrop-filter:blur(2px); cursor:pointer;';
        overlay.innerHTML = `
            <div style="display:flex; flex-direction:column; align-items:center; gap:18px;">
                <div class="board-dice-face" style="font-size:130px; line-height:1; color:#fff; filter:drop-shadow(0 14px 22px rgba(0,0,0,0.4));">${faces[1 + Math.floor(Math.random() * 6)]}</div>
                <div class="board-dice-caption" style="background:#ffffff; color:#0f766e; font-weight:900; font-size:17px; padding:12px 26px; border-radius:999px; box-shadow:0 10px 24px rgba(0,0,0,0.25); text-align:center;">
                    🎉 오늘의 주사위: ${dice}눈 · <span style="color:#d97706;">+${dice}P</span> 획득!
                </div>
                <div class="board-dice-hint" style="color:rgba(255,255,255,0.75); font-size:12px; font-weight:700;">화면을 탭하면 닫혀요</div>
            </div>
        `;
        overlay.addEventListener('click', () => Boako.Util.dismissDiceOverlay());
        document.body.appendChild(overlay);

        // 🌟 구르는 동안 눈이 실제로 랜덤하게 바뀌다가(점점 느려짐), 착지 직전(2.85초)에 진짜 결과값으로 고정
        const faceEl = overlay.querySelector('.board-dice-face');
        const cycleUntilMs = 2850; // CSS 애니메이션의 마지막 잔진동(95%=2.85초) 지점과 일치
        const cycleStart = performance.now();
        (function cycleFace() {
            if (!document.body.contains(faceEl)) return; // 오버레이가 이미 닫혔으면 중단
            const elapsed = performance.now() - cycleStart;
            if (elapsed >= cycleUntilMs) {
                faceEl.textContent = faces[dice] || '🎲';
                return;
            }
            faceEl.textContent = faces[1 + Math.floor(Math.random() * 6)];
            const progress = elapsed / cycleUntilMs;
            const nextDelay = 45 + progress * 220; // 처음엔 빠르게 휙휙, 갈수록 느리게(구르는 속도가 잦아드는 것과 맞춤)
            setTimeout(cycleFace, nextDelay);
        })();
    },

    dismissDiceOverlay: () => {
        const overlay = document.getElementById('board-dice-overlay');
        if (!overlay) return;
        overlay.classList.add('board-dice-overlay-exit');
        setTimeout(() => overlay.remove(), 350);
    },

    // 활동(게시글 작성/라이벌전 제안·수락/토너먼트 개최 신청/같이하자 모집글 등) 성공 직후 호출.
    // 하루 1회만 실제로 지급되고, 그날 이미 어떤 활동으로든 굴렸으면 조용히 무시됨.
    tryRollDailyDice: async () => {
        try {
            const { data, error } = await Boako.db.rpc('fn_roll_daily_dice');
            if (error) throw error;
            if (data && data.rolled) {
                if (window.sfx && window.sfx.diceRoll) window.sfx.diceRoll();
                Boako.Util.showDiceRollOverlay(data.dice);
            }
        } catch (err) {
            console.error('주사위 굴림 처리 실패:', err);
        }
    },

    // ========== 🌟 [신규] 팀 리그 타이틀 스폰서 (네이밍권) ==========
    // 현재 진행 중이거나(없으면) 가장 가까운 다음 시즌의 title_sponsor_name(+url/승인여부)을 조회.
    // 랭킹/대항전/리그콘텐츠/전적기록 4개 배너가 전부 이 함수 하나만 공유해서 씀
    // (한 군데만 고치면 4곳 다 동시에 반영되도록, 로직을 여기 한 곳에만 둠).
    getTitleSponsor: async () => {
        try {
            const nowIso = new Date().toISOString();
            const { data } = await Boako.db.from('seasons')
                .select('season_no, title_sponsor_name, title_sponsor_url, title_sponsor_url_approved')
                .gte('end_date', nowIso)
                .order('start_date', { ascending: true })
                .limit(1)
                .maybeSingle();
            if (!data?.title_sponsor_name) return null;
            return {
                name: data.title_sponsor_name,
                url: (data.title_sponsor_url_approved && data.title_sponsor_url) ? data.title_sponsor_url : null
            };
        } catch (e) {
            console.error('타이틀 스폰서 조회 실패:', e);
            return null;
        }
    },

    // 지정한 엘리먼트(보통 배너의 <h1>)의 맨 앞에 "🏷️ OO배" 배지를 붙임. 스폰서가 없으면 아무것도 안 함.
    // 🌟 [수정] 관리자가 승인한 URL이 있을 때만 <a>로 감싸서 실제 클릭이 되게 함. 미승인이면 그냥 텍스트.
    applyTitleSponsorPrefix: async (elementId) => {
        const sponsor = await Boako.Util.getTitleSponsor();
        if (!sponsor) return;
        const el = document.getElementById(elementId);
        if (!el) return;
        const badgeStyle = 'display:inline-block; background:rgba(255,255,255,0.25); padding:3px 12px; border-radius:999px; font-size:0.55em; font-weight:900; margin-right:10px; vertical-align:middle; letter-spacing:-0.5px;';
        const badge = document.createElement(sponsor.url ? 'a' : 'span');
        if (sponsor.url) {
            badge.href = sponsor.url;
            badge.target = '_blank';
            badge.rel = 'noopener noreferrer';
            badge.style.cssText = badgeStyle + ' text-decoration:none; color:inherit; cursor:pointer;';
        } else {
            badge.style.cssText = badgeStyle;
        }
        badge.textContent = `🏷️ ${sponsor.name}배`;
        el.prepend(badge, ' ');
    },

    // 🌟 [신규] 특정 시즌 번호의 title_sponsor_name(+url/승인여부)을 정확히 조회 (전적기록의 시즌 드롭다운 전용)
    // seasonNo가 'all'/'none'/null이면 특정 시즌이 아니므로 조회하지 않고 null 반환
    getTitleSponsorForSeason: async (seasonNo) => {
        if (seasonNo === 'all' || seasonNo === 'none' || seasonNo === null || seasonNo === undefined) return null;
        try {
            const { data } = await Boako.db.from('seasons')
                .select('title_sponsor_name, title_sponsor_url, title_sponsor_url_approved')
                .eq('season_no', seasonNo)
                .maybeSingle();
            if (!data?.title_sponsor_name) return null;
            return {
                name: data.title_sponsor_name,
                url: (data.title_sponsor_url_approved && data.title_sponsor_url) ? data.title_sponsor_url : null
            };
        } catch (e) {
            console.error('시즌별 타이틀 스폰서 조회 실패:', e);
            return null;
        }
    },

    // 🌟 [신규] 시즌 필터가 바뀔 때마다 배지를 지우고 다시 그리는 버전.
    // applyTitleSponsorPrefix와 달리 기존 배지를 먼저 제거하므로 반복 호출해도 중복으로 쌓이지 않음.
    // 🌟 [수정] 관리자가 승인한 URL이 있을 때만 <a>로 감싸서 실제 클릭이 되게 함. 미승인이면 그냥 텍스트.
    setTitleSponsorBadge: async (elementId, seasonNo) => {
        const el = document.getElementById(elementId);
        if (!el) return;

        const existing = document.getElementById(`${elementId}-sponsor-badge`);
        if (existing) existing.remove();

        const sponsor = await Boako.Util.getTitleSponsorForSeason(seasonNo);
        if (!sponsor) return;

        const badgeStyle = 'display:inline-block; background:#eef2ff; color:#4338ca; padding:3px 12px; border-radius:999px; font-size:0.55em; font-weight:900; margin-right:10px; vertical-align:middle; letter-spacing:-0.5px; border:1px solid #c7d2fe;';
        const badge = document.createElement(sponsor.url ? 'a' : 'span');
        badge.id = `${elementId}-sponsor-badge`;
        if (sponsor.url) {
            badge.href = sponsor.url;
            badge.target = '_blank';
            badge.rel = 'noopener noreferrer';
            badge.style.cssText = badgeStyle + ' text-decoration:none; cursor:pointer;';
        } else {
            badge.style.cssText = badgeStyle;
        }
        badge.textContent = `🏷️ ${sponsor.name}배`;
        el.prepend(badge, ' ');
    }
};

// 커스텀 드롭다운 바깥 클릭 시 자동 닫힘
document.addEventListener('click', function() {
    document.querySelectorAll('[id^="cselect-"][id$="-menu"]').forEach(el => el.classList.add('hidden'));
});

window.sfx = (function() {
    let ctx = null;
    // 🌟 [신규] 브라우저 자동재생 정책 대응 — 페이지 진입 직후(첫 클릭 전) 자동으로 뜨는 알림(업적 등)은
    // AudioContext가 아직 잠겨있어 소리가 안 날 수 있음. 재생 직후 상태를 확인해서 여전히 suspended면
    // 재생 요청을 큐에 담아뒀다가, 사용자가 화면 어디든 처음 클릭/터치/키입력하는 순간 자동으로 재생함.
    let pendingReplay = [];
    let unlockListenerAttached = false;

    function ensureUnlockListener() {
        if (unlockListenerAttached) return;
        unlockListenerAttached = true;
        const unlock = () => {
            if (ctx && ctx.state === 'suspended') ctx.resume();
            const queued = pendingReplay.splice(0, pendingReplay.length);
            queued.forEach(fn => fn());
            document.removeEventListener('click', unlock);
            document.removeEventListener('keydown', unlock);
            document.removeEventListener('touchstart', unlock);
            unlockListenerAttached = false;
        };
        document.addEventListener('click', unlock, { once: true });
        document.addEventListener('keydown', unlock, { once: true });
        document.addEventListener('touchstart', unlock, { once: true });
    }

    function getCtx() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ctx = new AC();
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    function tone(freq, duration, type, startGain, delay) {
        const c = getCtx();
        if (!c) return;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, c.currentTime + (delay || 0));
        gain.gain.setValueAtTime(startGain, c.currentTime + (delay || 0));
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (delay || 0) + duration);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(c.currentTime + (delay || 0));
        osc.stop(c.currentTime + (delay || 0) + duration);
    }

    function noiseBurst(duration, startGain, delay) {
        const c = getCtx();
        if (!c) return;
        const bufferSize = c.sampleRate * duration;
        const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        const src = c.createBufferSource();
        src.buffer = buffer;
        const gain = c.createGain();
        gain.gain.setValueAtTime(startGain, c.currentTime + (delay || 0));
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (delay || 0) + duration);
        src.connect(gain);
        gain.connect(c.destination);
        src.start(c.currentTime + (delay || 0));
    }

    const raw = {
        // 범용 클릭음 (전체 클릭 위임에서 사용)
        click: function() { tone(700, 0.05, 'sine', 0.06); },
        // 기존 코드에 이미 있던 이름들 (playClick / playBingo)
        playClick: function() { tone(700, 0.05, 'sine', 0.06); },
        playBingo: function() {
            tone(523.25, 0.12, 'triangle', 0.15);
            tone(659.25, 0.12, 'triangle', 0.13, 0.1);
            tone(783.99, 0.12, 'triangle', 0.13, 0.2);
            tone(1046.5, 0.3, 'triangle', 0.15, 0.3);
        },
        success: function() {
            tone(523.25, 0.1, 'sine', 0.15);
            tone(783.99, 0.2, 'sine', 0.13, 0.08);
        },
        // 🌟 [수정] 업적 달성 전용 — 저음 임팩트로 무게감을 주고, 상승 아르페지오를 옥타브로 두껍게 겹치고,
        // 마지막 화음을 C-E-G 3화음으로 길게 서스테인시켜서 훨씬 웅장하게 들리도록 재설계
        achievementUnlock: function() {
            // 1) 묵직한 저음 임팩트 (시작을 알리는 웅장한 타격감)
            tone(65.41, 0.5, 'triangle', 0.32, 0);     // C2 서브베이스
            tone(130.81, 0.4, 'sawtooth', 0.2, 0);     // C3 두께 보강
            noiseBurst(0.15, 0.24, 0);                  // 타격 질감

            // 2) 상승 아르페지오 (옥타브 더블링으로 풍성하게)
            tone(523.25, 0.16, 'triangle', 0.24, 0.12);  // C5
            tone(261.63, 0.16, 'triangle', 0.14, 0.12);  // C4 보강
            tone(659.25, 0.16, 'triangle', 0.24, 0.22);  // E5
            tone(329.63, 0.16, 'triangle', 0.14, 0.22);  // E4 보강
            tone(783.99, 0.16, 'triangle', 0.24, 0.32);  // G5
            tone(392.00, 0.16, 'triangle', 0.14, 0.32);  // G4 보강

            // 3) 메인 타격 화음 (C 메이저 3화음, 길게 서스테인)
            tone(1046.5, 0.65, 'triangle', 0.3, 0.44);   // C6
            tone(1318.5, 0.65, 'triangle', 0.24, 0.44);  // E6
            tone(1568.0, 0.65, 'triangle', 0.24, 0.44);  // G6
            tone(523.25, 0.65, 'sine', 0.16, 0.44);      // C5 sine (저음 보강)

            // 4) 반짝이는 배음 (하이엔드 스파클)
            tone(2093.0, 0.45, 'sine', 0.11, 0.48);      // C7
            tone(3136.0, 0.35, 'sine', 0.06, 0.52);      // G7
        },
        // 🌟 "오늘의 주사위" 전용 — 던지기(휙) → 공중 스윕 → 착지 → 데구르르 굴러가며 통통 튐(점점 감소) → 정지(+buy) → 포인트 차임
        // showDiceRollOverlay의 CSS 애니메이션(총 3초, 55%=1.65초 첫 착지, 65/75/83/90/95%=바운스들, 100%=3.0초 정지)과
        // 정확히 같은 시간값을 사용해 싱크를 맞춤. 애니메이션 시간을 바꾸면 여기도 비례해서 같이 바꿔야 함.
        diceRoll: function() {
            // 1) 던지기(휙) — 0초, 살짝 높은 음에서 아래로 훑는 톱니파
            tone(520, 0.22, 'sawtooth', 0.05, 0);
            tone(260, 0.28, 'sawtooth', 0.04, 0.06);

            // 2) 공중에 떠 있는 구간(포물선, 0.2~1.5초) — 아주 낮은 음으로 은은하게 깔림
            tone(90, 1.3, 'sine', 0.018, 0.2);

            // 3) 첫 착지 (1.65초) — 묵직한 임팩트
            noiseBurst(0.1, 0.18, 1.65);
            tone(120, 0.16, 'triangle', 0.2, 1.65);

            // 4) 데구르르르 굴러가는 잔진동 — 착지 직후부터 정지 직전(1.7~2.85초)까지, 갈수록 작고 촘촘하게 잦아듦
            let t = 1.7;
            let ampScale = 1;
            while (t < 2.85) {
                noiseBurst(0.03, 0.06 * ampScale, t);
                tone(200 + Math.random() * 150, 0.02, 'square', 0.02 * ampScale, t);
                t += 0.035 + Math.random() * 0.02;
                ampScale *= 0.985;
            }

            // 5) 바운스 지점별 타격음 (1.95 / 2.25 / 2.49 / 2.70초, 갈수록 작아짐)
            noiseBurst(0.06, 0.11, 1.95); tone(220, 0.07, 'triangle', 0.09, 1.95);
            noiseBurst(0.05, 0.08, 2.25); tone(200, 0.06, 'triangle', 0.07, 2.25);
            noiseBurst(0.04, 0.06, 2.49);
            noiseBurst(0.03, 0.045, 2.70);

            // 6) 최종 정지 (3.0초) — 합성 착지음 + buy.mp3(실제 음원)로 "보상 획득" 강조
            noiseBurst(0.07, 0.1, 3.0);
            tone(150, 0.12, 'triangle', 0.13, 3.0);
            setTimeout(() => {
                const audio = new Audio('https://qrredwrxdnvqwdxzanba.supabase.co/storage/v1/object/public/sfx/buy.mp3');
                audio.volume = 0.6;
                audio.play().catch(() => {});
            }, 3000);

            // 7) 포인트 획득 차임 (정지 직후)
            tone(523.25, 0.1, 'sine', 0.13, 3.1);
            tone(783.99, 0.2, 'sine', 0.11, 3.2);
        },
       error: function() {
            tone(180, 0.2, 'sawtooth', 0.12);
        },
        battleStart: function() {
            tone(392, 0.1, 'square', 0.15);
            tone(523.25, 0.1, 'square', 0.15, 0.08);
            tone(659.25, 0.2, 'square', 0.15, 0.16);
        },
        doubleCall: function() {
            tone(220, 0.08, 'sawtooth', 0.2);
            tone(440, 0.08, 'sawtooth', 0.2, 0.06);
            tone(880, 0.25, 'sawtooth', 0.18, 0.12);
        },
        retreat: function() {
            tone(400, 0.3, 'triangle', 0.15);
            tone(200, 0.3, 'triangle', 0.12, 0.1);
        },
        cancel: function() {
            tone(600, 0.06, 'sine', 0.1);
            tone(400, 0.1, 'sine', 0.1, 0.05);
        },
rosterLock: function() {
            const audio = new Audio('https://qrredwrxdnvqwdxzanba.supabase.co/storage/v1/object/public/sfx/591155__ultraaxvii__sword-contact-with-swipe.wav');
            audio.volume = 0.6;
            audio.play().catch(() => {});
        },
        buy: function() {
            const audio = new Audio('https://qrredwrxdnvqwdxzanba.supabase.co/storage/v1/object/public/sfx/buy.mp3');
            audio.volume = 0.6;
            audio.play().catch(() => {});
        },
        // 킹 오브 리그 아레나 전용
        enter: function() {
            tone(220, 0.35, 'sawtooth', 0.15);
            tone(330, 0.35, 'sawtooth', 0.08, 0.03);
        },
        hit: function(enhanced) {
            noiseBurst(0.15, enhanced ? 0.35 : 0.22);
            tone(enhanced ? 130 : 180, 0.18, 'square', enhanced ? 0.25 : 0.15);
        },
recovery: function() {
            const c = getCtx();
            if (!c) return;
            const dur = 1.0;
            const o = c.createOscillator(); const g = c.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(150, c.currentTime);
            o.frequency.exponentialRampToValueAtTime(500, c.currentTime + dur * 0.8);
            g.gain.setValueAtTime(0.001, c.currentTime);
            g.gain.linearRampToValueAtTime(0.18, c.currentTime + dur * 0.5);
            g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
            o.connect(g); g.connect(c.destination);
            o.start(); o.stop(c.currentTime + dur);

            const o2 = c.createOscillator(); const g2 = c.createGain();
            o2.type = 'sine';
            o2.frequency.setValueAtTime(600, c.currentTime + dur * 0.5);
            g2.gain.setValueAtTime(0.001, c.currentTime + dur * 0.5);
            g2.gain.linearRampToValueAtTime(0.08, c.currentTime + dur * 0.7);
            g2.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
            o2.connect(g2); g2.connect(c.destination);
            o2.start(c.currentTime + dur * 0.5); o2.stop(c.currentTime + dur);
        },
        returnHome: function() { tone(180, 0.25, 'sawtooth', 0.1); }
    };

    // 🌟 모든 sfx 함수를 래핑: 호출 직후에도 AudioContext가 여전히 suspended면(=브라우저가 막음)
    // 첫 사용자 상호작용 때 자동으로 재시도하도록 큐에 담아둠
    const wrapped = {};
    Object.keys(raw).forEach(key => {
        wrapped[key] = function(...args) {
            raw[key].apply(null, args);
            if (ctx && ctx.state !== 'running') {
                ensureUnlockListener();
                pendingReplay.push(() => raw[key].apply(null, args));
            }
        };
    });
    // 연속으로 이어지는 소리(설명 카드 배경음 등)용. 잠겨 있을 때 큐에 쌓이면 나중에 한꺼번에 터지므로 큐 없이 그냥 건너뛴다.
    wrapped.ready = () => getCtx()?.state === 'running';
    wrapped.note = (freq, duration, gain, type) => { if (wrapped.ready()) tone(freq, duration, type || 'triangle', gain); };
    // 쪽지 도착음 "딩동". 잠겨 있는 동안 여러 통이 와도 풀리는 순간 한 번만 울린다.
    let messageWaiting = false;
    function playMessage() {
        const bell = (freq, delay, duration, peak) => {
            [[1, 1, 1], [2, 0.6, 0.35], [3.01, 0.3, 0.15]].forEach(([ratio, len, vol]) => {
                const t = ctx.currentTime + 0.02 + delay, end = t + duration * len;
                const o = ctx.createOscillator(), g = ctx.createGain();
                o.frequency.value = freq * ratio;
                g.gain.setValueAtTime(0, t);
                g.gain.linearRampToValueAtTime(peak * vol, t + 0.006);
                g.gain.exponentialRampToValueAtTime(0.0001, end);
                o.connect(g); g.connect(ctx.destination);
                o.start(t); o.stop(end + 0.02);
            });
        };
        bell(1046.5, 0, 0.55, 0.34);
        bell(784, 0.17, 0.9, 0.36);
    }
    wrapped.message = () => {
        const c = getCtx();
        if (!c) return;
        if (c.state === 'running') { playMessage(); return; }
        if (messageWaiting) return;
        messageWaiting = true;
        ensureUnlockListener();
        c.resume().then(playMessage).catch(() => {}).finally(() => { messageWaiting = false; });
    };
    return wrapped;
})();
// 클릭 가능한 모든 요소에 범용 클릭음 자동 부착
document.addEventListener('click', function(e) {
    const target = e.target.closest('button, [onclick], a, .btn, input[type="button"], input[type="submit"]');
    if (target && window.sfx) {
        window.sfx.click();
    }
}, true);

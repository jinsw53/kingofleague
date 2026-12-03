/**
 * [ACHIEVEMENTS] 업적 실시간 획득 알림
 * 🌟 user_achievements INSERT를 Realtime으로 감지해서, 사이트 어느 화면에 있든 주사위 굴림과 같은 톤의
 *    풀스크린 축하 오버레이를 띄움. 로그인 즉시(auth.js) 구독 시작 — 메신저 실시간 쪽지 감지(startRealtime)와 동일한 패턴.
 *    포인트 지급/인벤토리 배지 지급은 DB 트리거(fn_grant_achievement_rewards)가 원자적으로 처리하므로,
 *    이 모듈은 순수하게 "알림 표시"만 담당함.
 *    여러 개가 한꺼번에 뜰 수 있어서(오프라인 중 놓친 업적 등) 큐(enqueueOverlay)로 순서대로 하나씩 보여줌.
 * 🌟 배지 합성 렌더링(renderBadgeHTML): 인벤토리/위젯/오버레이가 전부 공유하는 공용 함수.
 *    획득마다 별도 인벤토리 인스턴스(achv_<code>_<user_achievements.id>)라 매번 achievements 테이블에서 code로 조회.
 *    모든 배지 유형(시즌형/OO매니아/그래픽 미완성 폴백)이 정사각형 강제 없이 높이만 고정하고,
 *    폭은 내용(배경 이미지/게임 로고/이모지)의 실제 비율에 맞춰 자동으로 늘어남.
 * 🌟 [수정] 알림 라벨에서 이모지 제거("업적 달성!"만 표시) + util.js의 sfx.achievementUnlock
 *    (업적 전용 4음 상승 아르페지오)로 사운드 교체. achievementUnlock이 없는 구버전 대비 success로 폴백.
 * 🌟 [리팩토링] startRealtime()을 js/realtime_coordinator.js 탭 리더 선출 방식으로 전환 — 사이트를
 *    여러 탭으로 띄워도 Realtime 소켓은 리더 탭 1개만 유지하도록 함 (자세한 설명은 아래 주석 참고).
 * 🌟 [업그레이드] OO매니아 스퀴클 테두리를 2단계 단색 그라데이션에서 4단계 메탈릭 그라데이션으로 교체
 *    (밝은 하이라이트 → 진한 그림자 톤까지, 소식지 카드의 서버 합성 배지와 동일한 컬러값 사용)
 * 🌟 [수정] 오버레이에 업적 이름만 있고 왜 받았는지 안 보여서, 이름 아래에 achievements.description을 추가로 표시
 * 🌟 [버그수정] achievements.name의 'OO' 자리표시자가 화면에 그대로 나오던 문제("OO매니아 (동)" + 아래 "(아크 노바)") —
 *    displayName()/displayDescription()으로 게임 이름을 끼워 넣어 "아크 노바 매니아 (동)"으로 표기.
 *    인벤토리/오버레이/위젯 등 이름을 그리는 곳은 전부 이 함수를 거칠 것.
 * 🌟 [신규] 업적 설명 툴팁 — renderBadgeHTML이 만드는 모든 배지(인벤토리/프로필 위젯/게시판 등)와
 *    data-achv-tip 속성이 붙은 요소에 마우스를 올리거나(PC) 탭하면(모바일) 업적 이름 + 설명이 뜸.
 */
Boako.Achievements = {
    channel: null,

    injectStyle: () => {
        if (document.getElementById('achievement-toast-style')) return;
        const style = document.createElement('style');
        style.id = 'achievement-toast-style';
        style.innerHTML = `
            @keyframes achv-badge-pop {
                0%   { transform: scale(0.4) rotate(-10deg); opacity: 0; }
                60%  { transform: scale(1.15) rotate(4deg); opacity: 1; }
                100% { transform: scale(1) rotate(0deg); opacity: 1; }
            }
            .achv-badge-pop { animation: achv-badge-pop 0.5s cubic-bezier(.34,1.56,.64,1) 0.1s both; }
        `;
        document.head.appendChild(style);
    },

    // 🌟 업적명 뒤에 붙은 (동)/(은)/(금)으로 티어 컬러 판별. 없으면 기본(보라) 톤.
    // 🌟 [업그레이드] 4단계 메탈릭 그라데이션 — 소식지 서버 합성(news-feed-add-item)의 tierColorRGB와 동일 팔레트
    getTierStyle: (name) => {
        if (name && name.includes('(금)')) return { bg: 'linear-gradient(135deg,#fff7e0,#f5c453 40%,#c98a1f 70%,#8a5a0f)', ring: '#c98a1f', label: 'GOLD' };
        if (name && name.includes('(은)')) return { bg: 'linear-gradient(135deg,#ffffff,#e8edf2 40%,#b8c4cf 70%,#7c8a97)', ring: '#b8c4cf', label: 'SILVER' };
        if (name && name.includes('(동)')) return { bg: 'linear-gradient(135deg,#ffe8d1,#f0a868 40%,#c2703d 70%,#7a4420)', ring: '#c2703d', label: 'BRONZE' };
        return { bg: 'linear-gradient(135deg,#f0ebff,#b8a4f5 40%,#8b5cf6 70%,#5b3fb0)', ring: '#8b5cf6', label: null };
    },

    // 🌟 업적 표시 이름: 'OO' 자리표시자를 게임 이름으로 치환. "OO매니아 (동)" + 아크 노바 → "아크 노바 매니아 (동)"
    //    시즌형은 "(시즌 N)"을 붙이고, OO가 없는데 게임 정보가 있는 업적은 뒤에 "(게임명)"을 붙임.
    displayName: (achievement, meta, seasonNo) => {
        const raw = (achievement && achievement.name) || '업적';
        const gameName = meta && meta.game_name ? String(meta.game_name).trim() : '';
        if (raw.includes('OO')) {
            return raw.replace(/OO\s*/g, gameName ? gameName + ' ' : '').trim();
        }
        if (seasonNo) return `${raw} (시즌 ${seasonNo})`;
        if (gameName) return `${raw} (${gameName})`;
        return raw;
    },

    // 🌟 업적 설명: 게임 업적이면 "특정 게임"/'OO'를 실제 게임 이름으로 바꿔서 보여줌
    displayDescription: (achievement, meta) => {
        const raw = (achievement && achievement.description) || '';
        const gameName = meta && meta.game_name ? String(meta.game_name).trim() : '';
        if (!raw || !gameName) return raw.replace(/OO\s*/g, '');
        return raw.replace(/특정 게임/g, gameName).replace(/OO\s*/g, gameName + ' ');
    },

    // 🌟 툴팁 문구 (이름 + 줄바꿈 + 설명)
    tooltipText: (achievement, meta, seasonNo) => {
        const name = Boako.Achievements.displayName(achievement, meta, seasonNo);
        const desc = Boako.Achievements.displayDescription(achievement, meta);
        return desc ? `${name}\n${desc}` : name;
    },

    // 🌟 업적 툴팁: data-achv-tip 속성이 있는 요소에 hover(PC)/탭(모바일)하면 말풍선 표시.
    //    문서 전체에 위임 리스너 1회만 등록 — 배지가 나중에 그려져도 자동 적용됨.
    _tipEl: null,
    _tipTarget: null,
    initTooltips: () => {
        if (Boako.Achievements._tipsReady || typeof document === 'undefined') return;
        Boako.Achievements._tipsReady = true;

        const getTip = () => {
            if (Boako.Achievements._tipEl) return Boako.Achievements._tipEl;
            const el = document.createElement('div');
            el.id = 'achv-tooltip';
            el.setAttribute('role', 'tooltip');
            el.style.cssText = `
                position:fixed; z-index:100001; max-width:240px; padding:8px 11px; border-radius:10px;
                background:rgba(15,23,42,0.94); color:#f8fafc; font-size:12px; font-weight:600; line-height:1.5;
                white-space:pre-line; word-break:keep-all; text-align:left; pointer-events:none;
                box-shadow:0 6px 18px rgba(0,0,0,0.25); opacity:0; transition:opacity .12s ease; display:none;
            `;
            document.body.appendChild(el);
            Boako.Achievements._tipEl = el;
            return el;
        };

        const show = (target) => {
            const text = target.getAttribute('data-achv-tip');
            if (!text) return;
            const el = getTip();
            const lines = text.split('\n');
            el.innerHTML = `<div style="font-weight:900; font-size:13px;">${Boako.Util.escapeHtml(lines[0])}</div>` +
                (lines.length > 1 ? `<div style="color:#cbd5e1; margin-top:2px;">${Boako.Util.escapeHtml(lines.slice(1).join('\n'))}</div>` : '');
            el.style.display = 'block';
            const r = target.getBoundingClientRect();
            const tw = el.offsetWidth, th = el.offsetHeight;
            let left = r.left + r.width / 2 - tw / 2;
            left = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
            let top = r.top - th - 8;
            if (top < 8) top = r.bottom + 8;
            el.style.left = left + 'px';
            el.style.top = top + 'px';
            el.style.opacity = '1';
            Boako.Achievements._tipTarget = target;
        };

        const hide = () => {
            const el = Boako.Achievements._tipEl;
            if (el) { el.style.opacity = '0'; el.style.display = 'none'; }
            Boako.Achievements._tipTarget = null;
        };

        document.addEventListener('mouseover', (e) => {
            const t = e.target.closest && e.target.closest('[data-achv-tip]');
            if (t) show(t);
        });
        document.addEventListener('mouseout', (e) => {
            const t = e.target.closest && e.target.closest('[data-achv-tip]');
            if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) hide();
        });
        // 모바일: 탭하면 표시, 다른 곳 탭하면 닫힘 (클릭 동작 자체는 막지 않음)
        document.addEventListener('touchstart', (e) => {
            const t = e.target.closest && e.target.closest('[data-achv-tip]');
            if (t) {
                if (Boako.Achievements._tipTarget === t) hide(); else show(t);
            } else {
                hide();
            }
        }, { passive: true });
        window.addEventListener('scroll', hide, { passive: true, capture: true });
    },

    // 🌟 [리팩토링] 사이트를 여러 탭으로 띄워두면 탭마다 각자 이 채널을 구독해서 Realtime 동시연결
    // 한도를 탭 수만큼 잡아먹는 문제 방지 — js/realtime_coordinator.js의 탭 리더 선출 패턴 적용.
    // 채널 필터에 user_id가 들어가 있어(로그인 계정별) 로그아웃→재로그인(다른 계정) 시에도
    // 올바른 필터로 재구독돼야 하므로, _subscribeAsLeader()는 매번 startRealtime() 호출 시
    // (그리고 로그아웃 시 stopRealtime()으로 channel을 비운 뒤) 다시 실행 가능하도록 재진입 허용.
    async _onInsert(newRow) {
        try {
            const { data: achievement } = await Boako.db
                .from('achievements')
                .select('*')
                .eq('id', newRow.achievement_id)
                .single();
            if (achievement) {
                Boako.Achievements.enqueueOverlay(achievement, newRow.meta, newRow.season_no, newRow.id);
                // 🌟 실시간으로 이미 보여줬으니, 다음 로그인 때 다시 안 뜨도록 즉시 확인 처리
                await Boako.Achievements.markConfirmed([newRow.id]);
            }
        } catch (e) {
            console.error('업적 알림 표시 실패:', e);
        }
    },

    // 🌟 이 탭이 리더일 때만(그리고 아직 구독 안 했을 때만) 실제 채널 구독
    _subscribeAsLeader: () => {
        if (!Boako.RealtimeCoordinator.isLeader()) return;
        if (!Boako.state.user || !Boako.db) return;
        if (Boako.Achievements.channel) return; // 이미 구독 중이면 중복 방지

        Boako.Achievements.channel = Boako.RT
            .channel(`achievements-realtime-${Boako.state.user.id}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'user_achievements',
                filter: `user_id=eq.${Boako.state.user.id}`
            }, (payload) => {
                Boako.Achievements._onInsert(payload.new);
                Boako.RealtimeCoordinator.broadcast('achievements:insert', payload.new);
            })
            .subscribe();
    },

    startRealtime: () => {
        if (!Boako.state.user || !Boako.db) return;

        // 🌟 팔로워 탭(및 리더 자신 아닌 중계 경로)에서 받은 이벤트도 동일한 반응 함수로 처리 —
        // 여러 로그인 세션에 걸쳐 중복 등록되지 않도록 최초 1회만 등록
        if (!Boako.Achievements._coordinatorInited) {
            Boako.Achievements._coordinatorInited = true;
            Boako.RealtimeCoordinator.onRelay('achievements:insert', (p) => Boako.Achievements._onInsert(p));
            Boako.RealtimeCoordinator.onBecomeLeader(() => Boako.Achievements._subscribeAsLeader());
        }
        // 🌟 이미 리더인 탭에서 로그인/재로그인(다른 계정) 시에도 새 필터로 즉시 재구독 시도
        Boako.Achievements._subscribeAsLeader();
    },

    // 🌟 [신규] 오프라인 중에 획득한 업적(=접속 안 했을 때 트리거로 지급된 것)을 로그인 시점에 체크해서 놓치지 않고 보여줌.
    // profiles.tutorial_status.confirmed_achievement_ids (user_achievements.id 배열)로 "이미 본 것" 추적 — 공지사항 확인 로직과 동일 패턴.
    checkUnseenAchievements: async () => {
        if (!Boako.state.user || !Boako.db) return;
        try {
            const { data: profile } = await Boako.db.from('profiles')
                .select('tutorial_status')
                .eq('id', Boako.state.user.id)
                .single();
            const confirmedIds = new Set((profile?.tutorial_status?.confirmed_achievement_ids) || []);

            const { data: rows } = await Boako.db
                .from('user_achievements')
                .select('id, meta, season_no, achievements(*)')
                .eq('user_id', Boako.state.user.id)
                .order('achieved_at', { ascending: true });

            const unseen = (rows || []).filter(r => !confirmedIds.has(r.id));
            if (unseen.length === 0) return;

            // 🌟 풀스크린 오버레이는 겹치면 안 되니, 한 번에 다 넣어도 큐가 순서대로 하나씩 보여줌
            unseen.forEach(row => {
                if (row.achievements) Boako.Achievements.enqueueOverlay(row.achievements, row.meta, row.season_no, row.id);
            });

            await Boako.Achievements.markConfirmed(unseen.map(r => r.id));
        } catch (e) {
            console.error('미확인 업적 체크 실패:', e);
        }
    },

    // 🌟 업적(user_achievements.id 목록)을 "확인함"으로 profiles.tutorial_status에 기록
    markConfirmed: async (ids) => {
        if (!ids || ids.length === 0 || !Boako.state.user) return;
        try {
            const { data: profile } = await Boako.db.from('profiles')
                .select('tutorial_status')
                .eq('id', Boako.state.user.id)
                .single();
            let status = profile?.tutorial_status || {};
            const confirmedIds = new Set(status.confirmed_achievement_ids || []);
            ids.forEach(id => confirmedIds.add(id));
            status.confirmed_achievement_ids = [...confirmedIds];
            await Boako.db.from('profiles').update({ tutorial_status: status }).eq('id', Boako.state.user.id);
        } catch (e) {
            console.error('업적 확인 상태 저장 실패:', e);
        }
    },

    stopRealtime: () => {
        if (Boako.Achievements.channel && Boako.db) {
            Boako.RT.removeChannel(Boako.Achievements.channel);
            Boako.Achievements.channel = null;
        }
    },

    // ========== 🌟 풀스크린 오버레이 큐 (여러 개 놓친 업적이 한꺼번에 뜨면 겹치지 않게 순서대로) ==========
    _overlayQueue: [],
    _overlayShowing: false,

    enqueueOverlay: (achievement, meta, seasonNo, uaId) => {
        Boako.Achievements._overlayQueue.push({ achievement, meta, seasonNo, uaId });
        Boako.Achievements._processOverlayQueue();
    },

    _processOverlayQueue: async () => {
        if (Boako.Achievements._overlayShowing) return;
        const next = Boako.Achievements._overlayQueue.shift();
        if (!next) return;
        Boako.Achievements._overlayShowing = true;
        await Boako.Achievements.showToast(next.achievement, next.meta, next.seasonNo, next.uaId);
        Boako.Achievements._overlayShowing = false;
        Boako.Achievements._processOverlayQueue();
    },

    // 🌟 [전면 교체] 주사위 굴림(showDiceRollOverlay)과 같은 톤의 풀스크린 축하 오버레이.
    // 클릭해야만 닫힘(자동 닫힘 없음). Promise를 반환해서 큐가 "닫힌 뒤에" 다음 걸 보여줄 수 있게 함.
    showToast: (achievement, meta, seasonNo, uaId) => {
        return new Promise(async (resolve) => {
            Boako.Achievements.injectStyle();

            const displayName = Boako.Achievements.displayName(achievement, meta, seasonNo);
            const description = Boako.Achievements.displayDescription(achievement, meta);

            // 🌟 시즌 로고/OO매니아 게임 로고까지 합성된 배지 HTML (정사각형 강제 없이 원본 비율 유지)
            const itemId = uaId ? `achv_${achievement.code}_${uaId}` : null;
            let badgeHtml = null;
            try {
                badgeHtml = itemId ? await Boako.Achievements.renderBadgeHTML(itemId, seasonNo, meta, 140) : null;
            } catch (e) {
                console.error('업적 배지 렌더 실패:', e);
            }
            if (!badgeHtml) {
                badgeHtml = achievement.badge_icon_url
                    ? `<img src="${Boako.Util.cdn(achievement.badge_icon_url)}" style="height:140px; width:auto; display:block;">`
                    : `<div style="font-size:100px; line-height:1;">🏅</div>`;
            }

            const overlay = document.createElement('div');
            overlay.id = 'achv-fullscreen-overlay';
            overlay.style.cssText = `
                position:fixed; inset:0; z-index:100000; display:flex; align-items:center; justify-content:center;
                background:rgba(15,23,42,0.6); backdrop-filter:blur(3px); cursor:pointer;
                opacity:0; transition:opacity .25s ease;
            `;
            overlay.innerHTML = `
                <div style="display:flex; flex-direction:column; align-items:center; gap:14px; text-align:center; padding:20px; max-width:420px;">
                    <div class="achv-badge-pop" style="display:flex; align-items:center; justify-content:center;">${badgeHtml}</div>
                    <div style="font-size:13px; font-weight:900; color:#c4b5fd; letter-spacing:0.12em; text-transform:uppercase;">업적 달성!</div>
                    <div style="font-size:26px; font-weight:900; color:#fff; text-shadow:0 4px 14px rgba(0,0,0,0.45); line-height:1.35;">
                        ${Boako.Util.escapeHtml(displayName)}
                    </div>
                    ${description ? `<div style="font-size:14px; font-weight:600; color:#cbd5e1; margin-top:-8px;">${Boako.Util.escapeHtml(description)}</div>` : ''}
                    <div style="font-size:16px; font-weight:900; color:#fbbf24; background:rgba(0,0,0,0.3); padding:7px 20px; border-radius:999px;">
                        +${Number(achievement.point_reward || 0).toLocaleString()} P 획득
                    </div>
                    <div style="font-size:11px; font-weight:700; color:rgba(255,255,255,0.6); margin-top:6px;">화면을 탭하면 닫혀요</div>
                </div>
            `;
            document.body.appendChild(overlay);
            requestAnimationFrame(() => { overlay.style.opacity = '1'; });

            if (window.lucide) window.lucide.createIcons();
            try {
                if (window.sfx) {
                    if (window.sfx.achievementUnlock) window.sfx.achievementUnlock();
                    else if (window.sfx.success) window.sfx.success();
                }
            } catch (e) { /* 자동재생 정책으로 인한 무음은 무시 */ }

            let dismissed = false;
            const dismiss = () => {
                if (dismissed) return;
                dismissed = true;
                overlay.style.opacity = '0';
                setTimeout(() => { overlay.remove(); resolve(); }, 250);
            };
            overlay.addEventListener('click', dismiss);
        });
    },

    // ========== 🌟 배지 합성 렌더링 공용 함수 (인벤토리/위젯/오버레이 전부 공유) ==========
    // item_id 형식: achv_<code>_<user_achievements.id> — 획득할 때마다 별도 인스턴스라 매번 파싱해서 조회
    _achievementCache: {},
    _seasonLogoCache: {},
    _gameLogoCache: {},

    parseAchievementItemId: (itemId) => {
        if (!itemId) return null;
        const m = String(itemId).match(/^achv_(.+)_(\d+)$/);
        if (!m) return null;
        return { code: m[1], uaId: m[2] };
    },

    getAchievementByCode: async (code) => {
        if (Boako.Achievements._achievementCache[code] !== undefined) return Boako.Achievements._achievementCache[code];
        const { data } = await Boako.db.from('achievements').select('*').eq('code', code).maybeSingle();
        Boako.Achievements._achievementCache[code] = data || null;
        return data || null;
    },

    getSeasonLogo: async (seasonNo) => {
        if (!seasonNo) return null;
        if (Boako.Achievements._seasonLogoCache[seasonNo] !== undefined) return Boako.Achievements._seasonLogoCache[seasonNo];
        const { data } = await Boako.db.from('seasons').select('season_logo_url').eq('season_no', seasonNo).maybeSingle();
        const url = data?.season_logo_url || null;
        Boako.Achievements._seasonLogoCache[seasonNo] = url;
        return url;
    },

    getGameLogo: async (gameName) => {
        if (!gameName) return null;
        if (Boako.Achievements._gameLogoCache[gameName] !== undefined) return Boako.Achievements._gameLogoCache[gameName];
        const { data } = await Boako.db.from('games').select('image_url').eq('game_name', gameName).maybeSingle();
        const url = data?.image_url || null;
        Boako.Achievements._gameLogoCache[gameName] = url;
        return url;
    },

    // 🌟 배지 HTML 생성 (비동기). itemId가 achv_ 형식이 아니면 null 반환(호출부에서 기존 방식으로 폴백).
    // sizePx는 "높이" 기준 — 배경 이미지/로고/이모지 실제 비율을 그대로 유지하고, 정사각형으로 강제하지 않음.
    renderBadgeHTML: async (itemId, seasonNo, meta, sizePx) => {
        sizePx = sizePx || 48;
        const parsed = Boako.Achievements.parseAchievementItemId(itemId);
        if (!parsed) return null;

        const achievement = await Boako.Achievements.getAchievementByCode(parsed.code);
        // 🌟 정사각형 강제 금지: 높이만 고정, 폭은 이모지 크기에 맞춰 자동(패딩만 좌우로)
        const fallbackEmoji = `<div style="height:${sizePx}px; display:inline-flex; align-items:center; justify-content:center; padding:0 ${Math.round(sizePx * 0.15)}px; font-size:${Math.round(sizePx * 0.6)}px; box-sizing:border-box;">🏅</div>`;
        if (!achievement) return fallbackEmoji;

        const gameName = meta && meta.game_name ? meta.game_name : null;
        // 🌟 업적 설명 툴팁 (hover/탭) — 배지가 그려지는 모든 곳에 자동 적용
        const tipAttr = `data-achv-tip="${Boako.Util.escapeHtml(Boako.Achievements.tooltipText(achievement, meta, seasonNo))}" aria-label="${Boako.Util.escapeHtml(Boako.Achievements.displayName(achievement, meta, seasonNo))}"`;
        const tipFallback = fallbackEmoji.replace('<div ', `<div ${tipAttr} `);

        // OO매니아: 배경 없이 게임 로고 + 티어(동/은/금) 스퀴클 테두리로 합성
        // 🌟 정사각형 강제 금지: 높이만 고정, 스퀴클 틀은 로고의 실제 비율에 맞춰 폭이 자동으로 늘어남
        if (achievement.code.startsWith('game_mania_')) {
            const tier = Boako.Achievements.getTierStyle(achievement.name);
            const gameLogo = await Boako.Achievements.getGameLogo(gameName);
            const pad = Math.max(2, Math.round(sizePx * 0.08));
            const innerPad = Math.max(2, Math.round(sizePx * 0.06));
            return `
                <div ${tipAttr} style="height:${sizePx}px; display:inline-flex; align-items:center; justify-content:center; border-radius:${Math.round(sizePx * 0.22)}px; background:${tier.bg}; padding:${pad}px; box-shadow:0 0 0 1px ${tier.ring}88, 0 3px 8px rgba(0,0,0,0.25); box-sizing:border-box;">
                    <div style="height:100%; display:inline-flex; align-items:center; justify-content:center; border-radius:${Math.round(sizePx * 0.18)}px; background:#fff; padding:${innerPad}px; box-sizing:border-box;">
                        ${gameLogo ? `<img src="${Boako.Util.cdn(gameLogo)}" style="height:100%; width:auto; display:block;">` : `<span style="font-size:${Math.round(sizePx * 0.5)}px;">🎲</span>`}
                    </div>
                </div>
            `;
        }

        if (!achievement.badge_icon_url) return tipFallback;

        // 🌟 시즌형 배지: 배경 위에 그 인스턴스가 획득된 시즌의 로고를 겹쳐 그림
        let overlayHtml = '';
        if (achievement.season_logo_overlay && seasonNo) {
            const seasonLogo = await Boako.Achievements.getSeasonLogo(seasonNo);
            if (seasonLogo) {
                const ov = achievement.season_logo_overlay;
                overlayHtml = `<img src="${Boako.Util.cdn(seasonLogo)}" style="position:absolute; top:${ov.top}; left:${ov.left}; width:${ov.width}; height:${ov.height}; object-fit:contain; transform:translate(-50%,-50%) rotate(${ov.rotate || 0}deg); pointer-events:none;">`;
            }
        }

        // 🌟 정사각형 강제 금지: 높이만 고정하고 폭은 원본 비율 그대로(auto)
        return `
            <div ${tipAttr} style="height:${sizePx}px; position:relative; display:inline-block; vertical-align:middle;">
                <img src="${Boako.Util.cdn(achievement.badge_icon_url)}" style="height:100%; width:auto; display:block;">
                ${overlayHtml}
            </div>
        `;
    }
};

// 🌟 업적 툴팁 위임 리스너 등록 (스크립트 로드 시 1회)
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Boako.Achievements.initTooltips());
    else Boako.Achievements.initTooltips();
}

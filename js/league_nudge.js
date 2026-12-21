/**
 * [LEAGUE NUDGE] 리그 콘텐츠 참여 유도 (PC / 모바일 공용)
 *  1) 메뉴 배지  : 대항전 메뉴에 단계별 D-day 또는 "밴픽 투표하세요" 같은 할 일, 리그 콘텐츠 메뉴에 진행 상태
 *  2) 할 일 띠   : 어느 화면에 있든 본문 위에 지금 할 일 하나를 보여주고 누르면 바로 그 동작으로 연결
 *  3) 설명 카드  : 콘텐츠별 진행 방식을 영상처럼 자동으로 넘어가는 장면으로 설명 (처음 들어온 사람에겐 한 번 자동으로 뜸)
 *
 * 날짜 기준은 get_current_season_status()의 day_count(한국 시간)와 같다.
 *   ~45일 준비 / 46~52일 밴 투표 / 53~59일 엔트리 / 60~90일 본경기
 * 다른 파일과의 연결: match.js init(), league.js switchTab(), team.js 투표·엔트리 저장 직후에 한 줄씩 호출한다.
 */
window.Boako = window.Boako || {};
Boako.LeagueNudge = {
    BAN_START: 46, BAN_END: 52, ENTRY_END: 59, SEASON_END: 90,
    CACHE_KEY: 'boako_ln_public', SEEN_KEY: 'boako_ln_guide_seen', DISMISS_KEY: 'boako_ln_dismissed',
    CACHE_MS: 10 * 60 * 1000,

    data: null,
    _loadedAt: 0,

    isMobile: () => !!document.getElementById('mobile-content-area'),
    _today: () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }),
    _read: (store, key) => { try { return JSON.parse(store.getItem(key)) || null; } catch (e) { return null; } },
    _write: (store, key, v) => { try { store.setItem(key, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경은 무시 */ } },

    dday: (n) => n <= 0 ? 'D-DAY' : `D-${n}`,
    deadlineText: (n) => n <= 0 ? '오늘 밤 12시 마감' : `마감까지 D-${n}`,

    // ========== 데이터 ==========
    init: async () => {
        const N = Boako.LeagueNudge;
        if (N._inited) return;
        N._inited = true;
        N._injectStyle();
        await N.refresh();
        // 자정을 넘기거나 오래 켜둔 탭으로 돌아왔을 때 D-day가 어제 값으로 남지 않게 한다
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && Date.now() - N._loadedAt > N.CACHE_MS) N.refresh();
        });
        Boako.db.auth.onAuthStateChange((e) => {
            if (e === 'SIGNED_IN' || e === 'SIGNED_OUT') setTimeout(() => N.refresh(), 2500); // 팀 정보 동기화가 끝난 뒤
        });
    },

    _loadPublic: async () => {
        const N = Boako.LeagueNudge;
        const cached = N._read(sessionStorage, N.CACHE_KEY);
        if (cached && cached.date === N._today() && Date.now() - cached.at < N.CACHE_MS) return cached;

        const { data: status, error } = await Boako.db.rpc('get_current_season_status');
        if (error) throw error;
        const out = { date: N._today(), at: Date.now(), status: status || { current_phase: 0 }, games: [], bingoOpen: 0, nextSeasonDays: null };

        if (out.status.current_phase > 0) {
            const [g, b] = await Promise.all([
                Boako.db.from('grandprix_games').select('game_name, game_logo_url, status, selection_rank')
                    .eq('season_no', out.status.season_no).order('selection_rank', { ascending: true }),
                Boako.db.from('v_bingo_board_live_scoring').select('coordinate_id, occupying_team_name').eq('season_no', out.status.season_no)
            ]);
            out.games = g.data || [];
            out.bingoOpen = (b.data || []).filter(c => !c.occupying_team_name).length;
        } else {
            const { data: next } = await Boako.db.from('seasons').select('start_date')
                .gt('start_date', new Date().toISOString()).order('start_date', { ascending: true }).limit(1);
            if (next && next[0]) {
                const start = new Date(next[0].start_date).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
                out.nextSeasonDays = Math.round((Date.parse(start) - Date.parse(out.date)) / 86400000);
            }
        }
        N._write(sessionStorage, N.CACHE_KEY, out);
        return out;
    },

    _loadMine: async (pub) => {
        const mine = { voted: false, entered: false, myGames: 0, challenges: 0 };
        const team = Boako.state?.team?.info;
        const me = Boako.state?.user?.nickname;
        const { season_no, current_phase } = pub.status;
        if (!team || !me || !current_phase) return mine;

        const jobs = [
            Boako.db.from('challenges').select('id', { count: 'exact', head: true })
                .eq('season_no', season_no).eq('status', 'PENDING').neq('attacker_team_id', team.id)
                .then(({ count }) => { mine.challenges = count || 0; })
        ];
        if (current_phase === 2) {
            jobs.push(Promise.all([
                Boako.db.from('grandprix_ban_votes').select('voter_name').eq('season_no', season_no).eq('team_name', team.team_name),
                Boako.db.from('team_members').select('player_name').eq('team_id', team.id).eq('is_active', true).eq('role', 'LEADER')
            ]).then(([v, l]) => {
                // 팀장이 투표하면 그 팀의 밴은 확정이라 팀원에게 더 할 일이 없다
                const leaders = (l.data || []).map(x => x.player_name);
                mine.voted = (v.data || []).some(x => x.voter_name === me || leaders.includes(x.voter_name));
            }));
        }
        if (current_phase >= 3) {
            jobs.push(Promise.all([
                Boako.db.from('grandprix_entries').select('game_name').eq('season_no', season_no).eq('team_name', team.team_name).eq('player_name', me),
                Boako.db.from('grandprix_game_scores').select('game_name').eq('season_no', season_no)
            ]).then(([e, s]) => {
                const scored = new Set((s.data || []).map(x => x.game_name));
                mine.entered = (e.data || []).length > 0;
                mine.myGames = (e.data || []).filter(x => !scored.has(x.game_name)).length;
            }));
        }
        await Promise.all(jobs);
        return mine;
    },

    refresh: async () => {
        const N = Boako.LeagueNudge;
        try {
            const pub = await N._loadPublic();
            const mine = await N._loadMine(pub);
            N.data = { pub, mine };
            N._loadedAt = Date.now();
        } catch (e) {
            console.error('리그 참여 안내 데이터 로드 실패:', e);
            return;
        }
        N.renderAll();
    },

    // ========== 지금 상태 판정 (배지·띠·설명 카드 버튼이 모두 이 값을 쓴다) ==========
    matchState: () => {
        const N = Boako.LeagueNudge;
        if (!N.data) return null;
        const { pub, mine } = N.data;
        const day = pub.status.day_count;
        const hasTeam = !!Boako.state?.team?.info;
        const banOpen = pub.games.some(g => g.status === 'CANDIDATE');
        const finals = pub.games.some(g => g.status === 'FINAL');

        switch (pub.status.current_phase) {
            case 1:
                return { badge: N.dday(N.BAN_START - day), tone: 'calm' };
            case 2: {
                const left = N.BAN_END - day;
                if (!banOpen) return { badge: N.dday(left), tone: 'calm' };
                if (hasTeam && !mine.voted) return {
                    badge: `투표 ${N.dday(left)}`, tone: 'hot', action: 'ban', cta: '밴픽 투표하기',
                    icon: '🚫', title: '대항전 밴픽 투표가 열려 있어요', sub: `우리 팀이 피하고 싶은 게임 하나를 빼세요. ${N.deadlineText(left)}`
                };
                if (!hasTeam) return {
                    badge: `투표 ${N.dday(left)}`, tone: 'live', action: 'findTeam', cta: '팀 찾아보기',
                    icon: '⚔️', title: '팀 대항전 밴픽 투표가 한창이에요', sub: `팀에 들어가면 바로 투표할 수 있어요. ${N.deadlineText(left)}`
                };
                return { badge: N.dday(left), tone: 'live' };
            }
            case 3: {
                const left = N.ENTRY_END - day;
                if (!finals) return { badge: N.dday(left), tone: 'calm' };
                if (hasTeam && !mine.entered) return {
                    badge: `엔트리 ${N.dday(left)}`, tone: 'hot', action: 'entry', cta: '출전 종목 고르기',
                    icon: '📝', title: '대항전에 나갈 종목을 고르세요', sub: `팀원 모두 한 종목 이상 나가야 해요. ${N.deadlineText(left)}`
                };
                if (!hasTeam) return {
                    badge: `엔트리 ${N.dday(left)}`, tone: 'live', action: 'findTeam', cta: '팀 찾아보기',
                    icon: '⚔️', title: '팀 대항전 출전 선수를 모으고 있어요', sub: `팀에 들어가면 출전할 수 있어요. ${N.deadlineText(left)}`
                };
                return { badge: N.dday(left), tone: 'live' };
            }
            case 4:
                if (mine.myGames > 0) return {
                    badge: `내 경기 ${mine.myGames}개`, tone: 'hot', action: 'matchup', cta: '내 경기 보기',
                    icon: '🏆', title: `아직 안 끝난 대항전 경기가 ${mine.myGames}개 있어요`, sub: '소통 채널에서 상대와 일정을 잡으세요.'
                };
                return { badge: '경기 중', tone: 'live' };
            default:
                return null;
        }
    },

    leagueBadge: () => {
        const N = Boako.LeagueNudge;
        if (!N.data) return null;
        const { pub, mine } = N.data;
        if (!pub.status.current_phase) {
            return pub.nextSeasonDays === null ? null : { badge: N.dday(pub.nextSeasonDays), tone: 'calm' };
        }
        if (mine.challenges > 0) return { badge: `도전장 ${mine.challenges}`, tone: 'hot' };
        return { badge: '', tone: 'live' }; // 글자 없는 작은 점
    },

    // 띠에 띄울 할 일 하나 (급한 순)
    _pickTask: () => {
        const N = Boako.LeagueNudge;
        const { pub, mine } = N.data;
        if (!pub.status.current_phase) return null;
        const tasks = [];
        const m = N.matchState();
        if (m && m.action) tasks.push({ ...m, id: 'match-' + m.action, guide: 'grandprix', urgent: true });
        if (mine.challenges > 0) tasks.push({
            id: 'challenge', guide: 'challenge', action: 'challenge', urgent: true, icon: '🔥', cta: '도전장 보기',
            title: `다른 팀이 보낸 도전장이 ${mine.challenges}장 있어요`, sub: '받아주면 팀 대결이 시작돼요.'
        });
        if (pub.bingoOpen > 0) tasks.push({
            id: 'bingo', guide: 'bingo', action: 'bingo', icon: '🎲', cta: '빙고판 보기',
            title: `팀 빙고, 아직 ${pub.bingoOpen}칸이 비어 있어요`, sub: '칸에 걸린 게임을 먼저 해낸 팀이 차지해요.'
        });
        const saved = N._read(localStorage, N.DISMISS_KEY);
        const closed = saved && saved.date === N._today() ? saved.ids : [];
        // 하나라도 닫았다면 그날은 급한 일만 다시 띄운다
        return tasks.find(t => !closed.includes(t.id) && (t.urgent || closed.length === 0)) || null;
    },

    // ========== 그리기 ==========
    pill: (b) => b ? `<span class="ln-pill ln-${b.tone} ${b.badge ? '' : 'ln-dot'}">${b.badge}</span>` : '',

    _setPill: (el, b) => {
        if (!el) return;
        el.querySelector(':scope > .ln-pill')?.remove();
        if (b) el.insertAdjacentHTML('beforeend', Boako.LeagueNudge.pill(b));
    },

    renderAll: () => {
        const N = Boako.LeagueNudge;
        const m = N.matchState(), l = N.leagueBadge();
        if (N.isMobile()) {
            Boako.MobileShell.updateMoreDot(); // 시트 안의 배지는 열 때마다 새로 그려짐
        } else {
            N._setPill(document.getElementById('menu-match'), m);
            N._setPill(document.getElementById('menu-league'), l);
            window.dispatchEvent(new Event('resize')); // 메뉴 폭이 늘었으니 좌우 화살표를 다시 계산
        }
        N.renderStrip();
        N._renderTabPills();
    },

    renderStrip: () => {
        const N = Boako.LeagueNudge;
        document.getElementById('ln-strip')?.remove();
        const t = N.data && N._pickTask();
        if (!t) return;
        const anchor = N.isMobile() ? document.getElementById('mobile-content-area') : document.querySelector('.main-container-wrap');
        if (!anchor) return;
        const el = document.createElement('section');
        el.id = 'ln-strip';
        el.className = N.isMobile() ? 'ln-m' : 'inner';
        el.setAttribute('aria-label', '지금 할 수 있는 리그 콘텐츠');
        el.setAttribute('data-no-motion', '');
        el.innerHTML = `
            <div class="ln-box ${t.urgent ? 'ln-urgent' : ''}">
                <span class="ln-ico" aria-hidden="true">${t.icon}</span>
                <div class="ln-txt"><strong>${t.title}</strong><span>${t.sub}</span></div>
                <div class="ln-btns">
                    <button type="button" class="ln-how" onclick="Boako.LeagueNudge.openGuide('${t.guide}')">이게 뭐예요?</button>
                    <button type="button" class="ln-go" onclick="Boako.LeagueNudge.go('${t.action}')">${t.cta}</button>
                </div>
                <button type="button" class="ln-x" aria-label="오늘은 그만 보기" title="오늘은 그만 보기" onclick="Boako.LeagueNudge.dismiss('${t.id}')">✕</button>
            </div>`;
        anchor.parentNode.insertBefore(el, anchor);
    },

    dismiss: (id) => {
        const N = Boako.LeagueNudge;
        const saved = N._read(localStorage, N.DISMISS_KEY);
        const ids = saved && saved.date === N._today() ? saved.ids : [];
        N._write(localStorage, N.DISMISS_KEY, { date: N._today(), ids: [...ids, id] });
        N.renderStrip();
    },

    _renderTabPills: () => {
        const N = Boako.LeagueNudge;
        if (!N.data || !N.data.pub.status.current_phase) return;
        const { mine } = N.data;
        N._setPill(document.getElementById('tab-challenge'), mine.challenges > 0 ? { badge: `도전장 ${mine.challenges}`, tone: 'hot' } : null);
    },

    // 콘텐츠 화면 안의 한 줄 소개 + 설명 다시 보기
    _howtoBar: (key) => {
        const g = Boako.LeagueNudge.GUIDES[key];
        return `<div id="ln-howto"><span>${g.oneLine}</span><button type="button" onclick="Boako.LeagueNudge.openGuide('${key}')">▶ 진행 방식 보기</button></div>`;
    },

    onMatchOpen: () => {
        const N = Boako.LeagueNudge;
        N._injectStyle();
        document.getElementById('ln-howto')?.remove();
        document.getElementById('btn-tab-ban')?.parentElement.insertAdjacentHTML('beforebegin', N._howtoBar('grandprix'));
        N._autoGuide('grandprix', () => !!document.getElementById('btn-tab-ban'));
    },

    onLeagueTab: (tabId) => {
        const N = Boako.LeagueNudge;
        const key = tabId === 'king_of_league' ? 'kol' : tabId;
        if (!N.GUIDES[key]) return;
        N._injectStyle();
        document.getElementById('ln-howto')?.remove();
        document.getElementById('league-view-container')?.insertAdjacentHTML('beforebegin', N._howtoBar(key));
        N._renderTabPills();
        N._autoGuide(key, () => !!document.getElementById('league-view-container') && Boako.League.State.currentTab === tabId);
    },

    // 처음 들어온 콘텐츠면 설명 카드를 한 번 자동으로 띄운다. 다른 창이 떠 있으면 이번엔 건너뛰고 다음에 띄운다.
    _autoGuide: (key, stillHere) => {
        const N = Boako.LeagueNudge;
        if ((N._read(localStorage, N.SEEN_KEY) || {})[key]) return;
        setTimeout(() => {
            const busy = ['ln-guide', 'bga-nick-modal', 'mobile-nick-modal', 'ext-guide-overlay', 'season-splash-overlay', 'usage-video-prompt',
                'notice-modal', 'ban-vote-modal', 'entry-modal-overlay'].some(id => document.getElementById(id));
            if (!busy && stillHere()) N.openGuide(key);
        }, 700);
    },

    // ========== 바로 가기 ==========
    go: async (action) => {
        const N = Boako.LeagueNudge;
        N.closeGuide();
        const mobile = N.isMobile();
        const openMatch = async (tab) => {
            if (mobile) await Boako.MobileShell.openMatch(); else await Boako.View.render('match');
            if (tab) setTimeout(() => { if (document.getElementById(tab)) Boako.Match.switchTab(tab); }, 300);
        };
        const openLeague = async (tab) => {
            if (mobile) await Boako.MobileShell.openLeague(); else await Boako.View.render('league');
            setTimeout(() => {
                if (document.getElementById('league-view-container') && Boako.League.State.currentTab !== tab) Boako.League.switchTab(tab);
            }, 100);
        };
        switch (action) {
            case 'ban': return Boako.Team.openBanVote();
            case 'entry': return Boako.Team.openEntryForm();
            case 'matchup': return openMatch('tab-entry');
            case 'match': return openMatch();
            case 'findTeam': return mobile ? Boako.MobileShell.openTeamList() : Boako.View.render('team_list');
            case 'kol': return openLeague('king_of_league');
            default: return openLeague(action);
        }
    },

    // ========== 설명 카드 ==========
    _tile: (i, cls = '', inner = '') => {
        const g = Boako.LeagueNudge.data?.pub.games[i];
        const face = g && g.game_logo_url
            ? `<img src="${Boako.Util.safeAttrUrl(Boako.Util.cdn(g.game_logo_url))}" alt="">`
            : `<i>${['🎲', '🃏', '♟️', '🧩', '🏰', '🚀', '🦜', '🌿', '🏘️', '🐸'][i % 10]}</i>`;
        return `<div class="lg-tile ${cls}" style="--i:${i}">${face}${inner}</div>`;
    },
    _range: (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join(''),
    _hearts: (n, lost = 0) => `<em class="lg-hearts">${Boako.LeagueNudge._range(7, i => `<b class="${i >= n ? 'off' : i >= n - lost ? 'lose' : ''}">♥</b>`)}</em>`,
    _bars: (rows) => `<div class="lg-bars">${rows.map(([name, val, h], i) => `<div class="${h > 100 ? 'top' : ''}" style="--i:${i}"><b>${val}</b><u style="height:${h}px"></u><span>${name}</span></div>`).join('')}</div>`,

    GUIDES: {
        grandprix: {
            name: '⚔️ 팀 대항전', oneLine: '시즌에 한 번, 팀마다 선수를 내보내 종목별로 겨루는 대회예요.', go: 'match', cta: '대항전 보기',
            scenes: [
                ['인기 게임 10개가 후보로 올라와요', '이번 시즌에 가장 많은 사람이 즐긴 게임들이에요.',
                    N => `<div class="lg-grid10">${N._range(10, i => N._tile(i, 'pop'))}</div>`],
                ['팀마다 하나씩 빼요. 이게 밴픽!', '팀장이 고르면 바로 확정, 팀장이 안 고르면 팀원 다수결이에요.',
                    N => `<div class="lg-grid10">${N._range(10, i => N._tile(i, [2, 4, 7].includes(i) ? 'ban' : '', [2, 4, 7].includes(i) ? '<s>BAN</s>' : ''))}</div>`],
                ['남은 종목에 나갈 선수를 정해요', '종목마다 한 명씩. 팀원 모두 한 번은 나가야 하고, 한 명이 몰아서 나가면 점수가 깎여요.',
                    N => `<div class="lg-entry">${[0, 1, 3].map((g, i) => `<div>${N._tile(g)}<span class="lg-chip" style="--i:${i}">🙋 팀원 ${'ABC'[i]}</span></div>`).join('')}</div>`],
                ['종목별로 겨루고 순위대로 LP를 받아요', '네 팀이 나온 종목이면 1등 4점, 2등 3점. 많이 모인 종목일수록 커져요.',
                    N => N._bars([['1등', '4 LP', 110], ['2등', '3 LP', 84], ['3등', '2 LP', 58], ['4등', '1 LP', 32]])]
            ]
        },
        bingo: {
            name: '🎲 팀 빙고 쟁탈전', oneLine: '칸에 걸린 게임을 팀원들이 플레이해 기록하면 그 칸이 우리 팀 땅이 돼요.', go: 'bingo', cta: '빙고판 보기',
            scenes: [
                ['25칸마다 게임이 하나씩 걸려 있어요', '모든 팀이 같은 판 하나를 두고 다퉈요.',
                    N => `<div class="lg-bingo">${N._range(25, i => `<div class="pop" style="--i:${i / 3}">${i + 1}</div>`)}</div>`],
                ['팀원들이 그 게임을 하고 기록해요', 'EASY 칸은 팀원 전원, NORMAL은 75%, HARD는 절반이 하면 돼요. 한가운데 칸은 전원!',
                    N => `<div class="lg-team">${N._range(4, i => `<div style="--i:${i}">🧑<b class="${i < 3 ? 'ok' : ''}">${i < 3 ? '✓' : '…'}</b></div>`)}<p>NORMAL 칸 · 4명 중 3명이면 성공</p></div>`],
                ['먼저 채운 팀이 칸을 차지해요', '조건을 가장 먼저 채운 팀이 주인이에요. 칸마다 1 LP를 받아요.',
                    N => `<div class="lg-race"><div class="win"><span>🟣 우리 팀</span><u></u></div><div><span>⚪ 다른 팀</span><u></u></div><strong>🚩 점령!</strong></div>`],
                ['다섯 칸을 이으면 보너스', '가로, 세로, 대각선 한 줄마다 참가 팀 수만큼 LP를 더 받아요.',
                    N => `<div class="lg-bingo">${N._range(25, i => `<div class="${i % 6 === 0 ? 'mine' : ''}" style="--i:${i / 6}">${i % 6 === 0 ? '🚩' : ''}</div>`)}</div>`]
            ]
        },
        challenge: {
            name: '🔥 드루와! 챌린지', oneLine: '다른 팀에 도전장을 던져 4명 대 4명으로 붙는 팀 결투예요.', go: 'challenge', cta: '챌린지 광장 가기',
            scenes: [
                ['팀장이 도전장을 던져요', '도전권 1개를 쓰고 원하는 게임을 3개까지, 가능한 날짜와 함께 적어요.',
                    N => `<div class="lg-letter"><span>🎫</span><i>→</i><b>💌<small>도전장</small></b></div>`],
                ['다른 팀이 "드루와!" 하고 받아요', '받는 팀이 도전권을 걸면 "묻고 더블로 가!" 보상이 두 배가 돼요.',
                    N => `<div class="lg-vs"><div>🟣<span>도전팀</span></div><strong>VS</strong><div>🟠<span>응전팀</span></div><p>묻고 더블로 가! ×2</p></div>`],
                ['4명씩 나와 이긴 쪽이 계속 싸워요', '승자연전이에요. 이긴 선수가 남아 다음 상대를 맞아요.',
                    N => `<div class="lg-line"><div>${N._range(4, () => '<b>🟣</b>')}</div><em>⚔️</em><div class="ko">${N._range(4, i => `<b style="--i:${i}">🟠</b>`)}</div></div>`],
                ['오래 이길수록 LP가 커져요', '4연승 올킬이 가장 커요. 자세한 점수는 챌린지 화면의 규칙 버튼에 있어요.',
                    N => N._bars([['1승', '🏆', 30], ['2연승', '🏆', 48], ['3연승', '🏆', 76], ['올킬', '👑', 112]])]
            ]
        },
        champion: {
            name: '👑 챔피언', oneLine: '인기 게임마다 RP를 가장 많이 모은 사람이 챔피언이 되고, 그 팀이 LP를 받아요.', go: 'champion', cta: '챔피언 순위 보기',
            scenes: [
                ['시즌 인기 게임 10개를 뽑아요', '많은 사람이 즐긴 게임일수록 순위가 높아요.',
                    N => `<div class="lg-grid10">${N._range(10, i => N._tile(i, 'pop', `<small>${i + 1}</small>`))}</div>`],
                ['게임마다 RP 1등이 챔피언!', '그 게임을 하고 기록을 남기면 RP가 쌓여요.',
                    N => N._bars([['나', '👑', 112], ['2위', 'RP', 80], ['3위', 'RP', 56]])],
                ['챔피언의 팀이 1 LP를 받아요', '여러 게임에서 챔피언이 나오면 그만큼 다 받아요.',
                    N => `<div class="lg-letter"><span>👑</span><i>→</i><b>🛡️<small>우리 팀 +1 LP</small></b></div>`],
                ['시즌이 끝날 때 확정돼요', '그 전까지는 언제든 뒤집힐 수 있어요. 자신 있는 게임 하나를 노려 보세요.',
                    N => `<div class="lg-swap"><div>👑 지금 1위</div><div>🔥 나</div></div>`]
            ]
        },
        kol: {
            name: '🏅 킹 오브 리그', oneLine: '팀 전원이 같은 게임을 기록하면 다른 팀을 공격해요. 하트를 지킬수록 LP를 많이 받아요.', go: 'kol', cta: '아레나 보기',
            scenes: [
                ['모든 팀이 하트 7개로 시작해요', '하트가 많이 남을수록 유리해요.',
                    N => `<div class="lg-kol"><div>🟣<span>우리 팀</span>${N._hearts(7)}</div><div>🟠<span>다른 팀</span>${N._hearts(7)}</div></div>`],
                ['팀 전원이 같은 게임을 하면 공격!', '그 게임을 아직 다 못 한 팀들의 하트가 깎여요. 2명 이상인 팀부터 공격할 수 있어요.',
                    N => `<div class="lg-kol shot"><div>🟣<span>전원 기록 ✓</span>${N._hearts(7)}</div><i>💥</i><div>🟠<span>아직 못 함</span>${N._hearts(7, 1)}</div></div>`],
                ['맞았어도 되찾을 수 있어요', '나를 때린 그 게임을 우리 팀도 전원 기록하면 잃은 하트가 돌아와요.',
                    N => `<div class="lg-kol heal"><div>🟣<span>우리도 전원 기록 ✓</span>${N._hearts(7, 1)}</div></div>`],
                ['30일마다 남은 하트만큼 LP를 나눠요', '하트가 많은 팀이 더 큰 몫을 가져가요.',
                    N => N._bars([['♥ 7', '많이', 112], ['♥ 5', '', 80], ['♥ 2', '조금', 34]])]
            ]
        }
    },

    openGuide: (key) => {
        const N = Boako.LeagueNudge;
        const g = N.GUIDES[key];
        if (!g) return;
        N.closeGuide();
        N._injectStyle();
        N._write(localStorage, N.SEEN_KEY, { ...(N._read(localStorage, N.SEEN_KEY) || {}), [key]: 1 });

        // 지금 할 일이 있으면 설명을 다 본 사람이 바로 그 동작을 하게 한다
        const m = key === 'grandprix' ? N.matchState() : null;
        const cta = m && m.action ? m : { action: g.go, cta: g.cta };

        const el = document.createElement('div');
        el.id = 'ln-guide';
        el.setAttribute('data-no-motion', '');
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', g.name + ' 진행 방식');
        el.innerHTML = `
            <div class="lg-card">
                <div class="lg-prog">${g.scenes.map(() => '<span><i></i></span>').join('')}</div>
                <div class="lg-head"><strong>${g.name}</strong><button type="button" data-a="close" aria-label="닫기">✕</button></div>
                <div class="lg-stage" aria-hidden="true"></div>
                <div class="lg-cap" aria-live="polite"><h3></h3><p></p></div>
                <div class="lg-ctl">
                    <button type="button" data-a="prev" aria-label="이전 장면">‹</button>
                    <button type="button" data-a="pause"></button>
                    <button type="button" data-a="next" aria-label="다음 장면">›</button>
                    <button type="button" class="lg-cta" data-a="go">${cta.cta}</button>
                </div>
            </div>`;
        document.body.appendChild(el);

        let idx = 0, paused = false, ended = false;
        const manual = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const pauseBtn = el.querySelector('[data-a="pause"]');
        const syncPause = () => {
            el.classList.toggle('paused', paused);
            pauseBtn.textContent = ended ? '↻' : paused ? '▶' : '❚❚';
            pauseBtn.setAttribute('aria-label', ended ? '처음부터 다시 보기' : paused ? '이어서 보기' : '잠시 멈춤');
        };
        const show = (i) => {
            idx = i; ended = false; paused = false;
            const [title, text, scene] = g.scenes[i];
            el.querySelector('.lg-stage').innerHTML = scene(N);
            el.querySelector('.lg-cap h3').textContent = title;
            el.querySelector('.lg-cap p').textContent = text;
            el.querySelectorAll('.lg-prog span').forEach((s, n) => {
                s.className = n < i ? 'done' : '';
                if (n === i) { void s.offsetWidth; s.className = manual ? 'done' : 'now'; }
            });
            el.querySelector('[data-a="prev"]').disabled = i === 0;
            el.querySelector('[data-a="next"]').disabled = i === g.scenes.length - 1;
            syncPause();
        };
        if (manual) pauseBtn.style.display = 'none';

        el.addEventListener('animationend', (e) => {
            if (!e.target.closest('.lg-prog')) return;
            if (idx < g.scenes.length - 1) show(idx + 1); else { ended = true; syncPause(); }
        });
        el.addEventListener('click', (e) => {
            if (e.target === el) return N.closeGuide();
            const a = e.target.closest('[data-a]')?.dataset.a;
            if (a === 'close') N.closeGuide();
            else if (a === 'prev' && idx > 0) show(idx - 1);
            else if (a === 'next' && idx < g.scenes.length - 1) show(idx + 1);
            else if (a === 'pause') { if (ended) show(0); else { paused = !paused; syncPause(); } }
            else if (a === 'go') N.go(cta.action);
        });
        N._onKey = (e) => {
            if (e.key === 'Escape') N.closeGuide();
            else if (e.key === 'ArrowRight' && idx < g.scenes.length - 1) show(idx + 1);
            else if (e.key === 'ArrowLeft' && idx > 0) show(idx - 1);
        };
        document.addEventListener('keydown', N._onKey);
        N._returnFocus = document.activeElement;
        show(0);
        el.querySelector('.lg-cta').focus({ preventScroll: true });
    },

    closeGuide: () => {
        const N = Boako.LeagueNudge;
        const el = document.getElementById('ln-guide');
        if (!el) return;
        el.remove();
        document.removeEventListener('keydown', N._onKey);
        if (N._returnFocus && N._returnFocus.isConnected) N._returnFocus.focus({ preventScroll: true });
    },

    _injectStyle: () => {
        if (document.getElementById('league-nudge-style')) return;
        const s = document.createElement('style');
        s.id = 'league-nudge-style';
        s.textContent = `
.ln-pill { display:inline-block; margin-left:6px; padding:3px 8px; border-radius:999px; font-size:11px; font-weight:900; line-height:1.3; white-space:nowrap; vertical-align:middle; }
.ln-dot { width:8px; height:8px; padding:0; }
/* PC 메뉴·탭: 글자 위에 얹어서 메뉴 폭을 차지하지 않게 한다 */
.menu-item:has(> .ln-pill), #tab-challenge { position:relative; }
.menu-item > .ln-pill, #tab-challenge > .ln-pill { position:absolute; top:-5px; left:calc(100% - 22px); margin:0; padding:1px 6px; font-size:10px; line-height:14px; }
#tab-challenge > .ln-pill { left:auto; right:0; }
.menu-item > .ln-dot { top:7px; left:calc(100% + 3px); padding:0; }
.ln-calm { background:#f1f5f9; color:#475569; }
.ln-live { background:#ede9fe; color:#5b21b6; }
.ln-live.ln-dot { background:#7c3aed; }
.ln-hot { background:#e11d48; color:#fff; animation:lnPulse 1.8s ease-in-out infinite; }
@keyframes lnPulse { 0%,100% { box-shadow:0 0 0 0 rgba(225,29,72,.45); } 50% { box-shadow:0 0 0 5px rgba(225,29,72,0); } }

#ln-strip { margin-top:20px; margin-bottom:-10px; }
#ln-strip.ln-m { margin:12px 16px 0; }
/* 리그 콘텐츠를 이미 보고 있으면 그리로 오라는 띠는 숨긴다 */
#ln-strip:has(.ln-box:not(.ln-urgent)):has(~ * #league-view-container), #ln-strip:has(.ln-box:not(.ln-urgent)):has(~ #mobile-content-area #league-view-container) { display:none; }
.ln-box { position:relative; display:flex; align-items:center; gap:14px; padding:14px 48px 14px 18px; background:#fff; border:1px solid #ddd6fe; border-radius:14px; }
.ln-box.ln-urgent { background:#fff1f2; border-color:#fda4af; }
.ln-ico { font-size:28px; line-height:1; flex-shrink:0; }
.ln-txt { flex:1; min-width:0; line-height:1.45; }
.ln-txt strong { display:block; font-size:16px; font-weight:900; color:#1e293b; }
.ln-txt span { font-size:13px; font-weight:600; color:#475569; }
.ln-btns { display:flex; gap:8px; flex-shrink:0; }
.ln-btns button { padding:10px 16px; border-radius:10px; font-size:14px; font-weight:800; white-space:nowrap; cursor:pointer; }
.ln-how { background:#fff; color:#475569; border:1px solid #cbd5e1; }
.ln-go { background:#7c3aed; color:#fff; }
.ln-urgent .ln-go { background:#e11d48; }
.ln-x { position:absolute; top:50%; right:8px; transform:translateY(-50%); width:32px; height:32px; font-size:14px; color:#64748b; cursor:pointer; }
.ln-m .ln-box { flex-wrap:wrap; gap:10px 12px; padding:14px; }
.ln-m .ln-txt { padding-right:24px; }
.ln-m .ln-txt strong { font-size:15px; }
.ln-m .ln-btns { width:100%; }
.ln-m .ln-btns button { flex:1; padding:12px 8px; }
.ln-m .ln-x { top:6px; right:4px; transform:none; }

#ln-howto { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; padding:12px 16px; background:#f5f3ff; border-radius:12px; font-size:13px; font-weight:700; color:#4c1d95; line-height:1.5; }
#ln-howto span { flex:1 1 220px; }
#ln-howto button { background:#fff; border:1px solid #c4b5fd; color:#5b21b6; font-size:13px; font-weight:800; padding:8px 14px; border-radius:10px; white-space:nowrap; cursor:pointer; }
#ln-howto:has(+ #league-view-container) { margin:24px 24px 0; }
.ln-box button:focus-visible, #ln-howto button:focus-visible, #ln-guide button:focus-visible { outline:3px solid #a78bfa; outline-offset:2px; }

#ln-guide { position:fixed; inset:0; z-index:99980; display:flex; align-items:center; justify-content:center; padding:16px; background:rgba(15,23,42,.62); font-family:'Noto Sans KR',sans-serif; word-break:keep-all; }
.lg-card { width:min(440px,100%); max-height:100%; overflow-y:auto; background:#fff; border-radius:20px; padding:14px 18px 18px; }
.lg-prog { display:flex; gap:5px; }
.lg-prog span { flex:1; height:4px; border-radius:4px; background:#e2e8f0; overflow:hidden; }
.lg-prog i { display:block; height:100%; width:0; background:#7c3aed; }
.lg-prog .done i { width:100%; }
.lg-prog .now i { animation:lgFill 6s linear forwards; }
@keyframes lgFill { to { width:100%; } }
.lg-head { display:flex; align-items:center; justify-content:space-between; padding:8px 0; font-size:15px; font-weight:900; color:#1e293b; }
.lg-head button { width:36px; height:36px; margin-right:-8px; color:#64748b; font-size:15px; cursor:pointer; }
.lg-stage { position:relative; height:230px; border-radius:14px; background:#1e1b4b; color:#fff; display:flex; align-items:center; justify-content:center; overflow:hidden; }
.lg-cap { min-height:104px; padding:16px 2px 8px; }
.lg-cap h3 { font-size:19px; font-weight:900; color:#1e293b; line-height:1.35; margin-bottom:6px; }
.lg-cap p { font-size:14px; font-weight:500; color:#475569; line-height:1.6; }
.lg-ctl { display:flex; gap:8px; }
.lg-ctl button { width:44px; height:46px; flex-shrink:0; border-radius:12px; background:#f1f5f9; color:#334155; font-size:16px; font-weight:900; cursor:pointer; }
.lg-ctl button:disabled { opacity:.35; cursor:default; }
.lg-ctl .lg-cta { flex:1; width:auto; background:#7c3aed; color:#fff; font-size:15px; }
#ln-guide.paused * { animation-play-state:paused !important; }

@keyframes lgPop { from { opacity:0; transform:scale(.4); } }
@keyframes lgUp { from { opacity:0; transform:translateY(24px); } }
.lg-stage .pop { animation:lgPop .35s ease-out backwards; animation-delay:calc(var(--i) * .12s + .2s); }
.lg-tile { position:relative; width:58px; height:58px; background:#fff; border-radius:12px; display:flex; align-items:center; justify-content:center; }
.lg-tile img { width:100%; height:100%; padding:5px; object-fit:contain; }
.lg-tile i { font-size:28px; font-style:normal; }
.lg-tile small { position:absolute; top:-5px; left:-5px; min-width:20px; height:20px; border-radius:10px; background:#fbbf24; color:#1e1b4b; font-size:11px; font-weight:900; display:flex; align-items:center; justify-content:center; }
.lg-grid10 { display:grid; grid-template-columns:repeat(5,58px); gap:14px 10px; }
.lg-tile.ban { animation:lgGray .3s 1s both; animation-delay:calc(.8s + var(--i) * .22s); }
@keyframes lgGray { to { background:#94a3b8; } }
.lg-tile s { position:absolute; padding:2px 6px; border-radius:5px; background:#e11d48; color:#fff; font-size:14px; font-weight:900; text-decoration:none; rotate:-14deg; animation:lgStamp .3s ease-out backwards; animation-delay:calc(.8s + var(--i) * .22s); }
@keyframes lgStamp { from { opacity:0; transform:scale(2.6); } }
.lg-entry { display:flex; gap:22px; }
.lg-entry > div { display:flex; flex-direction:column; align-items:center; gap:14px; }
.lg-chip { padding:6px 10px; border-radius:999px; background:#34d399; color:#064e3b; font-size:13px; font-weight:900; animation:lgUp .4s ease-out backwards; animation-delay:calc(var(--i) * .7s + .5s); }
.lg-bars { display:flex; align-items:flex-end; gap:18px; }
.lg-bars > div { display:flex; flex-direction:column; align-items:center; gap:6px; font-size:13px; font-weight:800; }
.lg-bars b { min-height:20px; animation:lgPop .3s ease-out backwards; animation-delay:calc(var(--i) * .3s + .8s); }
.lg-bars u { width:50px; border-radius:8px 8px 0 0; background:#8b5cf6; transform-origin:bottom; animation:lgGrow .5s ease-out backwards; animation-delay:calc(var(--i) * .3s + .3s); }
.lg-bars .top u { background:#fbbf24; }
@keyframes lgGrow { from { transform:scaleY(0); } }
.lg-bingo { display:grid; grid-template-columns:repeat(5,36px); gap:5px; }
.lg-bingo div { height:36px; border-radius:7px; background:#312e81; color:#c7d2fe; font-size:13px; font-weight:800; display:flex; align-items:center; justify-content:center; }
.lg-bingo .mine { background:#fbbf24; animation:lgPop .35s ease-out backwards; animation-delay:calc(var(--i) * .5s + .3s); }
.lg-team { display:flex; flex-wrap:wrap; justify-content:center; gap:14px; width:320px; }
.lg-team div { position:relative; width:58px; height:58px; border-radius:50%; background:#312e81; display:flex; align-items:center; justify-content:center; font-size:30px; }
.lg-team b { position:absolute; right:-5px; bottom:-3px; width:24px; height:24px; border-radius:50%; background:#64748b; font-size:13px; display:flex; align-items:center; justify-content:center; }
.lg-team b.ok { background:#10b981; animation:lgPop .3s ease-out backwards; animation-delay:calc(var(--i, 0) * .7s + .5s); }
.lg-team div:nth-child(2) b.ok { animation-delay:1.2s; } .lg-team div:nth-child(3) b.ok { animation-delay:1.9s; }
.lg-team p { width:100%; text-align:center; font-size:14px; font-weight:800; color:#a7f3d0; animation:lgUp .4s 2.4s ease-out backwards; }
.lg-race { width:300px; display:flex; flex-direction:column; gap:14px; font-size:14px; font-weight:800; }
.lg-race u { display:block; height:16px; margin-top:6px; border-radius:8px; width:62%; background:#64748b; transform-origin:left; animation:lgRun 2.4s .3s linear backwards; }
.lg-race .win u { width:100%; background:#a78bfa; animation-duration:2.2s; }
@keyframes lgRun { from { transform:scaleX(0); } }
.lg-race strong { align-self:center; font-size:22px; color:#fbbf24; animation:lgStamp .35s 2.6s ease-out backwards; }
.lg-letter { display:flex; align-items:center; gap:22px; font-size:52px; }
.lg-letter i { font-size:30px; font-style:normal; animation:lgUp .3s .9s backwards; }
.lg-letter span { animation:lgPop .35s .3s ease-out backwards; }
.lg-letter b { display:flex; flex-direction:column; align-items:center; font-size:62px; line-height:1.15; animation:lgStamp .4s 1.4s ease-out backwards; }
.lg-letter small { font-size:15px; font-weight:900; color:#fde68a; margin-top:6px; }
.lg-vs { display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:8px 26px; font-size:52px; line-height:1.2; text-align:center; }
.lg-vs span { display:block; font-size:14px; font-weight:800; }
.lg-vs div { animation:lgPop .35s .3s backwards; } .lg-vs strong + div { animation-delay:1s; }
.lg-vs strong { font-size:26px; font-weight:900; color:#fda4af; }
.lg-vs p { grid-column:1/-1; justify-self:center; padding:6px 14px; border-radius:10px; background:#fbbf24; color:#1e1b4b; font-size:16px; font-weight:900; animation:lgStamp .35s 2.2s ease-out backwards; }
.lg-line { display:flex; align-items:center; gap:14px; font-size:25px; }
.lg-line em { font-style:normal; font-size:30px; }
.lg-line > div { display:flex; gap:4px; }
.lg-line .ko b { animation:lgKo .5s ease-in forwards; animation-delay:calc(var(--i) * 1s + .8s); }
.lg-line .ko b:nth-child(4) { animation:none; }
@keyframes lgKo { to { opacity:.15; transform:translateY(26px) rotate(80deg); } }
.lg-swap { display:flex; flex-direction:column; gap:12px; font-size:17px; font-weight:900; }
.lg-swap div { width:220px; height:52px; border-radius:12px; background:#312e81; display:flex; align-items:center; justify-content:center; animation:lgDown .6s 1.6s ease-in-out forwards; }
.lg-swap div + div { background:#fbbf24; color:#1e1b4b; animation-name:lgRise; }
@keyframes lgDown { to { transform:translateY(64px); } }
@keyframes lgRise { to { transform:translateY(-64px); } }
.lg-kol { display:flex; align-items:center; gap:20px; }
.lg-kol > div { display:flex; flex-direction:column; align-items:center; gap:8px; font-size:48px; line-height:1.1; }
.lg-kol span { font-size:14px; font-weight:800; }
.lg-hearts { display:flex; gap:2px; font-style:normal; font-size:18px; color:#fb7185; }
.lg-hearts b.off { color:#475569; }
.lg-kol > i { font-size:34px; font-style:normal; animation:lgShot .9s .8s ease-in both; }
@keyframes lgShot { 0% { opacity:0; transform:translateX(-90px) scale(.5); } 20% { opacity:1; } 100% { opacity:1; transform:translateX(0) scale(1.2); } }
.shot .lose { animation:lgLose .4s 1.8s forwards; }
@keyframes lgLose { 50% { transform:scale(1.8); } to { color:#475569; } }
.heal .lg-hearts { font-size:30px; }
.heal .lose { animation:lgHeal .8s 1.2s backwards; }
@keyframes lgHeal { 0% { color:#475569; } 60% { transform:scale(1.8); color:#34d399; } }
@media (max-width:420px) {
  .lg-grid10 { grid-template-columns:repeat(5,50px); gap:12px 7px; } .lg-grid10 .lg-tile { width:50px; height:50px; }
  .lg-hearts { font-size:14px; } .lg-kol { gap:12px; } .lg-line { font-size:21px; gap:10px; }
}
@media (prefers-reduced-motion: reduce) { .ln-hot, #ln-guide * { animation-duration:.01s !important; animation-delay:0s !important; animation-iteration-count:1 !important; } }
`;
        document.head.appendChild(s);
    }
};

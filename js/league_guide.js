/**
 * [LEAGUE GUIDE] 리그 콘텐츠 설명 카드의 장면 (PC / 모바일 공용)
 * 카드 틀(재생 막대, 버튼)은 league_nudge.js 에 있고, 여기에는 장면 내용만 둔다.
 *
 * 장면은 실제 화면(밴 투표소, 작전판, 빙고판, 챌린지 카드, 챔피언 표, 아레나)의 마크업과 색을 그대로 줄여 쓴다.
 * 그래서 match.js / team.js / league.js 의 화면 모양을 바꾸면 여기 장면도 같이 맞춰야 한다.
 * 게임·팀·시즌 로고는 실제 데이터를 쓰고, 점수와 점령 상황은 예시다 (카드에 "예시 화면"이라고 표시됨).
 *
 * 장면은 360x270 기준으로 그리고 카드 폭에 맞춰 통째로 확대·축소한다.
 * --d 는 그 움직임이 시작되는 시각(초)이다. 한 장면은 6초.
 *
 * 소리는 시간표를 따로 두지 않고, 움직임이 실제로 시작되는 순간(animationstart)에 맞춰 낸다.
 * 특별한 소리가 필요한 요소에는 data-sfx="사이트 공용 sfx 이름"을 붙인다 (util.js 의 window.sfx).
 */
Object.assign(Boako.LeagueNudge, {
    _ETC: 'https://qrredwrxdnvqwdxzanba.supabase.co/storage/v1/object/public/teams/etc/',
    _SAMPLE_GAMES: ['아크 노바', '버건디의 성', '테라포밍 마스', '스플렌더', 'P.I.', '하모니즈', '럭키 넘버스', '윙스팬', '웰컴 투', '모죠'],

    // ---------- 장면 재료 ----------
    _img: (url, cls) => url
        ? `<img src="${Boako.Util.safeAttrUrl(Boako.Util.cdn(url))}" alt="" class="object-contain ${cls}">`
        : `<span class="flex items-center justify-center text-2xl ${cls}">🎲</span>`,
    _game: (i) => {
        const N = Boako.LeagueNudge;
        const g = N.data?.pub.games[i];
        return { name: Boako.Util.escapeHtml(g?.game_name || N._SAMPLE_GAMES[i]), logo: g?.game_logo_url };
    },
    // 0 = 우리 팀(소속이 없으면 첫 번째 팀 로고로 보여준다), 1·2 = 다른 팀
    _team: (i) => {
        const N = Boako.LeagueNudge;
        const all = N.data?.pub.teams || [];
        const mine = Boako.state?.team?.info || all[0];
        const t = i === 0 ? mine : all.filter(x => x.id !== mine?.id)[i - 1];
        return { name: i === 0 ? '우리 팀' : Boako.Util.escapeHtml(t?.team_name || `상대 팀 ${i}`), logo: t?.logo_url || N._ETC + 'challenge%20(1).png' };
    },
    _range: (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join(''),
    _tap: (d) => `<span class="lx-tap" style="--d:${d}s"><svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 2l14 11-6.5 1L16 21l-3 1.3-3.3-7L5 19z" fill="#0f172a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></span>`,
    _swap: (a, b, d, sfx = '') => `<span class="lx-swap" style="--d:${d}s"><span class="lx-out">${a}</span><span class="lx-in" data-sfx="${sfx}">${b}</span></span>`,
    _win: (head, title, body) => `
        <div class="absolute inset-0 flex flex-col bg-slate-50">
            <div class="${head} text-white px-4 h-9 shrink-0 flex items-center justify-between font-black text-sm"><span>${title}</span></div>
            <div class="flex-1 min-h-0 p-3 flex flex-col justify-center gap-2">${body}</div>
        </div>`,
    _page: (icon, title, body) => {
        const N = Boako.LeagueNudge;
        return `
        <div class="absolute inset-0 flex flex-col bg-white">
            <div class="h-10 px-4 shrink-0 flex items-center gap-2 border-b border-slate-200 font-black text-sm text-slate-800">${N._img(N._ETC + icon, 'w-12 h-8')}<span>${title}</span></div>
            <div class="flex-1 min-h-0 p-3 flex flex-col justify-center gap-2">${body}</div>
        </div>`;
    },

    // 대항전 밴 투표소의 종목 카드
    _banCard: (i, { big = false, banAt = null, tapAt = null, inAt = null } = {}) => {
        const N = Boako.LeagueNudge, g = N._game(i);
        const stamp = banAt === null ? '' : `
            <div class="lx-in absolute inset-0 z-10 rounded-xl border-2 border-red-600 bg-slate-200/80 flex items-center justify-center" style="--d:${banAt}s">
                <span data-sfx="hit" class="lx-stamp text-red-600 font-black border-red-600 bg-white/70 ${big ? 'text-lg border-4 px-1.5' : 'text-[10px] border-2 px-0.5'}" style="--d:${banAt + .1}s;transform:rotate(-15deg)">BANNED</span>
            </div>`;
        return `
            <div class="${inAt === null ? '' : 'lx-pop'} relative bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col" style="--d:${inAt}s">
                <div class="aspect-square bg-slate-100 rounded-t-xl flex items-center justify-center p-1.5">${N._img(g.logo, 'w-full h-full')}</div>
                <div class="px-1 py-1 text-center font-black text-slate-800 truncate ${big ? 'text-xs' : 'text-[9px]'}">${g.name}</div>
                ${big ? `<div class="relative mx-1.5 mb-1.5 py-1.5 rounded-lg bg-slate-800 text-yellow-400 text-[9px] font-black text-center whitespace-nowrap">👑 이 종목 밴하기${tapAt === null ? '' : N._tap(tapAt)}</div>` : ''}
                ${stamp}
            </div>`;
    },

    // 빙고판의 칸. ownAt = [팀 번호, 점령 시각], winAt = 완성 라인으로 바뀌는 시각
    _cell: (i, { h = 44, name = false, ownAt = null, winAt = null, tapAt = null, inAt = null } = {}) => {
        const N = Boako.LeagueNudge;
        const c = N.data?.pub.bingo.find(x => x.coordinate_id === i + 1) || {};
        const lv = i === 12 ? 'CENTER' : [6, 8, 15, 17, 19, 20, 21, 22, 23, 24].includes(i) ? 'EASY' : [10, 11, 13, 14].includes(i) ? 'HARD' : 'NORMAL';
        const chip = { EASY: 'bg-emerald-500/90', NORMAL: 'bg-blue-500/90', HARD: 'bg-rose-500/90', CENTER: 'bg-gradient-to-r from-orange-500 to-red-500' }[lv];
        const small = h < 60;
        const owner = ownAt && N._team(ownAt[0]);
        const own = ownAt ? `<div class="lx-pop absolute inset-0 rounded-xl border flex items-center justify-center ${ownAt[0] === 0 ? 'bg-gradient-to-br from-violet-100 to-indigo-100 border-violet-400' : 'bg-slate-300 border-slate-400'}" style="--d:${ownAt[1]}s">${N._img(owner.logo, small ? 'w-8 h-8' : 'w-12 h-12 mb-3')}</div>` : '';
        const win = winAt === null ? '' : `<div data-sfx="playBingo" class="lx-in absolute inset-0 rounded-xl border-2 border-violet-300 bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center" style="--d:${winAt}s">${N._img(owner.logo, 'w-8 h-8')}<span class="absolute top-0 left-1 text-[11px]">👑</span></div>`;
        return `
            <div class="${inAt === null ? '' : 'lx-pop'} relative rounded-xl border bg-slate-50 ${lv === 'CENTER' ? 'border-orange-500' : 'border-slate-200'}" style="height:${h}px;--d:${inAt}s">
                <div class="absolute inset-0 flex items-center justify-center ${name ? 'pb-4' : ''}">${N._img(c.game_logo_url, small ? 'w-9 h-8' : 'w-16 h-12')}</div>
                ${own}${win}
                <span class="absolute top-0.5 right-0.5 z-10 ${chip} text-white font-black rounded px-1 ${small ? 'text-[6px] leading-[9px]' : 'text-[8px] leading-3'}">${lv === 'CENTER' ? '🔥' : ''}${lv}</span>
                ${name ? `<span class="absolute bottom-1 inset-x-1 z-10 bg-white/90 border border-slate-200 rounded-sm text-[9px] font-black text-slate-800 text-center truncate">${Boako.Util.escapeHtml(c.game_name || '게임')}</span>` : ''}
                ${tapAt === null ? '' : N._tap(tapAt)}
            </div>`;
    },

    // 드루와 광장의 도전장 카드
    _duel: (accept) => {
        const N = Boako.LeagueNudge, A = N._team(0), B = N._team(1);
        const token = N._img(N._ETC + 'challengetoken.png', 'w-3.5 h-3.5 inline-block align-middle');
        const open = `<div class="w-20 h-20 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-2xl flex flex-col items-center justify-center text-white shadow-md"><span class="text-2xl">⚔️</span><span class="text-[9px] font-black tracking-widest">OPEN</span></div>`;
        const dbl = `<div class="w-20 h-20 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl flex items-center justify-center p-1.5 relative overflow-hidden shadow-lg">${N._img(N._game(3).logo, 'w-14 h-14 bg-white rounded-xl p-1')}<span class="absolute bottom-0 inset-x-0 bg-amber-900 text-white text-[9px] font-black text-center">더블 배팅!</span></div>`;
        return `
            <div class="${accept ? '' : 'lx-pop'} rounded-3xl border border-slate-200 bg-white shadow-sm p-3 flex gap-3 items-center" style="--d:1.7s">
                <div class="shrink-0">${accept ? N._swap(open, dbl, 2.6, 'doubleCall') : open}</div>
                <div class="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div class="flex items-center gap-1 text-[9px] font-black">
                        ${accept ? N._swap('<b class="px-1.5 py-0.5 rounded bg-orange-50 text-orange-600 border border-orange-200">⚔️ 대기 중</b>', `<b class="px-1.5 py-0.5 rounded bg-orange-50 text-orange-600 border border-orange-200">응전팀 ${token}</b>`, 2.6) : '<b class="px-1.5 py-0.5 rounded bg-orange-50 text-orange-600 border border-orange-200">⚔️ 대기 중</b>'}
                        <b class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-600 border border-amber-200">도전팀 ${token}</b>
                    </div>
                    <div class="text-[9px] font-black text-slate-500">🎯 대항 제안 종목 후보</div>
                    <div class="flex gap-1">${[3, 7, 9].map((g, i) => `<span class="${accept ? '' : 'lx-pop'} px-1.5 py-1 rounded-lg bg-violet-50 text-violet-700 border border-violet-200 text-[10px] font-black whitespace-nowrap" style="--d:${2.3 + i * .35}s">${N._game(g).name}</span>`).join('')}</div>
                    <div class="flex gap-1">${['토 21:00', '일 20:00'].map((t, i) => `<span class="${accept ? '' : 'lx-pop'} px-1.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black whitespace-nowrap" style="--d:${3.6 + i * .35}s">🕒 ${t}</span>`).join('')}</div>
                    <div class="pt-1.5 border-t border-slate-100 text-xs font-black truncate"><span class="text-violet-600">${A.name}</span> ${accept ? `<i class="text-rose-500 text-[10px]">VS</i> <span class="text-slate-800">${B.name}</span>` : '<span class="text-slate-500">의 도전장</span>'}</div>
                </div>
            </div>`;
    },
    _fighter: (team, n, state) => `
        <div class="flex items-center justify-between px-2 h-10 border rounded-xl shadow-sm ${state.box}" style="${state.style || ''}">
            <span class="flex flex-col leading-none"><b class="text-[7px] text-slate-400">ENTRY</b><b class="text-xs text-slate-500">0${n}</b></span>
            <b class="text-[11px] text-slate-800">${team}</b>
            <span class="text-[9px] font-black min-w-[50px] text-center">${state.text}</span>
        </div>`,

    // 챔피언 표의 한 줄. right = 오른쪽 끝에 놓을 내용
    _champRow: (rank, game, plays, people, right, at) => `
        <div class="${at === null ? '' : 'lx-in'} flex items-center gap-2 px-2 h-11 rounded-xl border border-slate-200 bg-white" style="--d:${at}s">
            <span class="shrink-0 bg-violet-50 text-violet-600 border border-violet-100 px-1.5 py-0.5 rounded-lg text-[10px] font-black">TOP ${rank}</span>
            ${Boako.LeagueNudge._img(game.logo, 'w-8 h-8 shrink-0')}
            <div class="flex-1 min-w-0"><div class="font-black text-slate-800 text-xs truncate">${game.name}</div>${right ? '' : `<div class="text-[9px] font-bold whitespace-nowrap"><span class="text-violet-600">🔥 총 ${plays}회 플레이</span> <span class="text-blue-600">👥 ${people}명 참여</span></div>`}</div>
            ${right || ''}
        </div>`,
    _mvp: (name, team, rp) => {
        const N = Boako.LeagueNudge;
        return `<span class="flex items-center gap-1.5 shrink-0">${N._img(N._ETC + 'CHAMPION.png', 'w-7 h-7')}<b class="text-xs text-slate-900">${name}</b>${team ? N._img(team.logo, 'w-5 h-5') : ''}<b class="text-[11px] text-amber-600">${rp} RP</b></span>`;
    },

    // 킹 오브 리그 아레나. lost = 팀별로 잃는 하트 수, 효과는 fx
    _arena: ({ lost = [0, 0, 0], loseAt = 0, healAt = null, fx = '', log = '' }) => {
        const N = Boako.LeagueNudge;
        const pos = [[50, 21], [84, 62], [16, 62]];
        return `
            <div class="kol-arena-wrapper absolute inset-0" style="position:absolute;margin:0;padding:0;border-radius:0">
                <div class="absolute inset-x-0 top-0 ${log ? 'bottom-10' : 'bottom-0'}">
                    <div class="kol-arena-center" style="top:56%;width:96px;height:96px"><div class="kol-arena-center-ring"></div>${N._img(N.data?.pub.status.logo_url, 'kol-arena-center-logo')}</div>
                    ${pos.map(([x, y], t) => `
                        <div class="kol-token ${t === 0 ? 'kol-token-me' : ''}" style="left:${x}%;top:${y}%">
                            <div class="${lost[t] && healAt === null ? 'lx-shake' : ''} flex flex-col items-center gap-0.5" style="--d:${loseAt}s">
                                ${N._img(N._team(t).logo, 'kol-token-logo')}
                                <div class="kol-token-name" style="max-width:96px">${N._team(t).name}</div>
                                <div class="kol-token-hearts lx-hearts">${N._range(7, h => {
                                    const hit = h >= 7 - lost[t];
                                    return `<span class="${!hit ? '' : healAt === null ? 'lx-lose' : 'lx-heal'}" style="--d:${healAt === null ? loseAt : healAt}s">❤</span>`;
                                })}</div>
                            </div>
                        </div>`).join('')}
                    ${fx}
                </div>
                ${log ? `<div class="absolute inset-x-2 bottom-2 z-40">${log}</div>` : ''}
            </div>`;
    },
    _log: (cls, icon, text, at) => `<div class="lx-in flex items-center gap-2 px-3 py-2 rounded-xl border ${cls} text-[11px] font-bold text-slate-700" style="--d:${at}s"><span>${icon}</span><span class="truncate">${text}</span></div>`,

    // ---------- 소리 ----------
    _SCALE: [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51],
    _sceneSound: {
        _last: {}, _step: 0,
        byMotion: { lxRipple: 'click', lxStamp: 'hit', lxKo: 'hit', lxLose: 'hit', lxFly: 'enter', lxHeal: 'recovery' },
        reset() { this._step = 0; },
        // 요소가 움직이기 시작할 때마다 불린다. 하나씩 나타나는 것들은 음이 차례로 올라간다.
        play(e) {
            const N = Boako.LeagueNudge;
            const custom = e.target.dataset.sfx, name = custom || this.byMotion[e.animationName];
            const rising = !name && ['lxPop', 'lxIn', 'lxStep'].includes(e.animationName);
            if (!name && !rising) return;
            const key = name || 'note', now = performance.now();
            if (now - (this._last[key] || 0) < 60 || !window.sfx.ready()) return; // 같은 순간에 여럿이 움직이면 한 번만
            this._last[key] = now;
            if (name) window.sfx[name]();
            else window.sfx.note(N._SCALE[this._step++ % N._SCALE.length], .16, .07);
        }
    },
    // 잔잔한 배경음. 8분음표 한 칸마다 불린다.
    _BGM: [[130.81, 329.63, 392, 523.25], [110, 329.63, 440, 523.25], [87.31, 349.23, 440, 523.25], [98, 293.66, 392, 493.88]],
    _bgmTick: (n) => {
        const chord = Boako.LeagueNudge._BGM[Math.floor(n / 8) % 4], beat = n % 8;
        if (beat % 4 === 0) window.sfx.note(chord[0], .6, .07);
        window.sfx.note(chord[[1, 2, 3, 2, 1, 3, 2, 3][beat]], .3, .022, 'sine');
    },

    // ---------- 콘텐츠별 장면 : [제목, 설명, 그림] ----------
    GUIDES: {
        grandprix: {
            name: '⚔️ 팀 대항전', oneLine: '시즌에 한 번, 팀마다 선수를 내보내 종목별로 겨루는 대회예요.', go: 'match', cta: '대항전 보기',
            scenes: [
                ['인기 게임 10개가 후보로 올라와요', '이번 시즌에 가장 많은 사람이 즐긴 게임들이에요.',
                    N => N._win('bg-red-600', '🚫 대항전 밴(Ban) 투표소', `<div class="grid grid-cols-5 gap-2">${N._range(10, i => N._banCard(i, { inAt: .3 + i * .15 }))}</div>`)],
                ['팀마다 하나씩 빼요. 이게 밴픽!', '팀장이 고르면 바로 확정, 팀장이 안 고르면 팀원 다수결이에요.',
                    N => N._win('bg-red-600', '🚫 대항전 밴(Ban) 투표소', `<div class="grid grid-cols-3 gap-3">${N._banCard(3, { big: true })}${N._banCard(4, { big: true, tapAt: 1.8, banAt: 2.3 })}${N._banCard(5, { big: true })}</div>`)],
                ['남은 종목에 나갈 선수를 정해요', '종목마다 한 명씩. 팀원 모두 한 번은 나가야 하고, 한 명이 몰아서 나가면 점수가 깎여요.',
                    N => N._win('bg-gradient-to-r from-emerald-600 to-teal-700', '📝 엔트리 작전판', [0, 1, 3].map((g, i) => `
                        <div class="bg-white border border-slate-200 rounded-2xl p-1 pr-2.5 flex items-center gap-2.5 shadow-sm">
                            <div class="w-10 h-10 shrink-0 bg-slate-100 rounded-xl border border-slate-200 p-1">${N._img(N._game(g).logo, 'w-full h-full')}</div>
                            <div class="flex-1 min-w-0"><div class="font-black text-slate-800 text-sm truncate">${N._game(g).name}</div><div class="text-slate-500 text-[9px] font-bold">출전 선수를 할당하세요.</div></div>
                            <div class="relative w-28 px-2.5 py-2 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs font-bold flex justify-between">${N._swap('선수 선택', ['🙋 나', '팀원 A', '팀원 B'][i], 1.6 + i * 1.1)}<span>▾</span>${N._tap(1.5 + i * 1.1)}</div>
                        </div>`).join('') + `<div class="bg-emerald-600 text-white font-black text-xs py-1.5 rounded-xl text-center">💾 작전판 임시 저장하기</div>`)],
                ['종목별로 겨루고 순위대로 LP를 받아요', '세 팀이 나온 종목이면 1등 3점, 2등 2점, 3등 1점. 많이 모인 종목일수록 커져요.',
                    N => N._win('bg-slate-900', '🏆 대항전 순위', `
                        <div class="flex items-center gap-2 text-xs font-black text-slate-700">${N._img(N._game(0).logo, 'w-8 h-8')}${N._game(0).name} 경기 결과</div>
                        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">${N._range(3, i => `
                            <div class="lx-in flex items-center gap-3 px-3 h-12 ${i === 0 ? 'bg-yellow-50' : ''}" style="--d:${.4 + (2 - i) * .7}s">
                                <span class="text-2xl">${'🥇🥈🥉'.match(/./gu)[i]}</span>${N._img(N._team(i).logo, 'w-7 h-7')}<b class="flex-1 text-sm text-slate-800 truncate">${N._team(i).name}</b>
                                <span data-sfx="${i === 0 ? 'buy' : ''}" class="lx-pop bg-indigo-50 text-indigo-700 border border-indigo-100 px-2.5 py-1 rounded-xl font-black text-sm" style="--d:${.8 + (2 - i) * .7}s">🏆 ${3 - i} LP</span>
                            </div>`)}</div>`)]
            ]
        },
        bingo: {
            name: '🎲 팀 빙고 쟁탈전', oneLine: '칸에 걸린 게임을 팀원들이 플레이해 기록하면 그 칸이 우리 팀 땅이 돼요.', go: 'bingo', cta: '빙고판 보기',
            scenes: [
                ['25칸마다 게임이 하나씩 걸려 있어요', '모든 팀이 같은 판 하나를 두고 다퉈요.',
                    N => `<div class="absolute inset-0 bg-white p-3 grid grid-cols-5 gap-1.5 content-center">${N._range(25, i => N._cell(i, { inAt: .2 + i * .06 }))}</div>`],
                ['팀원들이 그 게임을 하고 기록해요', 'EASY 칸은 팀원 전원, NORMAL은 75%, HARD는 절반이 하면 돼요. 한가운데 칸은 전원!',
                    N => N._page('teambingo.png', '팀 빙고 쟁탈전', `
                        <div class="flex items-center gap-4">
                            <div class="w-32 shrink-0">${N._cell(5, { h: 120, name: true })}</div>
                            <div class="flex-1 flex flex-col gap-1.5">
                                ${['나', '팀원 A', '팀원 B', '팀원 C'].map((n, i) => `<div class="flex items-center justify-between px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-black text-slate-700">${n}${i < 3 ? N._swap('<span class="text-slate-500 font-bold">아직</span>', '<span class="text-emerald-600">✓ 기록 완료</span>', .8 + i * .9) : '<span class="text-slate-500 font-bold">아직</span>'}</div>`).join('')}
                                <div data-sfx="success" class="lx-pop rounded-xl bg-blue-500 text-white text-center text-xs font-black py-1.5" style="--d:3.3s">4명 중 3명, 조건 달성!</div>
                            </div>
                        </div>`)],
                ['먼저 채운 팀이 칸을 차지해요', '조건을 가장 먼저 채운 팀이 주인이에요. 칸마다 1 LP를 받아요.',
                    N => N._page('teambingo.png', '팀 빙고 쟁탈전', `
                        <div class="grid grid-cols-3 gap-2">${N._cell(5, { h: 72, name: true, ownAt: [0, 1.2] })}${N._cell(6, { h: 72, name: true })}${N._cell(7, { h: 72, name: true, ownAt: [1, 2.4] })}</div>
                        ${[0, 1].map(t => `<div class="flex items-center justify-between px-3 py-2 bg-white border border-slate-200 rounded-2xl shadow-sm text-xs font-black text-slate-800"><span class="flex items-center gap-1.5">${N._img(N._team(t).logo, 'w-5 h-5')}${N._team(t).name}</span><span class="text-slate-500 text-[11px]">점유 영토 <b class="text-slate-800">${N._swap('0칸', '1칸', 1.4 + t * 1.2)}</b></span><span class="text-indigo-600">🏆 ${N._swap('0 LP', '1 LP', 1.4 + t * 1.2)}</span></div>`).join('')}`)],
                ['다섯 칸을 이으면 보너스', '가로, 세로, 대각선 한 줄마다 참가 팀 수만큼 LP를 더 받아요.',
                    N => `<div class="absolute inset-0 bg-white p-3 flex items-center gap-3">
                        <div class="flex-1 grid grid-cols-5 gap-1">${N._range(25, i => N._cell(i, i % 6 === 0 ? { ownAt: [0, .3 + i / 6 * .45], winAt: 2.9 } : [3, 9, 16].includes(i) ? { ownAt: [1, 0] } : {}))}</div>
                        <div class="w-24 shrink-0 p-2 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col gap-2 text-center text-[11px] font-bold text-slate-500">
                            <span class="flex items-center justify-center gap-1 font-black text-slate-800 text-xs">${N._img(N._team(0).logo, 'w-5 h-5')}우리 팀</span>
                            <span>점유 영토<br><b class="text-slate-800 text-sm">5칸 · 5 LP</b></span>
                            <span class="lx-pop bg-amber-50 border border-amber-200 rounded-xl py-1 text-amber-700" style="--d:3.4s">완성 라인<br><b class="text-sm">1줄 · +3 LP</b></span>
                            <span data-sfx="buy" class="lx-stamp font-black text-indigo-600 text-lg" style="--d:4.1s">🏆 8 LP</span>
                        </div>
                    </div>`]
            ]
        },
        challenge: {
            name: '🔥 드루와! 챌린지', oneLine: '다른 팀에 도전장을 던져 4명 대 4명으로 붙는 팀 결투예요.', go: 'challenge', cta: '챌린지 광장 가기',
            scenes: [
                ['팀장이 도전장을 던져요', '도전권 1개를 쓰고 원하는 게임을 3개까지, 가능한 날짜와 함께 적어요.',
                    N => N._page('challenge%20(1).png', '드루와 광장 보드', `
                        <div class="relative self-end bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-black text-xs px-4 py-2 rounded-xl shadow-md">⊕ 도전장 발행하기${N._tap(1.3)}</div>${N._duel(false)}`)],
                ['다른 팀이 "드루와!" 하고 받아요', '받는 팀이 도전권을 걸면 "묻고 더블로 가!" 보상이 두 배가 돼요.',
                    N => N._page('challenge%20(1).png', '드루와 광장 보드', `${N._duel(true)}
                        <div class="relative self-end bg-slate-900 text-white font-black text-xs px-4 py-2 rounded-xl shadow-md">🔥 묻고 더블로 가!${N._tap(2)}</div>`)],
                ['4명씩 나와 이긴 쪽이 계속 싸워요', '승자연전이에요. 이긴 선수가 남아 다음 상대를 맞아요.',
                    N => {
                        const wait = 'bg-white border-slate-200', off = '<span class="text-slate-500">탈락</span>', idle = '<span class="text-slate-500">순서 대기</span>';
                        const head = t => `<div class="flex items-center justify-center gap-1.5 h-9 text-xs font-black text-slate-800 truncate">${N._img(N._team(t).logo, 'w-7 h-7')}${N._team(t).name}</div>`;
                        const streak = `<span class="lx-swap4 text-amber-600">${['🔥 출전 중', '🔥 1승 생존', '🔥 2연승 중', '🔥 3연승 중'].map((s, i) => `<span style="--i:${i}">${s}</span>`).join('')}</span>`;
                        return `<div class="absolute inset-0 bg-slate-50 p-3 grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
                            <div class="flex flex-col gap-1.5">${head(0)}${N._range(4, i => N._fighter(['나', '팀원 A', '팀원 B', '팀원 C'][i], i + 1, i === 0 ? { box: 'bg-amber-50 border-amber-300', text: streak } : { box: wait, text: idle }))}</div>
                            <i class="text-rose-500 font-black text-sm">VS</i>
                            <div class="flex flex-col gap-1.5">${head(1)}${N._range(4, i => i < 3
                                ? `<div class="lx-ko" style="--d:${1.2 + i * 1.3}s">${N._fighter(`상대 ${i + 1}`, i + 1, { box: wait, text: N._swap(i === 0 ? '<span class="text-blue-600">🔥 출전 중</span>' : idle, off, 1.2 + i * 1.3) })}</div>`
                                : N._fighter('상대 4', 4, { box: wait, text: N._swap(idle, '<span class="text-blue-600">🔥 출전 중</span>', 4) }))}</div>
                        </div>`;
                    }],
                ['오래 이길수록 LP가 커져요', '4연승 올킬이 가장 커요. 자세한 점수는 챌린지 화면의 규칙 버튼에 있어요.',
                    N => `<div class="absolute inset-0 bg-slate-900 p-5 flex flex-col justify-center gap-4">
                        <div class="text-sm font-black text-amber-400">🏆 LP 정산</div>
                        <div class="grid grid-cols-4 gap-2 text-center text-xs font-black">${['1승', '2연승', '3연승', '올킬'].map((s, i) => `<div class="relative bg-slate-800 border border-slate-700 text-slate-300 py-2.5 rounded-xl">${s}<span class="lx-step absolute inset-0 rounded-xl border-2 border-emerald-500 bg-emerald-600 text-white flex items-center justify-center" style="--i:${i}">${s}</span></div>`).join('')}</div>
                        <div class="relative bg-slate-950 border border-slate-800 rounded-2xl h-28 flex items-end justify-center gap-3 pb-4 text-amber-400">${N._range(4, i => `<span class="lx-pop flex flex-col items-center" style="--d:${.4 + i * 1.1}s;font-size:${[20, 32, 46, 64][i]}px;line-height:1">🏆</span>`)}
                            <span data-sfx="achievementUnlock" class="lx-stamp absolute top-3 left-4 border-[3px] border-rose-500 text-rose-400 font-black text-sm px-2.5 py-0.5 rounded-xl" style="--d:4.3s;transform:rotate(-8deg)">MAX 4연승</span></div>
                    </div>`]
            ]
        },
        champion: {
            name: '👑 챔피언', oneLine: '인기 게임마다 RP를 가장 많이 모은 사람이 챔피언이 되고, 그 팀이 LP를 받아요.', go: 'champion', cta: '챔피언 순위 보기',
            scenes: [
                ['시즌 인기 게임 10개를 뽑아요', '많은 사람이 즐긴 게임일수록 순위가 높아요.',
                    N => N._page('CHAMPION.png', '챔피언', N._range(4, i => N._champRow(i + 1, N._game(i), [86, 71, 64, 52][i], [21, 18, 15, 13][i], '', .3 + i * .45)))],
                ['게임마다 RP 1등이 챔피언!', '그 게임을 하고 기록을 남기면 RP가 쌓여요.',
                    N => N._page('CHAMPION.png', '챔피언', `
                        <div class="flex items-center gap-2 font-black text-slate-800 text-sm">${N._img(N._game(0).logo, 'w-10 h-10')}${N._game(0).name}</div>
                        ${[['나', 100, '1,240'], ['팀원 A', 74, '918'], ['상대 1', 52, '645']].map(([n, w, rp], i) => `<div class="flex items-center gap-2 text-xs font-black text-slate-800"><span class="w-12 shrink-0">${n}</span><span class="flex-1 h-7 rounded-lg bg-slate-100"><u class="lx-grow block h-full rounded-lg ${i === 0 ? 'bg-amber-400' : 'bg-violet-300'}" style="--d:${.4 + i * .2}s;width:${w}%"></u></span><span class="w-16 text-right text-amber-600">${rp} RP</span></div>`).join('')}
                        <div data-sfx="playBingo" class="lx-stamp self-center flex items-center gap-2 px-4 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-sm font-black text-amber-800" style="--d:2.4s">${N._img(N._ETC + 'CHAMPION.png', 'w-8 h-8')}내가 챔피언!</div>`)],
                ['챔피언의 팀이 1 LP를 받아요', '여러 게임에서 챔피언이 나오면 그만큼 다 받아요.',
                    N => N._page('CHAMPION.png', '챔피언', `
                        ${[[0, '나', '1,240', .3], [3, '팀원 A', '980', 1.4]].map(([g, n, rp, d], i) => N._champRow(g + 1, N._game(g), [86, 52][i], [21, 13][i], `<span class="lx-pop" style="--d:${d + .4}s">${N._mvp(n, null, rp)}</span>`, null)).join('')}
                        <div class="flex items-center justify-between px-4 h-16 mt-1 rounded-2xl border border-violet-200 bg-violet-50"><span class="flex items-center gap-2 font-black text-sm text-slate-800">${N._img(N._team(0).logo, 'w-10 h-10')}우리 팀</span><span class="flex gap-1.5">${N._range(2, i => `<span data-sfx="buy" class="lx-stamp bg-indigo-600 text-white px-2.5 py-1 rounded-xl font-black text-sm" style="--d:${1.4 + i * 1.1}s">🏆 +1 LP</span>`)}</span></div>`)],
                ['시즌이 끝날 때 확정돼요', '그 전까지는 언제든 뒤집힐 수 있어요. 자신 있는 게임 하나를 노려 보세요.',
                    N => N._page('CHAMPION.png', '챔피언', `
                        <div class="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 bg-slate-50">${N._img(N._game(3).logo, 'w-16 h-16')}<div><span class="bg-violet-50 text-violet-600 border border-violet-100 px-2 py-0.5 rounded-lg text-[11px] font-black">TOP 4</span><div class="font-black text-slate-800 text-base mt-1">${N._game(3).name}</div></div></div>
                        <div class="relative h-24">
                            <div class="lx-down absolute top-0 inset-x-0 h-11 px-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs font-black text-slate-700" style="--d:2s"><span class="flex items-center gap-2">${N._img(N._team(1).logo, 'w-6 h-6')}상대 1</span><span class="text-amber-600">980 RP</span></div>
                            <div class="lx-up absolute top-12 inset-x-0 h-11 px-3 rounded-xl border-2 border-amber-400 bg-amber-50 flex items-center justify-between text-xs font-black text-slate-800" style="--d:2s"><span class="flex items-center gap-2">${N._img(N._team(0).logo, 'w-6 h-6')}나 <span data-sfx="success" class="lx-pop" style="--d:2.7s">${N._img(N._ETC + 'CHAMPION.png', 'w-7 h-7')}</span></span><span class="text-amber-700">${N._swap('910 RP', '1,020 RP', 1.4)}</span></div>
                        </div>`)]
            ]
        },
        kol: {
            name: '🏅 킹 오브 리그', oneLine: '팀 전원이 같은 게임을 기록하면 다른 팀을 공격해요. 하트를 지킬수록 LP를 많이 받아요.', go: 'kol', cta: '아레나 보기',
            scenes: [
                ['모든 팀이 하트 7개로 시작해요', '하트가 많이 남을수록 유리해요.', N => N._arena({})],
                ['팀 전원이 같은 게임을 하면 공격!', '그 게임을 아직 다 못 한 팀들의 하트가 깎여요. 2명 이상인 팀부터 공격할 수 있어요.',
                    N => N._arena({
                        lost: [0, 1, 1], loseAt: 2.6,
                        fx: `<div class="lx-pop absolute z-20 left-[62%] top-[6%] flex items-center gap-1 bg-white rounded-xl shadow border border-violet-200 px-2 py-1 text-[10px] font-black text-violet-700" style="--d:.5s">${N._img(N._game(3).logo, 'w-6 h-6')}전원 기록 ✓</div>
                            <span class="lx-missile" style="--x:122px;--y:94px"></span><span class="lx-missile" style="--x:-122px;--y:94px"></span>`,
                        log: N._log('bg-orange-50 border-orange-100', '⚔️', `<b class="text-violet-700">우리 팀</b>의 ${N._game(3).name} 선점 공격 → 다른 팀 하트 -1`, 3)
                    })],
                ['맞았어도 되찾을 수 있어요', '나를 때린 그 게임을 우리 팀도 전원 기록하면 잃은 하트가 돌아와요.',
                    N => N._arena({
                        lost: [1, 0, 0], healAt: 2.4,
                        fx: `<div class="lx-pop absolute z-20 left-[62%] top-[6%] flex items-center gap-1 bg-white rounded-xl shadow border border-emerald-200 px-2 py-1 text-[10px] font-black text-emerald-700" style="--d:1.2s">${N._img(N._game(3).logo, 'w-6 h-6')}우리도 기록 ✓</div>`,
                        log: N._log('bg-emerald-50 border-emerald-100', '💚', `<b>우리 팀</b>이 ${N._game(3).name} 완료로 하트 1개 회복`, 2.8)
                    })],
                ['30일마다 남은 하트만큼 LP를 나눠요', '하트가 많은 팀이 더 큰 몫을 가져가요.',
                    N => N._page('king_of_league.png', 'LP 정산 현황', `
                        <div class="p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
                            <div class="flex justify-between mb-1 text-[11px] font-black"><span class="text-indigo-600">1차 (30일)</span><span class="text-slate-500">총 풀 🏆 12 LP</span></div>
                            ${[6, 4, 2].map((h, i) => `<div class="flex items-center gap-2 h-12 ${i < 2 ? 'border-b border-slate-100' : ''}">${N._img(N._team(i).logo, 'w-7 h-7')}<div class="flex-1 min-w-0"><div class="text-xs font-black text-slate-800 truncate">${N._team(i).name}</div><div class="lx-hearts">${N._range(7, k => `<span class="${k >= h ? 'off' : ''}">❤</span>`)}</div></div><span data-sfx="${i === 0 ? 'buy' : ''}" class="lx-pop text-sm font-black text-indigo-600" style="--d:${.7 + i * .8}s">🏆 ${h} LP</span></div>`).join('')}
                        </div>`)]
            ]
        }
    },

    _sceneStyle: `
.lg-screen { position:absolute; top:0; left:0; width:360px; height:270px; transform-origin:0 0; transform:scale(var(--s,1)); overflow:hidden; text-align:left; line-height:1.35; }
.lg-screen img { max-width:none; }
.lx-in { animation:lxIn .35s var(--d,0s) ease-out backwards; }
.lx-out { animation:lxOut .2s var(--d,0s) forwards; }
.lx-pop { animation:lxPop .35s var(--d,0s) ease-out backwards; }
.lx-stamp { animation:lxStamp .3s var(--d,0s) ease-out backwards; }
.lx-shake { animation:lxShake .4s var(--d,0s); }
.lx-ko { animation:lxKo .4s var(--d,0s) forwards; }
.lx-grow { transform-origin:left; animation:lxGrow 1.6s var(--d,0s) ease-out backwards; }
.lx-down { animation:lxDown .5s var(--d,0s) ease-in-out forwards; }
.lx-up { animation:lxUp .5s var(--d,0s) ease-in-out forwards; }
@keyframes lxIn { from { opacity:0; translate:0 8px; } }
@keyframes lxOut { to { opacity:0; } }
@keyframes lxPop { from { opacity:0; scale:.5; } }
@keyframes lxStamp { from { opacity:0; scale:2.4; } }
@keyframes lxShake { 20%,60% { translate:-4px 0; } 40%,80% { translate:4px 0; } }
@keyframes lxKo { to { opacity:.5; filter:grayscale(1); } }
@keyframes lxGrow { from { transform:scaleX(0); } }
@keyframes lxDown { to { translate:0 48px; } }
@keyframes lxUp { to { translate:0 -48px; } }
.lx-swap { display:inline-grid; align-items:center; }
.lx-swap > span { grid-area:1/1; }
.lx-swap4 { display:inline-grid; }
.lx-swap4 > span { grid-area:1/1; animation:lxStep 1.3s calc(1.2s + (var(--i) - 1) * 1.3s) both; }
.lx-swap4 > span:first-child { animation:lxOut .1s 1.2s forwards; }
.lx-swap4 > span:last-child { animation:lxIn .2s 3.8s backwards; }
.lx-step { animation:lxStep 1.1s calc(.4s + var(--i) * 1.1s) both; }
div:last-child > .lx-step { animation:lxIn .2s 3.7s backwards; }
@keyframes lxStep { 0%,100% { opacity:0; } 10%,90% { opacity:1; } }
.lx-tap { position:absolute; left:58%; top:50%; z-index:50; width:26px; height:26px; pointer-events:none; animation:lxTap 2s calc(var(--d) - 1s) both; }
.lx-tap::before { content:''; position:absolute; left:-13px; top:-13px; width:34px; height:34px; border-radius:50%; border:3px solid #f59e0b; opacity:0; animation:lxRipple .5s var(--d); }
.lx-tap svg { position:relative; display:block; filter:drop-shadow(0 2px 3px rgba(15,23,42,.35)); }
@keyframes lxTap { 0% { opacity:0; translate:50px 45px; } 12% { opacity:1; } 45% { translate:0 0; scale:1; } 50% { scale:.8; } 56% { scale:1; } 85% { opacity:1; } 100% { opacity:0; translate:0 0; } }
@keyframes lxRipple { from { opacity:1; scale:.3; } to { opacity:0; scale:1.5; } }
.lx-hearts { display:flex; gap:1px; font-size:11px; line-height:1.2; color:#f43f5e; }
.kol-token .lx-hearts { padding:1px 5px; border-radius:6px; background:rgba(255,255,255,.9); }
.lx-hearts .off { color:#cbd5e1; }
.lx-lose { animation:lxLose .5s var(--d) forwards; }
.lx-heal { animation:lxHeal .7s var(--d) backwards; }
@keyframes lxLose { 50% { scale:2; } to { color:#cbd5e1; } }
@keyframes lxHeal { from { color:#cbd5e1; } 50% { scale:2.2; color:#10b981; } }
.lx-missile { position:absolute; left:50%; top:22%; z-index:4; width:11px; height:11px; margin:-5px; border-radius:50%; background:#f43f5e; box-shadow:0 0 8px 2px rgba(244,63,94,.7); opacity:0; animation:lxFly .9s 1.7s ease-in; }
@keyframes lxFly { 0% { opacity:0; } 10%,95% { opacity:1; } 100% { opacity:0; translate:var(--x) var(--y); } }
`
});

/**
 * 🌟 [신규 2026-11-28] 📖 룰 가이드 — 게시판 '공략' 탭 에서 깃뿔(룰 마스터) 위젯을 연다
 *
 * - 공략 탭 게임 그리드: 깃뿔에 가이드가 있는 게임에 "📖 가이드" 표시, 공략글이 없어도 가이드가 있으면 목록에 나온다.
 * - 게임을 고르면 맨 위에 "룰 가이드" 카드 → 누르면 깃뿔 위젯 창 (그 아래는 기존 공략글 목록).
 * - 로그인 회원: rulemaster-proxy 의 wiki_token 으로 받은 회원 토큰을 위젯에 넘겨 위젯 안에서 바로 고친다 (기록엔 가명만).
 *   비로그인: 공개 위젯 키(허용 도메인 boakoarchive.co.kr)로 보기·질문만, 고치기는 로그인 안내(wiki_edit.js)로 간다.
 * - 위젯 파일은 깃뿔 서버(rulemaster-widget)에서 받아 위젯이 바뀌면 저절로 반영된다. 못 받으면 아카이브 사본으로 대신한다.
 * - 게임 맞추기: 깃뿔에 아카이브 games.id 를 고객사 게임 ID(external_game_id)로 연결해 둔 게임은 그 ID로 맞춘다
 *   (이름이 달라도 됨, 예: 헤게모니 ↔ "헤게모니: 당신의 사회 계층을…"). 연결 안 된 게임은 띄어쓰기·대소문자를 무시한 이름으로 맞춘다.
 * - 🌟 [2026-12-20] 게임 목록 화면에서도 "📖 룰 가이드" 버튼 → 창으로 바로 연다 (openModal).
 * - 🌟 [2026-12-22] 위젯 2.0(테이블 그림 화면)은 화면을 거의 다 쓰는 창에서 연다. 게시판 공략 탭도 본문 안에 펼치지 않고 같은 창으로.
 * - 🌟 [2026-12-22] 위젯 '게임 정보' 탭에 게시판 '공략' 글 가운데 그 게임(game_name)으로 쓴 글을 연동한다 (postsFor).
 *   글은 아카이브에만 있고 깃뿔로 보내지 않는다. 글을 누르면 창을 닫고 게시판의 그 글로 간다.
 */
Boako.RuleGuide = (() => {
    const BASE = 'https://jxunyqtfteynvuweafdy.supabase.co/functions/v1';
    const API = BASE + '/rulemaster-api';
    const WIDGET_SRC = BASE + '/rulemaster-widget';
    const WIDGET_FALLBACK = '/js/rulemaster-widget.js';
    const WIDGET_KEY = 'rmw_54d0fe651a2ac60f8794814e'; // 공개용 위젯 키 (브라우저에 두는 값, 비밀 아님)
    const esc = (s) => Boako.Util.escapeHtml(s);
    const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

    let gamesPromise = null;

    // 깃뿔에 가이드가 있는 본판 목록 [{id, title, archiveId, name}] — 실패하면 빈 목록 (게시판은 그대로 동작)
    //   archiveId: 연결된 아카이브 games.id, name: 아카이브 게임 이름 (연결 안 됐으면 깃뿔 제목)
    function listGames() {
        if (!gamesPromise) {
            gamesPromise = fetch(API + '/v1/games', { headers: { 'x-widget-key': WIDGET_KEY } })
                .then((r) => (r.ok ? r.json() : { games: [] }))
                .then(async (b) => {
                    const list = (b.games || []).filter((g) => !g.parent_game_id && g.game_type !== 'expansion')
                        .map((g) => ({ id: g.id, title: g.title, archiveId: g.external_game_id || null, name: g.title }));
                    const ids = list.map((g) => g.archiveId).filter(Boolean);
                    if (ids.length) {
                        try {
                            const { data } = await Boako.db.from('games').select('id, game_name').in('id', ids);
                            const byId = Object.fromEntries((data || []).map((r) => [String(r.id), r.game_name]));
                            list.forEach((g) => { if (g.archiveId && byId[g.archiveId]) g.name = byId[g.archiveId]; });
                        } catch (e) { /* 이름 못 받으면 깃뿔 제목 그대로 */ }
                    }
                    return list;
                })
                .catch(() => { gamesPromise = null; return []; });
        }
        return gamesPromise;
    }
    async function findByName(name) {
        const n = norm(name);
        if (!n) return null;
        const list = await listGames();
        return list.find((g) => norm(g.name) === n) || list.find((g) => norm(g.title) === n) || null;
    }
    // 아카이브 게임(id·이름)에 맞는 가이드 — 게임 목록 화면용 (listGames 를 먼저 받아 둔 뒤 동기로 부름)
    function match(list, archiveId, name) {
        const n = norm(name);
        return list.find((g) => g.archiveId && g.archiveId === String(archiveId))
            || list.find((g) => !g.archiveId && n && norm(g.title) === n) || null;
    }

    function loadWidget() {
        if (window.RuleMaster) return Promise.resolve();
        const add = (src) => new Promise((ok, no) => {
            const s = document.createElement('script');
            s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); };
            document.head.appendChild(s);
        });
        return add(WIDGET_SRC).catch(() => add(WIDGET_FALLBACK));
    }

    async function getToken() {
        const { data: { session } } = await Boako.db.auth.getSession();
        if (!session) return null;
        const res = await fetch(Boako.config.url + '/functions/v1/rulemaster-proxy', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token },
            body: JSON.stringify({ action: 'wiki_token' }),
        });
        const b = await res.json().catch(() => ({}));
        if (res.status !== 200 || !b.token) throw new Error('토큰을 받지 못했어요');
        return b.token;
    }

    // 게시판 공략 탭: 게임 소개 카드. 본문 칸이 좁아 룰 가이드는 그 안에 펼치지 않고 넓은 창으로 연다
    function renderCard(el, game) {
        if (!el || !game) return;
        el.innerHTML = `<div data-rg-open style="background:#fff; border:1px solid #ddd6fe; border-radius:14px; margin-bottom:14px; display:flex; align-items:center; gap:14px; padding:14px 16px; flex-wrap:wrap; cursor:pointer;">
            <span style="width:44px; height:44px; border-radius:12px; background:#f5f3ff; display:flex; align-items:center; justify-content:center; font-size:22px; flex:none;">📖</span>
            <div style="flex:1; min-width:180px;">
                <div style="font-size:16px; font-weight:900; color:#1e293b;">${esc(game.title)} 룰 가이드</div>
                <div style="font-size:13px; color:#64748b; margin-top:2px;">준비가 끝난 테이블과 차례를 그림으로 보고, 헷갈리는 상황은 바로 물어보세요.</div>
            </div>
            <button type="button" style="border:0; border-radius:10px; padding:10px 16px; font-weight:800; font-size:14px; cursor:pointer; white-space:nowrap; background:#7c3aed; color:#fff;">크게 열기</button>
        </div>`;
        el.querySelector('[data-rg-open]').onclick = () => openModal(game.id);
    }

    // '게임 정보' 탭에 보일 공략글. 게시판과 같은 조건(공략, 삭제·임시글 제외)으로 읽고, 게임 이름은 띄어쓰기를 무시해 맞춘다
    function postsFor(game) {
        const plain = (html) => {
            const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
            const img = doc.querySelector('img');
            doc.querySelectorAll('style,script,iframe').forEach((n) => n.remove());
            return { text: (doc.body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140), image: img ? img.getAttribute('src') : null };
        };
        const list = async () => {
            const { data: tags, error } = await Boako.db.from('board_posts').select('id, game_name')
                .eq('category', '공략').eq('is_deleted', false).eq('is_draft', false).not('game_name', 'is', null);
            if (error) throw error;
            const mine = [norm(game.name), norm(game.title)];
            const ids = (tags || []).filter((p) => mine.includes(norm(p.game_name))).map((p) => p.id).sort((a, b) => b - a).slice(0, 50);
            if (!ids.length) return [];
            const [{ data: posts, error: e2 }, { data: comments }] = await Promise.all([
                Boako.db.from('board_posts').select('id, author_id, title, content, is_notice, view_count, like_count, created_at').in('id', ids),
                Boako.db.from('board_comments').select('post_id').eq('is_deleted', false).in('post_id', ids),
            ]);
            if (e2) throw e2;
            const { data: people } = await Boako.db.from('profiles').select('id, full_name').in('id', [...new Set(posts.map((p) => p.author_id))]);
            const names = Object.fromEntries((people || []).map((p) => [p.id, p.full_name]));
            return posts.map((p) => {
                const c = plain(p.content);
                return { id: p.id, title: p.title, summary: c.text, image: c.image, author: names[p.author_id] || '익명', date: p.created_at,
                    likes: p.like_count, views: p.view_count, comments: (comments || []).filter((x) => x.post_id === p.id).length, notice: p.is_notice };
            });
        };
        const board = async () => {
            document.querySelector('#rg-modal [data-rg-close]')?.click();
            if (Boako.MobileShell && document.getElementById('mobile-content-area')) await Boako.MobileShell.openBoard();
            else await Boako.View.render('board');
            await new Promise((ok) => setTimeout(ok, 150));
        };
        return {
            name: '공략게시판',
            list,
            open: async (p) => { await board(); Boako.Board.openDetail(p.id); },
            write: async () => {
                await board();
                await Boako.Board.openGuideForGame(game.name);
                await Boako.Board.openWriteModal();
                const input = document.getElementById('board-input-game-search'); // 로그인 전이면 글쓰기가 열리지 않는다
                if (input) { input.value = game.name; Boako.Board.State.selectedGameName = game.name; }
            },
        };
    }

    async function mountWidget(slot, note, game) {
        try {
            await loadWidget();
            const { data: { session } } = await Boako.db.auth.getSession();
            note.textContent = session
                ? '로그인한 회원이라 글마다 ✎ 고치기가 바로 열려요. 고친 기록에는 이름 대신 가명만 남아요.'
                : '틀린 내용이 있으면 ✎ 고치기를 눌러 로그인하고 고칠 수 있어요.';
            slot.innerHTML = '<div></div>';
            const opts = { api: API, gameId: game.id, widgetKey: WIDGET_KEY, brand: '룰 가이드', accent: '#7c3aed', posts: postsFor(game) };
            if (session) opts.getToken = getToken;
            window.RuleMaster.mount(slot.firstChild, opts);
        } catch (e) {
            slot.innerHTML = '<div style="color:#dc2626; font-size:13px; padding:24px;">룰 가이드를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</div>';
        }
    }

    // 화면을 거의 다 쓰는 창으로 룰 가이드를 연다 (게시판·게임 목록·통합 검색 공용)
    async function openModal(gameId) {
        const game = (await listGames()).find((g) => g.id === gameId);
        if (!game) return;
        document.getElementById('rg-modal')?.querySelector('[data-rg-close]').click();
        const small = window.innerWidth < 700;
        const wrap = document.createElement('div');
        wrap.id = 'rg-modal';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'true');
        wrap.setAttribute('aria-label', game.title + ' 룰 가이드');
        wrap.style.cssText = `position:fixed; inset:0; z-index:9999; background:rgba(15,23,42,.62); display:flex; justify-content:center; padding:${small ? '0' : '20px 24px'};`;
        wrap.innerHTML = `<div style="width:100%; max-width:1480px; height:100%; position:relative; background:#fff; border-radius:${small ? '0' : '16px'}; overflow:hidden; box-shadow:0 24px 70px rgba(0,0,0,.35);">
            <div style="height:100%; overflow-y:auto; overscroll-behavior:contain;">
                <div data-rg-widget style="--rm-head-end:44px"><div style="color:#64748b; font-size:14px; padding:24px;">불러오는 중...</div></div>
                <div data-rg-note style="font-size:12px; color:#64748b; padding:8px 20px 20px;"></div>
            </div>
            <button type="button" data-rg-close aria-label="닫기" style="position:absolute; top:6px; right:14px; z-index:1; width:40px; height:40px; border-radius:999px; border:0; background:#f1f5f9; color:#334155; font-size:22px; font-weight:800; line-height:1; cursor:pointer;">×</button>
        </div>`;
        const before = document.body.style.overflow;
        const close = () => { wrap.remove(); document.body.style.overflow = before; document.removeEventListener('keydown', onKey); };
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-rg-close]')) close(); });
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        document.body.appendChild(wrap);
        mountWidget(wrap.querySelector('[data-rg-widget]'), wrap.querySelector('[data-rg-note]'), game);
    }

    return { listGames, findByName, match, renderCard, openModal };
})();

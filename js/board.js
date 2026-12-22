/**
 * [BOARD] 공략 게시판 — 글쓰기/이미지/유튜브삽입/댓글/대댓글/공지/임시저장/추천수/인기순
 * 🌟 글쓰기 기본 카테고리: 목록에서 보고 있던 탭(currentCategory) 기준으로 자동 선택 (항상 '공략'으로 뜨던 문제 해결)
 * 🌟 이미지 삽입: 붙여넣기/드래그/파일선택 전부 커서(또는 드롭 지점) 위치에 정확히 삽입되도록 Range API 기반으로 변경.
 *    강제 줄바꿈(<br>) 제거하고 인라인 여백만 줘서 본문 텍스트와 같은 줄에서 자연스럽게 어울리도록 처리.
 * 🌟 게시글 등록 시 하루 1회 주사위(1~6) 굴려서 나온 눈만큼 포인트 지급 (fn_roll_daily_dice RPC).
 *    🌟 [이전됨] 주사위 연출/사운드 로직(showDiceRollOverlay 등)은 util.js로 이전 — 라이벌전/토너먼트/같이하자 등
 *    다른 페이지에서도 같은 하루 1회 보상을 발동시킬 수 있게 하기 위함. 여기선 Boako.Util.tryRollDailyDice()만 호출.
 * 🌟 [배지 표시 수정] 작성자 배지 조회가 업적 배지(achv_<code>_<id>)를 shop_items에서 찾다 실패해서
 *    조용히 누락되던 버그 수정 — achievements.js의 renderBadgeHTML로 별도 분기 처리.
 *    아이콘 렌더링도 정사각형·원형 강제 없이 높이만 고정하도록 사이트 전체 배지 규칙과 통일.
 * 🌟 [배지 노출 범위 조정] 배지 슬롯이 7개까지 늘어날 예정이라 목록 한 줄에 다 들어가지 않을 수 있어서,
 *    목록(loadPosts)에서는 배지를 아예 표시하지 않고 상세페이지(글 본문 + 댓글)에서만 노출하도록 변경.
 * 🌟 [상세페이지 레이아웃 수정] 이름+배지 그룹과 날짜/조회수/수정·삭제 버튼 그룹을 완전히 분리해서
 *    justify-between으로 오른쪽 끝에 고정 — 배지가 몇 개로 늘어나든 날짜/조회수 위치가 안 밀리게 함.
 * 🌟 [배지 로직 수정] 요청 탭 배지가 공지글까지 "미답변"으로 세던 버그 수정 — loadRequestBadge()에서
 *    is_notice=false 조건 추가하여 공지글은 댓글 여부와 무관하게 배지 카운트에서 제외.
 * 🌟 [신규] 글쓰기 툴바에 취소선 버튼 추가 (toggleStrikethrough) — 선택한 텍스트에 execCommand로
 *    취소선 적용/해제. 버튼 클릭 시 포커스가 편집창 밖으로 나가며 풀리는 선택 영역을 lastEditorRange로 복원.
 * 🌟 [신규] 취소선 단축키(Ctrl/Cmd+Shift+X, 슬랙·디스코드와 동일) 추가 + 수정 모달 에디터에도
 *    같은 버튼/단축키 지원 (글쓰기에만 있고 수정엔 없던 것 보완). toggleStrikethrough가 editorId를 받도록 범용화.
 * 🌟 [버그수정] "수정" 버튼이 본인 글일 때만 뜨고 관리자여도 안 뜨던 문제 수정 — 삭제는 관리자 가능한데
 *    수정만 막혀있던 비일관성 해소 (isAuthor || isAdmin). DB의 fn_update_board_post RPC도 같이 수정.
 */
Boako.Board = {
    CATEGORIES: ['공략', '자유', '질문', '요청'],
    R2_UPLOAD_URL_ENDPOINT: 'https://qrredwrxdnvqwdxzanba.supabase.co/functions/v1/r2-upload-url',
    MAX_IMAGES: 15,
    PAGE_SIZE: 10, // 🌟 [신규] 한 페이지에 보여줄 게시글 수

    State: {
        currentCategory: '공략',
        sortMode: 'latest', // 'latest' | 'popular'
        posts: [],
        currentPost: null,
        comments: [],
        badgeMap: {},
        pendingImages: [], // [{url, key}]
        selectedGameName: null,
        selectedGuideGame: null, // 공략 탭에서 선택된 게임 (null이면 게임 그리드 표시)
        currentDraftId: null,
        myLiked: false,
        isAdmin: false,
        currentPage: 1,   // 🌟 [신규] 현재 페이지 번호
        totalCount: 0,    // 🌟 [신규] 현재 필터 기준 전체 게시글 수
        lastEditorRange: null // 🌟 [신규] 이미지 삽입 위치 기억용 (커서/드롭 지점)
    },

    GUIDE_UNSPECIFIED: '__UNSPECIFIED__',

    init: async (containerId) => {
        const root = document.getElementById(containerId);
        if (!root) return;
        Boako.Board.rootId = containerId;
        await Boako.Board.renderList();
    },

    // 🌟 [신규] 외부(검색결과 등)에서 "이 게임의 공략글로 바로 이동" 요청 시 사용
    openGuideForGame: async (gameName) => {
        Boako.Board.State.currentCategory = '공략';
        Boako.Board.State.selectedGuideGame = gameName || null;
        Boako.Board.State.currentPage = 1;
        await Boako.Board.renderList();
    },

    // ========== 유틸 ==========

    escapeHtml: (str) => {
        const div = document.createElement('div');
        div.innerText = str || '';
        return div.innerHTML;
    },

    // 🌟 [신규 - 공용] 여러 유저의 "장착 중인 배지"를 한 번에 조회 (상세페이지/댓글 공용 — 목록에서는 미사용)
    // 일반 배지(shop_items) + 서포터즈 배지(item_supporter_badge_*, 팀 로고) + 🌟업적 배지(achv_<code>_<id>)
    // { userId: [{...}, ...] } 형태로 반환. 업적 배지는 achievements.js의 renderBadgeHTML로 합성한 완성 HTML을 담아서 반환.
    fetchBadgeMap: async (userIds) => {
        const uniqueIds = [...new Set(userIds)].filter(Boolean);
        if (uniqueIds.length === 0) return {};

        // 🌟 업적 배지 합성 렌더링에 필요 (없으면 로드)
        if (!Boako.Achievements) await Boako.Util.loadScript('js/achievements.js');

        const { data: equipped } = await Boako.db.from('inventory').select('user_id, item_id, season_no, meta').eq('is_equipped', true).in('user_id', uniqueIds);

        const supporterRows = (equipped || []).filter(r => r.item_id.startsWith('item_supporter_badge_'));
        const achvRows = (equipped || []).filter(r => r.item_id.startsWith('achv_'));
        const normalRows = (equipped || []).filter(r => !r.item_id.startsWith('item_supporter_badge_') && !r.item_id.startsWith('achv_'));

        const normalItemIds = [...new Set(normalRows.map(r => r.item_id))];
        let shopMap = {};
        if (normalItemIds.length > 0) {
            const { data: shopRows } = await Boako.db.from('shop_items').select('item_id, name, icon').in('item_id', normalItemIds);
            shopMap = Object.fromEntries((shopRows || []).map(s => [s.item_id, s]));
        }

        // 서포터즈 배지는 item_id 끝의 팀 id로 teams 테이블을 조인해서 팀 로고를 가져온다
        const supporterTeamIds = [...new Set(supporterRows.map(r => Number(r.item_id.split('_').pop())))];
        let teamsMap = {};
        if (supporterTeamIds.length > 0) {
            const { data: teamsData } = await Boako.db.from('teams').select('id, team_name, logo_url').in('id', supporterTeamIds);
            teamsMap = Object.fromEntries((teamsData || []).map(t => [t.id, t]));
        }

        const badgeMap = {};
        normalRows.forEach(row => {
            if (!badgeMap[row.user_id]) badgeMap[row.user_id] = [];
            const s = shopMap[row.item_id];
            if (s) badgeMap[row.user_id].push(s);
        });
        supporterRows.forEach(row => {
            if (!badgeMap[row.user_id]) badgeMap[row.user_id] = [];
            const teamId = Number(row.item_id.split('_').pop());
            const team = teamsMap[teamId];
            badgeMap[row.user_id].push({
                isSupporter: true,
                icon: team?.logo_url || null,
                name: team ? `${team.team_name} 서포터즈` : '서포터즈'
            });
        });
        // 🌟 업적 배지: 시즌 로고/게임 로고 합성까지 끝난 완성 HTML을 미리 만들어서 담아둠 (renderBadgeIcons에서 그대로 출력)
        await Promise.all(achvRows.map(async row => {
            if (!badgeMap[row.user_id]) badgeMap[row.user_id] = [];
            const html = await Boako.Achievements.renderBadgeHTML(row.item_id, row.season_no, row.meta, 16);
            if (html) badgeMap[row.user_id].push({ isAchievement: true, html });
        }));
        return badgeMap;
    },

    // 🌟 [신규 - 공용] 배지 배열을 작은 아이콘 목록 HTML로 변환 (일반/서포터즈/업적 배지 전부 처리)
    // 🌟 정사각형·원형 강제 금지: 전부 높이만 고정하고 폭은 원본 비율 그대로(auto)
    renderBadgeIcons: (badges) => {
        return (badges || []).map(b => {
            if (b.isAchievement) {
                return b.html; // achievements.js에서 이미 높이 고정/원본 비율로 합성 완료된 HTML
            }
            if (b.isSupporter) {
                return b.icon
                    ? `<img src="${Boako.Util.cdn(b.icon)}" style="height:16px; width:auto; object-fit:contain; display:inline-block; vertical-align:middle;" title="${Boako.Util.escapeHtml(b.name)}">`
                    : `<span title="${Boako.Util.escapeHtml(b.name)}">🛡️</span>`;
            }
            return (b.icon && b.icon.startsWith('http'))
                ? `<img src="${Boako.Util.cdn(b.icon)}" style="height:16px; width:auto; object-fit:contain; display:inline-block; vertical-align:middle;" title="${Boako.Util.escapeHtml(b.name)}">`
                : `<span title="${Boako.Util.escapeHtml(b.name)}">${b.icon || '🏅'}</span>`;
        }).join('');
    },

    // 붙여넣기/드래그로 들어온 리치 HTML에서 위험 요소 제거
    // (script/style 태그, on* 속성, javascript: 링크, 유튜브 외 iframe)
    sanitizeContent: (html) => {
        // 🛡️ <template>으로 파싱하면 <img onerror> 같은 게 정화 전에 실행되지 않음
        const tpl = document.createElement('template');
        tpl.innerHTML = html;
        const div = tpl.content;
        div.querySelectorAll('script, style, object, embed, link, meta, base, form, svg, math').forEach(el => el.remove());
        div.querySelectorAll('iframe').forEach(el => {
            const src = el.getAttribute('src') || '';
            if (!/^https:\/\/www\.youtube-nocookie\.com\/embed\//.test(src)) {
                el.remove();
            } else {
                el.removeAttribute('srcdoc');
            }
        });
        div.querySelectorAll('*').forEach(el => {
            [...el.attributes].forEach(attr => {
                const name = attr.name.toLowerCase();
                // 공백/제어문자를 끼워넣은 우회(java\nscript:)까지 막기 위해 정규화 후 검사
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

    timeAgo: (iso) => {
        const diffMs = Date.now() - new Date(iso).getTime();
        const min = Math.floor(diffMs / 60000);
        if (min < 1) return '방금 전';
        if (min < 60) return `${min}분 전`;
        const hr = Math.floor(min / 60);
        if (hr < 24) return `${hr}시간 전`;
        const day = Math.floor(hr / 24);
        if (day < 7) return `${day}일 전`;
        return new Date(iso).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
    },

    compressImage: (file) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const maxW = 1280;
                    let { width, height } = img;
                    if (width > maxW) {
                        height = Math.round(height * (maxW / width));
                        width = maxW;
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                    canvas.toBlob((blob) => {
                        if (blob) resolve(blob);
                        else reject(new Error('이미지 압축 실패'));
                    }, 'image/webp', 0.75);
                };
                img.onerror = () => reject(new Error('이미지 로드 실패'));
                img.src = e.target.result;
            };
            reader.onerror = () => reject(new Error('파일 읽기 실패'));
            reader.readAsDataURL(file);
        });
    },

    uploadImage: async (file) => {
        if (file.type && !file.type.startsWith('image/')) {
            Boako.Util.toast('❌ 이미지 파일만 업로드 가능합니다.');
            return null;
        }
        if (Boako.Board.State.pendingImages.length >= Boako.Board.MAX_IMAGES) {
            Boako.Util.toast(`❌ 이미지는 게시글당 최대 ${Boako.Board.MAX_IMAGES}장까지 첨부할 수 있어요.`);
            return null;
        }

        try {
            const blob = await Boako.Board.compressImage(file);
            const { data: sessionData } = await Boako.db.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (!token) {
                Boako.Util.toast('❌ 로그인 후 이용해주세요.');
                return null;
            }

            const uploadRes = await fetch(Boako.Board.R2_UPLOAD_URL_ENDPOINT, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'image/webp' },
                body: blob
            });
            const result = await uploadRes.json();
            if (!uploadRes.ok) throw new Error(result.error || '이미지 업로드 실패');

            Boako.Board.State.pendingImages.push({ url: result.publicUrl, key: result.key });
            return result.publicUrl;
        } catch (err) {
            console.error(err);
            Boako.Util.toast('❌ ' + (err.message || '이미지 업로드에 실패했습니다.'));
            return null;
        }
    },

    // ========== 유튜브 삽입 ==========

    extractYoutubeId: (url) => {
        const patterns = [
            /youtu\.be\/([a-zA-Z0-9_-]{11})/,
            /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
            /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
            /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/
        ];
        for (const p of patterns) {
            const m = url.match(p);
            if (m) return m[1];
        }
        return null;
    },

    promptVideoEmbed: () => {
        const url = prompt('유튜브 영상 링크를 붙여넣으세요');
        if (!url) return;
        const videoId = Boako.Board.extractYoutubeId(url.trim());
        if (!videoId) {
            Boako.Util.toast('❌ 유튜브 링크만 지원합니다.');
            return;
        }
        const editor = document.getElementById('board-input-content');
        if (!editor) return;
        const wrapper = document.createElement('div');
        wrapper.style.position = 'relative';
        wrapper.style.paddingBottom = '56.25%';
        wrapper.style.height = '0';
        wrapper.style.margin = '12px 0';
        wrapper.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${videoId}" style="position:absolute; top:0; left:0; width:100%; height:100%; border:0; border-radius:8px;" allowfullscreen></iframe>`;
        Boako.Board.insertNodeAtCursor(editor, wrapper);
    },

    // ========== 🌟 [신규] 커서 위치 추적 & 삽입 유틸 ==========

    // 편집창 안에서 현재 선택 영역(커서 위치)이 바뀔 때마다 계속 기억해둠 (paste 이벤트 등에서 재사용)
    saveEditorSelection: (editor) => {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            if (editor.contains(range.startContainer)) {
                Boako.Board.State.lastEditorRange = range.cloneRange();
            }
        }
    },

    // 🌟 [신규] 취소선 토글 — 툴바 버튼을 누르면 포커스가 편집창 밖으로 나가면서 선택 영역이
    // 풀리기 때문에, 계속 기억해두던 lastEditorRange로 선택을 복원한 다음 취소선을 적용/해제함.
    // editorId 파라미터로 글쓰기(board-input-content)/수정(board-edit-content) 양쪽 다 지원.
    toggleStrikethrough: (editorId = 'board-input-content') => {
        const editor = document.getElementById(editorId);
        if (!editor) return;
        editor.focus();

        const range = Boako.Board.State.lastEditorRange;
        if (range && editor.contains(range.startContainer)) {
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        }

        document.execCommand('strikeThrough');
        Boako.Board.saveEditorSelection(editor);
    },

    // 🌟 [신규] 단축키(Ctrl/Cmd+Shift+X)로 취소선 토글 — 슬랙/디스코드와 동일한 조합.
    // 이미 편집창에 포커스와 선택 영역이 살아있는 상태라 lastEditorRange 복원 없이 바로 적용.
    handleStrikethroughShortcut: (e) => {
        const isShortcut = (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'x';
        if (!isShortcut) return;
        e.preventDefault();
        document.execCommand('strikeThrough');
    },

    // 마우스 좌표(드롭 지점)에서 정확한 삽입 위치를 계산 (지원 브라우저 우선, 없으면 null)
    getRangeFromPoint: (x, y) => {
        try {
            if (document.caretRangeFromPoint) {
                return document.caretRangeFromPoint(x, y);
            }
            if (document.caretPositionFromPoint) {
                const pos = document.caretPositionFromPoint(x, y);
                if (!pos) return null;
                const range = document.createRange();
                range.setStart(pos.offsetNode, pos.offset);
                range.collapse(true);
                return range;
            }
        } catch (e) { /* noop */ }
        return null;
    },

    // 저장해둔(또는 전달받은) 위치에 노드를 정확히 끼워넣고, 커서를 그 바로 뒤로 이동
    insertNodeAtCursor: (editor, node, range = null) => {
        editor.focus();
        const selection = window.getSelection();
        let targetRange = range || Boako.Board.State.lastEditorRange;

        if (!targetRange || !editor.contains(targetRange.startContainer)) {
            // 기억해둔 위치가 없거나 더 이상 유효하지 않으면 맨 끝에 삽입
            targetRange = document.createRange();
            targetRange.selectNodeContents(editor);
            targetRange.collapse(false);
        }

        selection.removeAllRanges();
        selection.addRange(targetRange);

        const r = selection.getRangeAt(0);
        r.deleteContents();
        r.insertNode(node);

        // 삽입한 노드 바로 뒤로 커서 이동 (이어서 바로 타이핑 가능하게)
        r.setStartAfter(node);
        r.setEndAfter(node);
        selection.removeAllRanges();
        selection.addRange(r);

        Boako.Board.State.lastEditorRange = r.cloneRange();
    },

    // ========== 목록 ==========

    renderList: async () => {
        const root = document.getElementById(Boako.Board.rootId);
        if (!root) return;

        root.innerHTML = `
            <div class="main-banner" style="background:linear-gradient(135deg, #0f766e 0%, #134e4a 100%);">
                <h1>📝 아카이브 게시판</h1>
                <p>공략글, 자유로운 이야기를 나눠보세요.</p>
            </div>
            <section class="section-card">
                <div class="card-header flex justify-between items-center flex-wrap gap-3">
                    <div class="flex gap-2 flex-wrap" id="board-category-tabs">
                        ${Boako.Board.CATEGORIES.map(cat => `
                            <button onclick="Boako.Board.switchCategory('${cat}')" data-cat="${cat}" class="board-cat-btn px-4 py-2 rounded-lg text-sm font-bold transition-all relative ${Boako.Board.State.currentCategory === cat ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-500'}">
                                ${cat}
                                ${cat === '요청' ? `<span id="board-request-badge" style="display:none; position:absolute; top:-6px; right:-6px; background:#f43f5e; color:#fff; font-size:10px; font-weight:900; width:16px; height:16px; border-radius:50%; align-items:center; justify-content:center; line-height:1;">0</span>` : ''}
                            </button>
                        `).join('')}
                    </div>
                    <div class="flex gap-2 items-center flex-wrap">
                        <div class="flex gap-1 bg-slate-100 rounded-lg p-1" id="board-sort-tabs">
                            <button onclick="Boako.Board.switchSort('latest')" data-sort="latest" class="board-sort-btn px-3 py-1.5 rounded-md text-xs font-bold transition-all ${Boako.Board.State.sortMode === 'latest' ? 'bg-white shadow-sm text-teal-700' : 'text-slate-500'}">최신순</button>
                            <button onclick="Boako.Board.switchSort('popular')" data-sort="popular" class="board-sort-btn px-3 py-1.5 rounded-md text-xs font-bold transition-all ${Boako.Board.State.sortMode === 'popular' ? 'bg-white shadow-sm text-teal-700' : 'text-slate-500'}">🔥 인기순</button>
                        </div>
                        <button class="bg-slate-100 text-slate-600 px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-200 transition-colors" onclick="Boako.Board.openMyDrafts()">📝 내 임시글</button>
                        <button class="bg-teal-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-teal-700 transition-colors" onclick="Boako.Board.openWriteModal()">+ 글쓰기</button>
                    </div>
                </div>
                <div class="card-body" style="background:#f8fafc; padding:20px;">
                    <div id="board-list-container" class="flex flex-col gap-2">
                        <div class="text-center py-16 text-slate-400 font-bold">불러오는 중...</div>
                    </div>
                    <div id="board-pagination-container" class="flex justify-center items-center gap-1.5 mt-5"></div>
                </div>
            </section>
            <div id="board-modal-root"></div>
        `;

        await Boako.Board.loadPosts();
        Boako.Board.loadRequestBadge();
    },

    loadRequestBadge: async () => {
        try {
            const { data: posts } = await Boako.db.from('board_posts')
                .select('id')
                .eq('category', '요청')
                .eq('is_deleted', false)
                .eq('is_draft', false)
                .eq('is_notice', false);

            const postIds = (posts || []).map(p => p.id);
            const badge = document.getElementById('board-request-badge');
            if (!badge) return;

            if (postIds.length === 0) { badge.style.display = 'none'; return; }

            const { data: comments } = await Boako.db.from('board_comments')
                .select('post_id')
                .eq('is_deleted', false)
                .in('post_id', postIds);

            const answeredIds = new Set((comments || []).map(c => c.post_id));
            const unansweredCount = postIds.filter(id => !answeredIds.has(id)).length;

            if (unansweredCount > 0) {
                badge.textContent = unansweredCount;
                badge.style.display = 'flex';
            } else {
                badge.style.display = 'none';
            }
        } catch (err) { console.error("요청 배지 갱신 실패:", err); }
    },

    switchCategory: (cat) => {
        Boako.Board.State.currentCategory = cat;
        Boako.Board.State.selectedGuideGame = null;
        Boako.Board.State.currentPage = 1;
        document.querySelectorAll('.board-cat-btn').forEach(btn => {
            const isActive = btn.dataset.cat === cat;
            btn.classList.toggle('bg-teal-700', isActive);
            btn.classList.toggle('text-white', isActive);
            btn.classList.toggle('bg-slate-100', !isActive);
            btn.classList.toggle('text-slate-500', !isActive);
        });
        Boako.Board.loadPosts();
    },

    selectGuideGame: (name) => {
        Boako.Board.State.selectedGuideGame = name;
        Boako.Board.State.currentPage = 1;
        Boako.Board.loadPosts();
    },

    backToGuideGrid: () => {
        Boako.Board.State.selectedGuideGame = null;
        Boako.Board.State.currentPage = 1;
        Boako.Board.loadPosts();
    },

    // 🌟 [신규 2026-11-28] 룰 가이드(깃뿔) 모듈 — 실패해도 게시판은 그대로 동작
    loadRuleGuide: async () => {
        try {
            if (!Boako.RuleGuide) await Boako.Util.loadScript('/js/rule_guide.js?v=20261222b');
            return Boako.RuleGuide || null;
        } catch (e) { return null; }
    },

    loadGuideGameGrid: async () => {
        const container = document.getElementById('board-list-container');
        const paginationContainer = document.getElementById('board-pagination-container');
        if (!container) return;
        if (paginationContainer) paginationContainer.innerHTML = ''; // 게임 그리드에는 페이지네이션 없음

        const { data: posts, error } = await Boako.db.from('board_posts')
            .select('game_name')
            .eq('category', '공략')
            .eq('is_deleted', false)
            .eq('is_draft', false);

        if (error) {
            container.innerHTML = `<div class="text-center py-16 text-rose-400 font-bold">게시글을 불러오지 못했습니다.</div>`;
            return;
        }

        const countMap = {};
        (posts || []).forEach(p => {
            const key = p.game_name || Boako.Board.GUIDE_UNSPECIFIED;
            countMap[key] = (countMap[key] || 0) + 1;
        });

        // 🌟 [신규 2026-11-28] 깃뿔에 룰 가이드가 있는 게임은 "📖 가이드" 표시, 공략글이 없어도 목록에 넣는다
        const RG = await Boako.Board.loadRuleGuide();
        const guideGames = RG ? await RG.listGames() : [];
        const norm = (x) => String(x || '').replace(/\s+/g, '').toLowerCase();
        const guideSet = new Set();
        guideGames.forEach(g => {
            const hit = Object.keys(countMap).find(k => norm(k) === norm(g.name)) || Object.keys(countMap).find(k => norm(k) === norm(g.title));
            if (hit) guideSet.add(hit);
            else { countMap[g.name] = 0; guideSet.add(g.name); }
        });

        if (Object.keys(countMap).length === 0) {
            container.innerHTML = `<div class="text-center py-16 text-slate-400 font-bold border border-dashed border-slate-300 rounded-xl bg-white">아직 공략글이 없습니다. 첫 공략글을 남겨보세요!</div>`;
            return;
        }

        const gameNames = Object.keys(countMap).filter(k => k !== Boako.Board.GUIDE_UNSPECIFIED);
        let logoMap = {};
        if (gameNames.length > 0) {
            const { data: games } = await Boako.db.from('games').select('game_name, image_url').in('game_name', gameNames);
            logoMap = Object.fromEntries((games || []).map(g => [g.game_name, g.image_url]));
        }

        const sortedKeys = Object.keys(countMap).sort((a, b) => countMap[b] - countMap[a]);

        container.innerHTML = `
            ${guideSet.size ? `<p class="text-[13px] text-slate-500 mb-3"><b style="color:#7c3aed">📖 가이드</b> 표시가 있는 게임은 들어가면 규칙을 그림으로 보고 AI에게 물어볼 수 있어요.</p>` : ''}
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                ${sortedKeys.map(key => {
                    const isUnspecified = key === Boako.Board.GUIDE_UNSPECIFIED;
                    const displayName = isUnspecified ? '기타 (게임 미지정)' : key;
                    const logo = !isUnspecified ? Boako.Util.cdn(logoMap[key]) : null;
                    const clickArg = isUnspecified ? `'${Boako.Board.GUIDE_UNSPECIFIED}'` : `'${key.replace(/'/g, "\\'")}'`;
                    return `
                        <div onclick="Boako.Board.selectGuideGame(${clickArg})"
                             class="relative flex flex-col items-center gap-2 bg-white border border-slate-200 rounded-xl p-4 cursor-pointer hover:shadow-md hover:border-teal-300 transition-all">
                            ${guideSet.has(key) ? `<span style="position:absolute; top:8px; right:8px; font-size:11px; font-weight:900; color:#7c3aed; background:#f5f3ff; border:1px solid #ddd6fe; padding:2px 7px; border-radius:999px;">📖 가이드</span>` : ''}
                            <div class="w-16 h-16 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden">
                                ${logo ? `<img src="${logo}" class="w-full h-full object-contain p-1">` : `<span class="text-3xl">🎲</span>`}
                            </div>
                            <span class="text-xs font-bold text-slate-700 text-center truncate w-full">${Boako.Board.escapeHtml(displayName)}</span>
                            ${countMap[key] ? `<span class="text-[10px] font-black text-teal-600 bg-teal-50 px-2 py-0.5 rounded-full">${countMap[key]}개</span>` : `<span class="text-[10px] font-black text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">공략글 없음</span>`}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    },

    switchSort: (mode) => {
        Boako.Board.State.sortMode = mode;
        Boako.Board.State.currentPage = 1;
        document.querySelectorAll('.board-sort-btn').forEach(btn => {
            const isActive = btn.dataset.sort === mode;
            btn.classList.toggle('bg-white', isActive);
            btn.classList.toggle('shadow-sm', isActive);
            btn.classList.toggle('text-teal-700', isActive);
            btn.classList.toggle('text-slate-500', !isActive);
        });
        Boako.Board.loadPosts();
    },

    // 🌟 [신규] 페이지 이동
    goToPage: (page) => {
        Boako.Board.State.currentPage = page;
        Boako.Board.loadPosts();
        const listContainer = document.getElementById('board-list-container');
        if (listContainer) listContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },

    // 🌟 [신규] 페이지네이션 버튼 렌더링 (이전/다음 + 페이지 번호, 현재 페이지 기준 앞뒤 2개씩)
    renderPagination: (totalCount) => {
        const container = document.getElementById('board-pagination-container');
        if (!container) return;

        const totalPages = Math.ceil(totalCount / Boako.Board.PAGE_SIZE);
        if (totalPages <= 1) { container.innerHTML = ''; return; }

        const current = Boako.Board.State.currentPage;
        const pageBtn = (p, label, isActive, disabled) => `
            <button
                ${disabled ? 'disabled' : `onclick="Boako.Board.goToPage(${p})"`}
                class="min-w-[34px] h-[34px] px-2 rounded-lg text-xs font-bold transition-colors ${
                    isActive ? 'bg-teal-700 text-white' :
                    disabled ? 'text-slate-300 cursor-not-allowed' :
                    'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }">${label}</button>
        `;

        let startPage = Math.max(1, current - 2);
        let endPage = Math.min(totalPages, startPage + 4);
        startPage = Math.max(1, endPage - 4);

        let html = pageBtn(current - 1, '‹', false, current === 1);
        for (let p = startPage; p <= endPage; p++) {
            html += pageBtn(p, String(p), p === current, false);
        }
        html += pageBtn(current + 1, '›', false, current === totalPages);

        container.innerHTML = html;
    },

    loadPosts: async () => {
        const container = document.getElementById('board-list-container');
        if (!container) return;

        if (Boako.Board.State.currentCategory === '공략' && !Boako.Board.State.selectedGuideGame) {
            await Boako.Board.loadGuideGameGrid();
            return;
        }

        let query = Boako.db.from('board_posts').select('*', { count: 'exact' }).eq('is_deleted', false).eq('is_draft', false).eq('category', Boako.Board.State.currentCategory);
        if (Boako.Board.State.currentCategory === '공략' && Boako.Board.State.selectedGuideGame) {
            if (Boako.Board.State.selectedGuideGame === Boako.Board.GUIDE_UNSPECIFIED) {
                query = query.is('game_name', null);
            } else {
                query = query.eq('game_name', Boako.Board.State.selectedGuideGame);
            }
        }
        query = query.order('is_notice', { ascending: false });
        query = Boako.Board.State.sortMode === 'popular'
            ? query.order('like_count', { ascending: false })
            : query.order('created_at', { ascending: false });

        // 🌟 [신규] limit(50) 대신 페이지 단위 range()로 조회
        const page = Boako.Board.State.currentPage;
        const from = (page - 1) * Boako.Board.PAGE_SIZE;
        const to = from + Boako.Board.PAGE_SIZE - 1;

        const { data: posts, error, count } = await query.range(from, to);

        if (error) {
            console.error('게시글 로드 실패:', error);
            container.innerHTML = `<div class="text-center py-16 text-rose-400 font-bold">게시글을 불러오지 못했습니다.</div>`;
            const paginationContainer = document.getElementById('board-pagination-container');
            if (paginationContainer) paginationContainer.innerHTML = '';
            return;
        }

        Boako.Board.State.posts = posts || [];
        Boako.Board.State.totalCount = count || 0;

        const inGuideGame = Boako.Board.State.currentCategory === '공략' && Boako.Board.State.selectedGuideGame && Boako.Board.State.selectedGuideGame !== Boako.Board.GUIDE_UNSPECIFIED;

        if (posts.length === 0) {
            const isFirstPage = page === 1;
            // 🌟 [2026-11-28] 공략 탭의 게임(룰 가이드만 있고 공략글이 없을 수 있음)은 돌아가기 버튼과 공략글 안내를 보여 줌
            const backBtn = inGuideGame ? `<button onclick="Boako.Board.backToGuideGrid()" class="text-sm font-bold text-teal-600 hover:text-teal-700 mb-3">← 게임 목록으로</button>` : '';
            container.innerHTML = backBtn + (isFirstPage
                ? `<div class="text-center py-16 text-slate-400 font-bold border border-dashed border-slate-300 rounded-xl bg-white">${inGuideGame ? '아직 공략글이 없어요. 첫 공략글을 남겨 보세요!' : '아직 게시글이 없습니다. 첫 글을 남겨보세요!'}</div>`
                : `<div class="text-center py-16 text-slate-400 font-bold border border-dashed border-slate-300 rounded-xl bg-white">해당 페이지에 게시글이 없습니다.</div>`);
            Boako.Board.renderPagination(count || 0);
            if (inGuideGame) Boako.Board.attachRuleGuide(container);
            return;
        }

        const authorIds = [...new Set(posts.map(p => p.author_id))];
        const postIds = posts.map(p => p.id);

        // 🌟 [수정] 목록에서는 배지를 표시하지 않기로 함(7슬롯으로 늘어나면 목록 줄 공간이 부족해짐) — 상세페이지에서만 노출
        const [{ data: profiles }, { data: comments }] = await Promise.all([
            Boako.db.from('profiles').select('id, full_name').in('id', authorIds),
            Boako.db.from('board_comments').select('post_id').eq('is_deleted', false).in('post_id', postIds)
        ]);

        const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p.full_name]));
        const commentCountMap = {};
        (comments || []).forEach(c => { commentCountMap[c.post_id] = (commentCountMap[c.post_id] || 0) + 1; });

        const backBtnHtml = (Boako.Board.State.currentCategory === '공략' && Boako.Board.State.selectedGuideGame)
            ? `<button onclick="Boako.Board.backToGuideGrid()" class="text-sm font-bold text-teal-600 hover:text-teal-700 mb-3">← 게임 목록으로</button>`
            : '';

        container.innerHTML = backBtnHtml + posts.map(p => {
            return `
            <div onclick="Boako.Board.openDetail(${p.id})" class="flex items-center justify-between gap-4 bg-white border ${p.is_notice ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200'} rounded-xl px-5 py-4 cursor-pointer hover:shadow-md transition-shadow">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    ${p.is_notice ? `<span class="text-[10px] font-black bg-amber-500 text-white px-2 py-1 rounded-md shrink-0">공지</span>` : `<span class="text-[10px] font-black bg-slate-100 text-slate-500 px-2 py-1 rounded-md shrink-0">${Boako.Util.escapeHtml(p.category)}</span>`}
                    ${p.game_name ? `<span class="text-[10px] font-bold text-teal-600 bg-teal-50 px-2 py-1 rounded-md shrink-0">🎲 ${Boako.Board.escapeHtml(p.game_name)}</span>` : ''}
                    <span class="font-bold text-slate-800 truncate">${Boako.Board.escapeHtml(p.title)}</span>
                    ${commentCountMap[p.id] ? `<span class="text-teal-600 text-xs font-black shrink-0">[${commentCountMap[p.id]}]</span>` : ''}
                </div>
                <div class="flex items-center gap-4 text-xs text-slate-400 font-bold shrink-0">
                    <span>${profileMap[p.author_id] || '익명'}</span>
                    <span>${Boako.Board.timeAgo(p.created_at)}</span>
                    ${p.like_count > 0 ? `<span class="text-rose-400">❤️ ${p.like_count}</span>` : ''}
                    <span>👁 ${p.view_count}</span>
                </div>
            </div>
        `;
        }).join('');

        Boako.Board.renderPagination(count || 0);
        if (inGuideGame) Boako.Board.attachRuleGuide(container);
    },

    // 🌟 [신규 2026-11-28] 공략 탭에서 고른 게임에 깃뿔 룰 가이드가 있으면 "← 게임 목록으로" 바로 아래에 접힌 카드를 넣는다
    attachRuleGuide: async (container) => {
        const name = Boako.Board.State.selectedGuideGame;
        const RG = await Boako.Board.loadRuleGuide();
        const game = RG ? await RG.findByName(name) : null;
        // 그사이 다른 게임·탭으로 옮겼으면 그리지 않는다
        if (!game || Boako.Board.State.selectedGuideGame !== name || !container.isConnected) return;
        const slot = document.createElement('div');
        const back = container.firstElementChild && container.firstElementChild.tagName === 'BUTTON' ? container.firstElementChild : null;
        if (back) back.after(slot); else container.prepend(slot);
        RG.renderCard(slot, game);
    },

    // ========== 임시글함 ==========

    openMyDrafts: async () => {
        if (!Boako.state.user) { Boako.Util.toast('로그인 후 이용해주세요.'); return; }

        try {
            const { data: drafts, error } = await Boako.db.rpc('fn_get_my_drafts');
            if (error) throw error;

            const modalHtml = `
                <div id="board-drafts-modal-overlay" class="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4">
                    <div class="bg-white rounded-2xl w-full max-w-lg p-6 max-h-[80vh] overflow-y-auto">
                        <div class="flex justify-between items-center mb-4">
                            <h3 class="font-black text-lg">📝 내 임시글</h3>
                            <button onclick="document.getElementById('board-drafts-modal-overlay').remove()" class="text-slate-400 font-black text-xl">×</button>
                        </div>
                        ${(!drafts || drafts.length === 0)
                            ? `<div class="text-center py-10 text-slate-400 font-bold text-sm">임시저장된 글이 없습니다.</div>`
                            : drafts.map(d => `
                                <div class="flex items-center justify-between gap-3 border border-slate-200 rounded-xl px-4 py-3 mb-2">
                                    <div class="min-w-0 flex-1">
                                        <div class="font-bold text-slate-800 truncate">${Boako.Board.escapeHtml(d.title) || '(제목 없음)'}</div>
                                        <div class="text-[11px] text-slate-400">${Boako.Board.timeAgo(d.updated_at)} 수정</div>
                                    </div>
                                    <div class="flex gap-2 shrink-0">
                                        <button onclick="document.getElementById('board-drafts-modal-overlay').remove(); Boako.Board.resumeDraft(${d.id})" class="text-xs font-bold bg-teal-600 text-white px-3 py-1.5 rounded-lg">이어쓰기</button>
                                        <button onclick="Boako.Board.deleteDraft(${d.id})" class="text-xs font-bold bg-slate-100 text-slate-500 px-3 py-1.5 rounded-lg">삭제</button>
                                    </div>
                                </div>
                            `).join('')
                        }
                    </div>
                </div>
            `;
            document.getElementById('board-modal-root').innerHTML = modalHtml;
        } catch (err) {
            Boako.Util.toast('❌ ' + (err.message || '임시글을 불러오지 못했습니다.'));
        }
    },

    resumeDraft: async (draftId) => {
        const { data: draft, error } = await Boako.db.from('board_posts').select('*').eq('id', draftId).single();
        if (error || !draft) { Boako.Util.toast('❌ 임시글을 찾을 수 없습니다.'); return; }
        await Boako.Board.openWriteModal(draft);
    },

    deleteDraft: async (draftId) => {
        if (!confirm('임시글을 삭제하시겠어요?')) return;
        try {
            const { error } = await Boako.db.rpc('fn_delete_board_post', { p_post_id: draftId });
            if (error) throw error;
            Boako.Util.toast('삭제되었습니다.');
            await Boako.Board.openMyDrafts();
        } catch (err) {
            Boako.Util.toast('❌ ' + (err.message || '삭제에 실패했습니다.'));
        }
    },

    // ========== 글쓰기 ==========

    openWriteModal: async (draft = null) => {
        if (!Boako.state.user) {
            Boako.Util.toast('로그인 후 이용해주세요.');
            return;
        }

        Boako.Board.State.selectedGameName = draft?.game_name || null;
        Boako.Board.State.currentDraftId = draft?.id || null;
        Boako.Board.State.lastEditorRange = null;

        // 🌟 임시글이면 그 글의 카테고리를, 아니면 지금 보고 있던 탭의 카테고리를 기본값으로 사용
        // (기존에는 무조건 CATEGORIES[0]='공략'이 먼저 뜨는 문제가 있었음)
        const defaultCategory = draft?.category || Boako.Board.State.currentCategory || '자유';

        const { data: profile } = await Boako.db.from('profiles').select('is_admin').eq('id', Boako.state.user.id).single();
        Boako.Board.State.isAdmin = !!(profile && profile.is_admin);

        Boako.Board.State.pendingImages = [];
        if (draft) {
            const { data: imgs } = await Boako.db.from('board_post_images').select('image_url, r2_key').eq('post_id', draft.id);
            Boako.Board.State.pendingImages = (imgs || []).map(i => ({ url: i.image_url, key: i.r2_key }));
        }

        const root = document.getElementById(Boako.Board.rootId);
        if (!root) return;

        root.innerHTML = `
            <div class="max-w-3xl mx-auto">
                <button onclick="Boako.Board.renderList()" class="text-sm font-bold text-slate-400 hover:text-slate-600 mb-4">← 목록으로</button>

                <section class="section-card">
                    <div class="card-header">📝 ${draft ? '임시글 이어쓰기' : '글쓰기'}</div>
                    <div class="card-body">
                        <div class="flex gap-2 mb-3">
                            <select id="board-input-category" onchange="Boako.Board.onCategoryChange()" class="border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold">
                                ${Boako.Board.CATEGORIES.map(c => `<option value="${c}" ${defaultCategory === c ? 'selected' : ''}>${c}</option>`).join('')}
                            </select>
                            ${Boako.Board.State.isAdmin ? `
                            <label class="flex items-center gap-2 text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3">
                                <input type="checkbox" id="board-input-notice" ${draft?.is_notice ? 'checked' : ''}> 공지글로 등록
                            </label>` : ''}
                        </div>

                        <div id="board-game-search-wrap" class="${defaultCategory === '공략' ? '' : 'hidden'} mb-3 relative">
                            <label class="text-xs font-bold text-slate-600 block mb-1">다루는 게임 검색</label>
                            <input type="text" id="board-input-game-search" autocomplete="off" value="${Boako.Board.escapeHtml(draft?.game_name || '')}" placeholder="게임명을 입력해 검색하세요" oninput="Boako.Board.searchGames(this.value)" class="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm">
                            <div id="board-game-search-results" class="hidden absolute z-10 left-0 right-0 bg-white border border-slate-200 rounded-lg shadow-lg mt-1 max-h-48 overflow-y-auto"></div>
                        </div>

                        <input type="text" id="board-input-title" value="${Boako.Board.escapeHtml(draft?.title || '')}" placeholder="제목을 입력하세요" class="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold mb-3">

                        <div class="bg-sky-50 border border-sky-200 rounded-lg p-2.5 mb-2 text-[11px] font-bold text-sky-700 flex items-center justify-between flex-wrap gap-2">
                            <span>💡 PC에서는 스크린샷을 Ctrl+V로 붙여넣거나 드래그해서 넣을 수 있어요. 커서가 있던 위치에 바로 삽입돼요. (최대 ${Boako.Board.MAX_IMAGES}장, 자동 압축됨)</span>
                            <div class="flex gap-2 shrink-0">
                                <button type="button" onclick="Boako.Board.toggleStrikethrough()" title="선택한 글자에 취소선 (Ctrl/Cmd+Shift+X)" class="bg-slate-600 hover:bg-slate-700 text-white text-[11px] font-black px-3 py-1.5 rounded-lg transition-colors" style="text-decoration:line-through;">S 취소선</button>
                                <button type="button" onclick="Boako.Board.promptVideoEmbed()" class="bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black px-3 py-1.5 rounded-lg transition-colors">🎬 영상 추가</button>
                                <label id="board-file-picker-label" class="bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-black px-3 py-1.5 rounded-lg cursor-pointer transition-colors">
                                    📷 사진 선택
                                    <input type="file" accept="image/*" multiple id="board-file-picker" style="display:none;">
                                </label>
                            </div>
                        </div>

                        <div id="board-input-content" contenteditable="true"
                             class="w-full min-h-[400px] border border-slate-200 rounded-lg px-3 py-3 text-sm leading-relaxed focus:outline-none focus:border-teal-500"
                             style="overflow-y:auto;" data-placeholder="내용을 입력하세요...">${Boako.Board.sanitizeContent(draft?.content || '')}</div>
                        <div id="board-upload-indicator" class="hidden text-xs text-teal-600 font-bold mt-2">이미지 업로드 중...</div>

                        <div class="flex gap-2 mt-4">
                            <button onclick="Boako.Board.saveDraft()" class="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black py-3 rounded-xl transition-colors">임시저장</button>
                            <button onclick="Boako.Board.submitPost()" class="flex-[2] bg-teal-600 hover:bg-teal-700 text-white font-black py-3 rounded-xl transition-colors">
                                등록하기
                            </button>
                        </div>
                    </div>
                </section>
            </div>
        `;

        const editor = document.getElementById('board-input-content');

        // 🌟 편집창 안에서 커서가 움직일 때마다 위치를 계속 기억해둠 (이미지 삽입 시 사용)
        ['keyup', 'mouseup', 'input', 'focus'].forEach(evt => {
            editor.addEventListener(evt, () => Boako.Board.saveEditorSelection(editor));
        });

        // 🌟 [신규] 취소선 단축키 (Ctrl/Cmd+Shift+X)
        editor.addEventListener('keydown', Boako.Board.handleStrikethroughShortcut);

        editor.addEventListener('paste', async (e) => {
            // 🌟 붙여넣는 바로 그 순간의 커서 위치를 정확히 캡처 (비동기 업로드 전에 미리 저장)
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).startContainer)) {
                Boako.Board.State.lastEditorRange = sel.getRangeAt(0).cloneRange();
            }

            const items = e.clipboardData?.items;
            if (items) {
                for (const item of items) {
                    if (item.type.startsWith('image/')) {
                        e.preventDefault();
                        const file = item.getAsFile();
                        await Boako.Board.handleImageInsert(file, editor);
                        return;
                    }
                }
            }

            const html = e.clipboardData?.getData('text/html');
            if (html && /<img[^>]+src=["']data:image\//i.test(html)) {
                e.preventDefault();
                await Boako.Board.handlePastedHtmlImages(html, editor);
            }
        });

        editor.addEventListener('dragover', (e) => e.preventDefault());
        editor.addEventListener('drop', async (e) => {
            e.preventDefault();
            // 🌟 마우스를 놓은 정확한 지점에 삽입되도록 좌표 기반으로 위치 계산
            const dropRange = Boako.Board.getRangeFromPoint(e.clientX, e.clientY);
            if (dropRange) Boako.Board.State.lastEditorRange = dropRange;

            const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
            for (const file of files) {
                await Boako.Board.handleImageInsert(file, editor);
            }
        });

        // 🌟 파일 선택 버튼을 누르는 순간(다이얼로그가 뜨기 전)의 커서 위치를 미리 저장
        document.getElementById('board-file-picker-label').addEventListener('mousedown', () => {
            Boako.Board.saveEditorSelection(editor);
        });

        document.getElementById('board-file-picker').addEventListener('change', async (e) => {
            const files = [...(e.target.files || [])];
            for (const file of files) {
                await Boako.Board.handleImageInsert(file, editor);
            }
            e.target.value = '';
        });
    },

    onCategoryChange: () => {
        const cat = document.getElementById('board-input-category').value;
        const wrap = document.getElementById('board-game-search-wrap');
        if (!wrap) return;
        wrap.classList.toggle('hidden', cat !== '공략');
        if (cat !== '공략') Boako.Board.State.selectedGameName = null;
    },

    searchGames: async (query) => {
        const resultsBox = document.getElementById('board-game-search-results');
        if (!resultsBox) return;
        if (!query || query.trim().length === 0) {
            resultsBox.classList.add('hidden');
            resultsBox.innerHTML = '';
            return;
        }

        const { data } = await Boako.db.from('games').select('game_name, image_url').ilike('game_name', `%${query.trim()}%`).limit(8);

        if (!data || data.length === 0) {
            resultsBox.innerHTML = `<div class="p-3 text-xs text-slate-400 font-bold">검색 결과가 없습니다.</div>`;
            resultsBox.classList.remove('hidden');
            return;
        }

        resultsBox.innerHTML = data.map(g => `
            <div class="flex items-center gap-2 p-2 hover:bg-teal-50 cursor-pointer transition-colors" onclick="Boako.Board.selectGame('${Boako.Util.escapeJsAttr(g.game_name)}')">
                <img src="${Boako.Util.cdn(g.image_url) || ''}" class="w-6 h-6 rounded object-contain bg-slate-50 border border-slate-100">
                <span class="text-xs font-bold text-slate-700">${Boako.Util.escapeHtml(g.game_name)}</span>
            </div>
        `).join('');
        resultsBox.classList.remove('hidden');
    },

    selectGame: (name) => {
        Boako.Board.State.selectedGameName = name;
        const input = document.getElementById('board-input-game-search');
        if (input) input.value = name;
        const resultsBox = document.getElementById('board-game-search-results');
        if (resultsBox) resultsBox.classList.add('hidden');
    },

    handlePastedHtmlImages: async (html, editor) => {
        const indicator = document.getElementById('board-upload-indicator');
        if (indicator) indicator.classList.remove('hidden');

        const temp = document.createElement('div');
        temp.innerHTML = html;
        const imgs = temp.querySelectorAll('img[src^="data:image/"]');

        for (const imgEl of imgs) {
            try {
                const res = await fetch(imgEl.src);
                const blob = await res.blob();
                const file = new File([blob], 'pasted.png', { type: blob.type || 'image/png' });
                const url = await Boako.Board.uploadImage(file);
                if (url) imgEl.src = url;
                else imgEl.remove();
            } catch (err) {
                console.error('붙여넣은 이미지 처리 실패:', err);
                imgEl.remove();
            }
        }

        if (indicator) indicator.classList.add('hidden');

        // 🌟 편집창 맨 끝에 무조건 붙이던 것 → 기억해둔 커서 위치에 그대로 삽입
        const sanitized = Boako.Board.sanitizeContent(temp.innerHTML);
        const wrapper = document.createElement('span');
        wrapper.innerHTML = sanitized;
        const fragment = document.createDocumentFragment();
        let lastNode = null;
        while (wrapper.firstChild) {
            lastNode = wrapper.firstChild;
            fragment.appendChild(lastNode);
        }
        Boako.Board.insertNodeAtCursor(editor, fragment);
    },

    handleImageInsert: async (file, editor) => {
        const indicator = document.getElementById('board-upload-indicator');
        if (indicator) indicator.classList.remove('hidden');

        const url = await Boako.Board.uploadImage(file);

        if (indicator) indicator.classList.add('hidden');
        if (!url) return;

        // 🌟 강제 줄바꿈(<br>) 제거 + display:block 여백 제거 → 본문 텍스트와 같은 줄에 자연스럽게 어울리도록
        const img = document.createElement('img');
        img.src = url;
        img.style.maxWidth = '100%';
        img.style.borderRadius = '8px';
        img.style.margin = '2px 4px';
        img.style.verticalAlign = 'middle';
        Boako.Board.insertNodeAtCursor(editor, img);
    },

    saveDraft: async () => {
        const category = document.getElementById('board-input-category').value;
        const title = document.getElementById('board-input-title').value.trim();
        const editor = document.getElementById('board-input-content');
        const gameName = category === '공략' ? (Boako.Board.State.selectedGameName || null) : null;
        const content = Boako.Board.sanitizeContent(editor.innerHTML);

        try {
            const { data: postId, error } = await Boako.db.rpc('fn_save_board_draft', {
                p_post_id: Boako.Board.State.currentDraftId,
                p_category: category,
                p_title: title,
                p_content: content,
                p_image_urls: Boako.Board.State.pendingImages,
                p_game_name: gameName
            });
            if (error) throw error;
            Boako.Board.State.currentDraftId = postId;
            Boako.Util.toast('💾 임시저장되었습니다.');
        } catch (err) {
            console.error(err);
            Boako.Util.toast('❌ ' + (err.message || '임시저장에 실패했습니다.'));
        }
    },

    submitPost: async () => {
        const category = document.getElementById('board-input-category').value;
        const title = document.getElementById('board-input-title').value.trim();
        const editor = document.getElementById('board-input-content');
        const isNotice = document.getElementById('board-input-notice')?.checked || false;
        const gameName = category === '공략' ? (Boako.Board.State.selectedGameName || null) : null;

        if (!title) { Boako.Util.toast('제목을 입력해주세요.'); return; }
        if (!editor.innerText.trim() && Boako.Board.State.pendingImages.length === 0) { Boako.Util.toast('내용을 입력해주세요.'); return; }

        const content = Boako.Board.sanitizeContent(editor.innerHTML);

        try {
            let postId;
            if (Boako.Board.State.currentDraftId) {
                const { error: saveErr } = await Boako.db.rpc('fn_save_board_draft', {
                    p_post_id: Boako.Board.State.currentDraftId,
                    p_category: category,
                    p_title: title,
                    p_content: content,
                    p_image_urls: Boako.Board.State.pendingImages,
                    p_game_name: gameName
                });
                if (saveErr) throw saveErr;

                const { error: pubErr } = await Boako.db.rpc('fn_publish_board_draft', {
                    p_post_id: Boako.Board.State.currentDraftId,
                    p_is_notice: isNotice
                });
                if (pubErr) throw pubErr;

                postId = Boako.Board.State.currentDraftId;
            } else {
                const { data, error } = await Boako.db.rpc('fn_create_board_post', {
                    p_category: category,
                    p_title: title,
                    p_content: content,
                    p_is_notice: isNotice,
                    p_image_urls: Boako.Board.State.pendingImages,
                    p_game_name: gameName
                });
                if (error) throw error;
                postId = data;
            }

            if (window.sfx) window.sfx.success();
            Boako.Util.toast('✅ 게시글이 등록되었습니다!');
            Boako.Board.State.currentDraftId = null;
            await Boako.Board.openDetail(postId);

            // 🌟 등록 성공 후 오늘의 주사위 시도 (하루 1회만 실제로 지급됨, 이미 굴렸으면 조용히 무시)
            // [이전됨] Boako.Board.tryRollDailyDice() → Boako.Util.tryRollDailyDice() (util.js로 로직 이전됨)
            Boako.Util.tryRollDailyDice();
        } catch (err) {
            console.error(err);
            Boako.Util.toast('❌ ' + (err.message || '등록에 실패했습니다.'));
        }
    },

    // ========== 상세 ==========

    openDetail: async (postId) => {
        const root = document.getElementById(Boako.Board.rootId);
        if (!root) return;

        root.innerHTML = `<div class="text-center py-20 text-slate-400 font-bold">불러오는 중...</div>`;

        const { data: post, error } = await Boako.db.from('board_posts').select('*').eq('id', postId).eq('is_deleted', false).single();
        if (error || !post) {
            root.innerHTML = `<div class="text-center py-20 text-rose-400 font-bold">게시글을 찾을 수 없습니다.</div>`;
            return;
        }

        Boako.Board.State.currentPost = post;
        Boako.db.rpc('fn_increment_post_view', { p_post_id: postId });

        if (Boako.state.user) {
            const { data: myLike } = await Boako.db.from('board_likes').select('id').eq('post_id', postId).eq('user_id', Boako.state.user.id).maybeSingle();
            Boako.Board.State.myLiked = !!myLike;
        } else {
            Boako.Board.State.myLiked = false;
        }

        const { data: comments } = await Boako.db.from('board_comments').select('*').eq('post_id', postId).eq('is_deleted', false).order('created_at', { ascending: true });
        Boako.Board.State.comments = comments || [];

        const allAuthorIds = [...new Set([post.author_id, ...(comments || []).map(c => c.author_id)])];
        const [{ data: profiles }, badgeMap] = await Promise.all([
            Boako.db.from('profiles').select('id, full_name').in('id', allAuthorIds),
            Boako.Board.fetchBadgeMap(allAuthorIds)
        ]);

        const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p.full_name]));

        Boako.Board.State.badgeMap = badgeMap;
        Boako.Board.State.profileMap = profileMap;

        Boako.Board.renderDetail();
    },

    toggleLike: async () => {
        if (!Boako.state.user) { Boako.Util.toast('로그인 후 이용해주세요.'); return; }
        try {
            const { error } = await Boako.db.rpc('fn_toggle_board_like', { p_post_id: Boako.Board.State.currentPost.id });
            if (error) throw error;
            if (window.sfx) window.sfx.click();
            await Boako.Board.openDetail(Boako.Board.State.currentPost.id);
        } catch (err) {
            Boako.Util.toast('❌ ' + (err.message || '처리에 실패했습니다.'));
        }
    },

    renderAuthorLine: (authorId) => {
        const name = Boako.Board.State.profileMap?.[authorId] || '익명';
        const badges = Boako.Board.State.badgeMap[authorId] || [];
        const isMe = Boako.state.user && authorId === Boako.state.user.id;
        const badgeHtml = Boako.Board.renderBadgeIcons(badges);

        return `
            <span class="font-bold text-slate-700 ${isMe ? '' : 'cursor-pointer hover:text-teal-600 hover:underline'}"
                  ${isMe ? '' : `onclick="Boako.Board.openMessageModal('${authorId}', '${Boako.Util.escapeJsAttr((name || ''))}')"`}>${Boako.Util.escapeHtml(name)}</span>
            ${badgeHtml ? `<span class="inline-flex items-center gap-0.5 ml-1">${badgeHtml}</span>` : ''}
        `;
    },

    renderDetail: () => {
        const root = document.getElementById(Boako.Board.rootId);
        const post = Boako.Board.State.currentPost;
        const myId = Boako.state.user?.id;
        const isAuthor = myId === post.author_id;

        const topComments = Boako.Board.State.comments.filter(c => !c.parent_comment_id);
        const repliesOf = (id) => Boako.Board.State.comments.filter(c => c.parent_comment_id === id);

        const renderComment = (c, isReply) => {
            const canDelete = myId === c.author_id || Boako.Board.State.isAdmin;
            return `
                <div class="${isReply ? 'ml-8 border-l-2 border-slate-100 pl-4' : ''} py-3 ${isReply ? '' : 'border-b border-slate-100'}">
                    <div class="flex items-center justify-between mb-1 gap-3">
                        <div class="flex items-center gap-2 text-sm flex-wrap min-w-0">
                            ${Boako.Board.renderAuthorLine(c.author_id)}
                        </div>
                        <div class="flex items-center gap-3 text-[11px] font-bold text-slate-400 shrink-0">
                            <span class="font-normal whitespace-nowrap">${Boako.Board.timeAgo(c.created_at)}</span>
                            ${!isReply ? `<button onclick="Boako.Board.toggleReplyForm(${c.id})" class="hover:text-teal-600">답글</button>` : ''}
                            ${canDelete ? `<button onclick="Boako.Board.deleteComment(${c.id})" class="hover:text-rose-500">삭제</button>` : ''}
                        </div>
                    </div>
                    <p class="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">${Boako.Board.escapeHtml(c.content)}</p>
                    ${!isReply ? `<div id="reply-form-${c.id}" class="hidden mt-2"></div>` : ''}
                    ${!isReply ? repliesOf(c.id).map(r => renderComment(r, true)).join('') : ''}
                </div>
            `;
        };

        root.innerHTML = `
            <div class="max-w-3xl mx-auto">
                <button onclick="Boako.Board.renderList()" class="text-sm font-bold text-slate-400 hover:text-slate-600 mb-4">← 목록으로</button>

                <section class="section-card">
                    <div class="card-body">
                        <div class="flex items-center gap-2 mb-2">
                            ${post.is_notice ? `<span class="text-[11px] font-black bg-amber-500 text-white px-2.5 py-1 rounded-md">공지</span>` : `<span class="text-[11px] font-black bg-slate-100 text-slate-500 px-2.5 py-1 rounded-md">${Boako.Util.escapeHtml(post.category)}</span>`}
                            ${post.game_name ? `<span class="text-[11px] font-bold text-teal-600 bg-teal-50 px-2.5 py-1 rounded-md">🎲 ${Boako.Board.escapeHtml(post.game_name)}</span>` : ''}
                        </div>
                        <h1 class="text-2xl font-black text-slate-900 mb-3">${Boako.Board.escapeHtml(post.title)}</h1>
                        <div class="flex items-center justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
                            <div class="flex items-center gap-2 text-sm flex-wrap min-w-0">
                                ${Boako.Board.renderAuthorLine(post.author_id)}
                            </div>
                            <div class="flex items-center gap-3 shrink-0">
                                <span class="text-[11px] text-slate-400 whitespace-nowrap">${Boako.Board.timeAgo(post.created_at)} · 👁 ${post.view_count}</span>
                                ${isAuthor || Boako.Board.State.isAdmin ? `
                                <div class="flex gap-2 text-xs font-bold">
                                    ${(isAuthor || Boako.Board.State.isAdmin) ? `<button onclick="Boako.Board.openEditModal()" class="text-slate-400 hover:text-slate-600">수정</button>` : ''}
                                    <button onclick="Boako.Board.deletePost()" class="text-slate-400 hover:text-rose-500">삭제</button>
                                </div>` : ''}
                            </div>
                        </div>
                        <div class="prose max-w-none text-slate-800 leading-relaxed">${Boako.Board.sanitizeContent(post.content || '')}</div>

                        <div class="flex justify-center mt-6 pt-4 border-t border-slate-100">
                            ${isAuthor
                                ? `<div class="flex items-center gap-2 text-sm font-black px-6 py-2.5 rounded-xl bg-slate-50 text-slate-400 border border-slate-200">🤍 추천 ${post.like_count || 0} <span class="text-[10px] font-bold">(본인 글)</span></div>`
                                : `<button onclick="Boako.Board.toggleLike()" class="flex items-center gap-2 text-sm font-black px-6 py-2.5 rounded-xl transition-colors ${Boako.Board.State.myLiked ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-slate-50 text-slate-500 border border-slate-200 hover:bg-slate-100'}">${Boako.Board.State.myLiked ? '❤️' : '🤍'} 추천 ${post.like_count || 0}</button>`
                            }
                        </div>
                    </div>
                </section>

                <section class="section-card mt-6">
                    <div class="card-header">💬 댓글 ${Boako.Board.State.comments.length}개</div>
                    <div class="card-body">
                        <div class="flex gap-2 mb-6">
                            <input type="text" id="board-comment-input" placeholder="댓글을 입력하세요" class="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm" onkeydown="if(event.key==='Enter') Boako.Board.submitComment(null)">
                            <button onclick="Boako.Board.submitComment(null)" class="bg-slate-800 hover:bg-slate-900 text-white font-bold px-5 rounded-lg text-sm">등록</button>
                        </div>
                        <div id="board-comment-list">
                            ${topComments.length === 0 ? `<div class="text-center py-10 text-slate-400 font-bold text-sm">첫 댓글을 남겨보세요!</div>` : topComments.map(c => renderComment(c, false)).join('')}
                        </div>
                    </div>
                </section>
            </div>
        `;
    },

    toggleReplyForm: (commentId) => {
        const el = document.getElementById(`reply-form-${commentId}`);
        if (!el) return;
        if (!el.classList.contains('hidden')) {
            el.classList.add('hidden');
            el.innerHTML = '';
            return;
        }
        el.classList.remove('hidden');
        el.innerHTML = `
            <div class="flex gap-2">
                <input type="text" id="board-reply-input-${commentId}" placeholder="답글을 입력하세요" class="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-xs" onkeydown="if(event.key==='Enter') Boako.Board.submitComment(${commentId})">
                <button onclick="Boako.Board.submitComment(${commentId})" class="bg-teal-600 hover:bg-teal-700 text-white font-bold px-4 rounded-lg text-xs">등록</button>
            </div>
        `;
    },

    submitComment: async (parentId) => {
        if (!Boako.state.user) { Boako.Util.toast('로그인 후 이용해주세요.'); return; }
        const inputEl = parentId ? document.getElementById(`board-reply-input-${parentId}`) : document.getElementById('board-comment-input');
        const content = inputEl.value.trim();
        if (!content) return;

        try {
            const { error } = await Boako.db.rpc('fn_create_board_comment', {
                p_post_id: Boako.Board.State.currentPost.id,
                p_parent_comment_id: parentId,
                p_content: content
            });
            if (error) throw error;

            inputEl.value = '';
            await Boako.Board.openDetail(Boako.Board.State.currentPost.id);
        } catch (err) {
            Boako.Util.toast('❌ ' + (err.message || '댓글 등록에 실패했습니다.'));
        }
    },

    deleteComment: async (commentId) => {
        if (!confirm('댓글을 삭제하시겠어요?')) return;
        try {
            const { error } = await Boako.db.rpc('fn_delete_board_comment', { p_comment_id: commentId });
            if (error) throw error;
            await Boako.Board.openDetail(Boako.Board.State.currentPost.id);
        } catch (err) {
            Boako.Util.toast('❌ ' + (err.message || '삭제에 실패했습니다.'));
        }
    },

    deletePost: async () => {
        if (!confirm('게시글을 삭제하시겠어요?')) return;
        try {
            const { error } = await Boako.db.rpc('fn_delete_board_post', { p_post_id: Boako.Board.State.currentPost.id });
            if (error) throw error;
            Boako.Util.toast('삭제되었습니다.');
            await Boako.Board.renderList();
        } catch (err) {
            Boako.Util.toast('❌ ' + (err.message || '삭제에 실패했습니다.'));
        }
    },

    openEditModal: () => {
        const post = Boako.Board.State.currentPost;
        const modalHtml = `
            <div id="board-edit-modal-overlay" class="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4">
                <div class="bg-white rounded-2xl w-full max-w-2xl p-6 max-h-[92vh] overflow-y-auto">
                    <div class="flex justify-between items-center mb-4">
                        <h3 class="font-black text-lg">✏️ 글 수정</h3>
                        <button onclick="document.getElementById('board-edit-modal-overlay').remove()" class="text-slate-400 font-black text-xl">×</button>
                    </div>
                    <input type="text" id="board-edit-title" value="${Boako.Board.escapeHtml(post.title)}" class="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold mb-3">
                    <div class="flex justify-end mb-2">
                        <button type="button" onclick="Boako.Board.toggleStrikethrough('board-edit-content')" title="선택한 글자에 취소선 (Ctrl/Cmd+Shift+X)" class="bg-slate-600 hover:bg-slate-700 text-white text-[11px] font-black px-3 py-1.5 rounded-lg transition-colors" style="text-decoration:line-through;">S 취소선</button>
                    </div>
                    <div id="board-edit-content" contenteditable="true" class="w-full min-h-[240px] border border-slate-200 rounded-lg px-3 py-3 text-sm leading-relaxed">${Boako.Board.sanitizeContent(post.content || '')}</div>
                    <button onclick="Boako.Board.submitEdit()" class="w-full bg-teal-600 hover:bg-teal-700 text-white font-black py-3 rounded-xl mt-4">저장</button>
                </div>
            </div>
        `;
        document.getElementById('board-modal-root')?.remove();
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        // 🌟 [신규] 수정 모달 에디터에도 취소선 단축키 (Ctrl/Cmd+Shift+X) 등록
        document.getElementById('board-edit-content').addEventListener('keydown', Boako.Board.handleStrikethroughShortcut);
    },

    submitEdit: async () => {
        const title = document.getElementById('board-edit-title').value.trim();
        const content = Boako.Board.sanitizeContent(document.getElementById('board-edit-content').innerHTML);
        if (!title) { Boako.Util.toast('제목을 입력해주세요.'); return; }

        try {
            const { error } = await Boako.db.rpc('fn_update_board_post', {
                p_post_id: Boako.Board.State.currentPost.id,
                p_title: title,
                p_content: content
            });
            if (error) throw error;
            document.getElementById('board-edit-modal-overlay').remove();
            Boako.Util.toast('✅ 수정되었습니다.');
            await Boako.Board.openDetail(Boako.Board.State.currentPost.id);
        } catch (err) {
            Boako.Util.toast('❌ ' + (err.message || '수정에 실패했습니다.'));
        }
    },

    // ========== 쪽지 보내기 ==========

    openMessageModal: async (authorId, authorName) => {
        if (!Boako.state.user) { Boako.Util.toast('로그인 후 이용해주세요.'); return; }
        if (authorId === Boako.state.user.id) return;

        if (!Boako.Messenger || !Boako.Messenger.sendDirect) {
            await Boako.Util.loadScript('js/messenger.js');
        }

        const modalHtml = `
            <div id="board-msg-modal-overlay" class="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4">
                <div class="bg-white rounded-2xl w-full max-w-sm p-6">
                    <div class="flex justify-between items-center mb-4">
                        <h3 class="font-black text-base">💬 ${Boako.Util.escapeHtml(authorName)} 님에게 쪽지</h3>
                        <button onclick="document.getElementById('board-msg-modal-overlay').remove()" class="text-slate-400 font-black text-xl">×</button>
                    </div>
                    <textarea id="board-msg-input" rows="4" placeholder="메시지를 입력하세요" class="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm mb-3"></textarea>
                    <button onclick="Boako.Board.sendMessage('${authorId}', '${Boako.Util.escapeJsAttr(authorName)}')" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-2.5 rounded-xl">보내기</button>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    sendMessage: async (authorId, authorName) => {
        const content = document.getElementById('board-msg-input').value.trim();
        if (!content) return;

        const success = await Boako.Messenger.sendDirect(authorId, content, authorName);
        document.getElementById('board-msg-modal-overlay')?.remove();
        Boako.Util.toast(success ? '💬 쪽지를 보냈습니다.' : '❌ 전송에 실패했습니다.');
    }
};

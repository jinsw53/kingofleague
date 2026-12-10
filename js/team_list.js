/**
 * [TEAM LIST] 생성된 팀 목록 및 현황 대시보드
 * - 정렬 알고리즘: 1순위(전원 활동 중) -> 2순위(결원 많은 팀) -> 3순위(최신 창단 팀)
 * 🌟 가입 신청 쪽지에 sender_name_override/receiver_name_override 채우도록 수정 (안 채우면 대화방 제목이 "null 님과의 대화"로 표시되던 버그)
 * 🌟 [수정] 섹션 헤더 문구 "방명록 및 로스터" → "등록된 팀 목록" (위 배너 제목과 안 맞고 의미도 어색했음)
 * 🌟 [버그수정] 이미 소속된 팀이 있어도 "모집 마감"이 아닌 팀 카드에서는 계속 "가입 신청" 버튼이
 *    클릭 가능하게 보여서, 눌러야만(토스트 에러) 막혀있다는 걸 알게 되던 문제 — requestJoin()의
 *    실제 차단 로직과 별개로 버튼 자체도 소속돼 있으면 처음부터 비활성화 상태로 보여주도록 수정.
 */
Boako.TeamList = {
    currentPage: 1,
    itemsPerPage: 6, // 리스트가 깔끔하게 보이도록 6개 추천
    State: { teams: [] }, // 🌟 카톡 공유(shareToKakao)가 팀 데이터를 다시 조회하지 않고 바로 찾을 수 있도록 마지막 로드 결과 캐시

    init: async (containerId) => {
        const container = document.getElementById(containerId);
        if (!container) return;

        const html = `
            <div class="main-banner" style="background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);">
                <h1>👥 리그 참여 팀 목록</h1>
                <p>BOAKO 아카이브에 등록된 전설적인 팀들을 확인하고 합류하세요!</p>
            </div>

            <section class="section-card">
                <div class="card-header flex justify-between items-center">
                    <div class="flex items-center gap-3">
                        <span>등록된 팀 목록</span>
                        <span id="total-team-count" class="bg-blue-100 text-blue-700 text-xs px-3 py-1 rounded-full font-black shadow-inner">총 0개 팀</span>
                    </div>
                </div>
                
                <div class="card-body" style="background: #f8fafc; min-height: 400px; padding: 25px;">
                    <div class="flex gap-2 mb-8">
                        <div class="relative flex-1">
                            <i data-lucide="search" class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"></i>
                            <input type="text" id="team-search-input" placeholder="팀명 또는 팀장 이름으로 검색" class="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl text-sm font-bold transition-all shadow-sm">
                        </div>
                        <button onclick="Boako.TeamList.loadTeams(1)" class="bg-slate-800 text-white px-6 rounded-xl font-bold text-sm hover:bg-slate-700 transition-colors shadow-sm">검색</button>
                    </div>

                    <div id="team-grid-container" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"></div>

                    <div id="team-pagination-container" class="mt-10 flex justify-center items-center gap-4"></div>
                </div>
            </section>
        `;
        
        container.innerHTML = html;
        if(typeof lucide !== 'undefined') lucide.createIcons();

        document.getElementById('team-search-input').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') Boako.TeamList.loadTeams(1);
        });

        // 🌟 카톡 공유 딥링크(?view=team_list&post=팀명)로 들어온 경우, 검색창에 팀명을 채워서
        // 기존 검색 필터링(team_name.ilike)으로 그 팀만 바로 보여줌 — 팀 목록은 정렬/페이지네이션이라
        // together/tournament처럼 특정 카드로 스크롤하는 방식 대신 검색으로 좁히는 게 안전함.
        if (window.Boako.__deepLinkPostId) {
            document.getElementById('team-search-input').value = window.Boako.__deepLinkPostId;
            window.Boako.__deepLinkPostId = null;
        }

        await Boako.TeamList.loadTeams(1);
    },

    loadTeams: async (page = 1) => {
        Boako.TeamList.currentPage = page;
        const container = document.getElementById('team-grid-container');
        const paginationContainer = document.getElementById('team-pagination-container');
        const searchWord = document.getElementById('team-search-input').value.trim();
        const countBadge = document.getElementById('total-team-count');
        
        container.innerHTML = `<div class="col-span-full text-center py-10 text-slate-400 font-bold flex flex-col items-center gap-2"><i data-lucide="loader-2" class="w-8 h-8 animate-spin"></i>팀 목록을 정리하는 중입니다...</div>`;
        paginationContainer.innerHTML = ''; 

        try {
            // 🌟 1. 현재 페이지의 데이터 범위만 계산
            const from = (page - 1) * Boako.TeamList.itemsPerPage;
            const to = from + Boako.TeamList.itemsPerPage - 1;

            // 🌟 2. 새로 만든 뷰(View)에서 필요한 개수만큼만 가져오기
            let query = Boako.db.from('view_team_list_sorted').select('*', { count: 'exact' });

            if (searchWord) {
                query = query.or(`team_name.ilike.%${searchWord}%,leader_name.ilike.%${searchWord}%`);
            }

            // DB단에서 완벽하게 정렬 후 반환 (자바스크립트 연산 0%)
            const { data: paginatedTeams, count: totalCount, error } = await query
                .order('is_fully_active', { ascending: false }) // 1순위: 전원 활동팀 우선
                .order('member_count', { ascending: true })     // 2순위: 인원이 적은 순
                .order('created_at', { ascending: false })      // 3순위: 신생 팀 우선
                .range(from, to);

            if (error) throw error;

            if (countBadge) countBadge.innerText = `총 ${totalCount || 0}개 팀`;
            Boako.TeamList.State.teams = paginatedTeams || []; // 🌟 shareToKakao가 참조할 캐시

            if (!paginatedTeams || paginatedTeams.length === 0) {
                container.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-xl p-10 text-center flex flex-col items-center justify-center shadow-sm"><span class="text-4xl mb-3">📭</span><h4 class="font-black text-slate-600 text-lg mb-1">검색 결과 없음</h4></div>`;
                return;
            }

            // 🌟 3. 화면에 표시될 팀장들의 아바타만 따로 가져오기 (커스텀 프사 우선)
            const ownerIds = [...new Set(paginatedTeams.map(t => t.owner_id).filter(id => id))]; 
            const avatarMap = {};
            if (ownerIds.length > 0) {
                const { data: profiles } = await Boako.db.from('profiles').select('id, profile_url, custom_avatar_url').in('id', ownerIds);
                if (profiles) profiles.forEach(p => avatarMap[p.id] = (p.custom_avatar_url || p.profile_url)?.replace('http://', 'https://'));
            }

            // 🌟 4. HTML 렌더링 (숫자 표기 제거 & HOT 배지 추가)
            let listHtml = '';
            paginatedTeams.forEach(team => {
                const logoSrc = team.logo_url || 'https://placehold.co/150x150?text=NO+LOGO';
                const teamMotto = team.team_motto || '각오 한마디가 없습니다.';
                const leaderName = team.leader_name || '팀장 미지정';
                const leaderAvatar = avatarMap[team.owner_id] || 'https://placehold.co/50x50?text=Profile';
                
                const currentTo = team.member_count || 0;
                const isFull = currentTo >= 4;
                // 🌟 [버그수정] 이미 소속된 팀이 있어도 "모집 마감"이 아닌 팀 카드에서는 계속
                // "가입 신청" 버튼이 클릭 가능하게 보여서, 눌러야만(토스트 에러) 막혀있다는 걸
                // 알게 되던 문제 — requestJoin()의 실제 차단 로직과 별개로 버튼 자체도 처음부터
                // 비활성화 상태로 보여주도록 수정.
                const alreadyInTeam = !!Boako.state.team;

                // 🌟 [추가된 로직] 전원이 활동 중인 팀(is_fully_active === 1)이면 HOT 배지 표시!
                const isHot = team.is_fully_active === 1;
                const hotBadge = isHot 
                    ? `<span class="bg-gradient-to-r from-red-500 to-orange-400 text-white px-2 py-0.5 rounded text-[10px] font-black ml-2 shadow-sm animate-pulse">🔥 HOT</span>` 
                    : '';

                // 🌟 [수정된 로직] 촌스러운 숫자 표기(🔥0명) 삭제하고 깔끔하게 TO만 보여줌
                const toBadge = isFull 
                    ? `<span class="absolute top-[116px] right-4 z-20 inline-block w-[84px] text-center whitespace-nowrap py-1 rounded-md text-[11px] font-black tracking-tight shadow-sm bg-slate-100 text-slate-500 border border-slate-200">마감 (${currentTo}/4)</span>`
                    : `<span class="absolute top-[116px] right-4 z-20 inline-block w-[84px] text-center whitespace-nowrap py-1 rounded-md text-[11px] font-black tracking-tight shadow-sm bg-blue-50 text-blue-600 border border-blue-200 animate-pulse">모집 중 (${currentTo}/4)</span>`;

                let actionBtn;
                if (isFull) {
                    actionBtn = `<button disabled class="w-full mt-3 bg-slate-100 text-slate-400 py-2.5 rounded-xl font-bold text-sm cursor-not-allowed border border-slate-200 text-center tracking-wide">모집 마감</button>`;
                } else if (alreadyInTeam) {
                    actionBtn = `<button disabled title="이미 소속된 팀이 있습니다. 이적을 원하시면 먼저 탈퇴해 주세요." class="w-full mt-3 bg-slate-100 text-slate-400 py-2.5 rounded-xl font-bold text-sm cursor-not-allowed border border-slate-200 text-center tracking-wide">가입 신청 불가</button>`;
                } else {
                    actionBtn = `<button onclick="Boako.TeamList.requestJoin('${Boako.Util.escapeJsAttr(team.team_name)}', '${Boako.Util.escapeJsAttr(leaderName)}', ${team.id})" class="w-full mt-3 bg-slate-900 hover:bg-blue-600 text-white py-2.5 rounded-xl font-bold text-sm transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5 tracking-wide text-center">가입 신청</button>`;
                }

                // 🌟 모집 마감된 팀은 공유할 이유가 없으니(더 이상 못 들어오니) 모집 중일 때만 공유 버튼 노출
                const shareBtn = !isFull
                    ? `<button onclick="Boako.TeamList.shareToKakao(${team.id})" class="shrink-0 w-7 h-7 rounded-full bg-yellow-50 hover:bg-yellow-100 flex items-center justify-center text-sm transition-colors" title="카톡으로 공유">💬</button>`
                    : '';

                listHtml += `
                    <div class="relative bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-xl transition-all duration-300 transform hover:-translate-y-2 hover:scale-[1.02] group flex flex-col">
                        <div class="h-32 bg-slate-50 border-b border-slate-100 flex items-center justify-center relative overflow-hidden p-4">
                            <div class="absolute inset-0 opacity-5 bg-center bg-cover blur-sm transition-transform duration-500 group-hover:scale-110" style="background-image: url('${Boako.Util.cdn(logoSrc)}')"></div>
                            <img src="${Boako.Util.cdn(logoSrc)}" class="h-full w-full object-contain relative z-10 drop-shadow-md" onerror="this.src='https://placehold.co/150x150?text=NO+LOGO'">
                        </div>
                        ${toBadge}
                        <div class="p-5 flex-1 flex flex-col">
                            
                            <div class="flex items-center mb-1">
                                <h3 class="text-xl font-black text-slate-800 group-hover:text-blue-600 transition-colors line-clamp-1">${Boako.Util.escapeHtml(team.team_name)}</h3>
                                ${hotBadge}
                            </div>
                            
                            <p class="text-sm text-blue-500 font-bold italic mb-4 line-clamp-2 leading-relaxed">"${teamMotto}"</p>
                            
                            <div class="mt-auto pt-4 border-t border-slate-100 flex flex-col gap-2">
                                <div class="flex justify-between items-center gap-2">
                                    <div class="flex items-center gap-2 min-w-0 flex-1">
                                        <div class="shrink-0 w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center overflow-hidden border border-slate-300 shadow-sm">
                                            <img src="${Boako.Util.cdn(leaderAvatar)}" class="w-full h-full object-cover">
                                        </div>
                                        <span class="text-xs font-black text-slate-600 truncate min-w-0" title="${Boako.Util.escapeHtml(leaderName)}">${Boako.Util.escapeHtml(leaderName)}</span>
                                    </div>
                                    <div class="flex items-center gap-2 shrink-0">
                                        ${shareBtn}
                                    </div>
                                </div>
                                ${actionBtn}
                            </div>
                        </div>
                    </div>
                `;
            });

            container.innerHTML = listHtml;
            Boako.TeamList.renderPagination(totalCount);

        } catch (err) {
            console.error("팀 목록 로드 실패:", err);
            container.innerHTML = `<div class="col-span-full text-center py-10 text-red-500 font-bold text-sm bg-red-50 rounded-xl">데이터를 불러오는 중 오류가 발생했습니다.</div>`;
        }
    },

    // 🌟 카톡 공유 — 팀을 피드 템플릿으로 공유. postId 자리엔 팀 ID 대신 팀명을 실어서,
    // 받는 사람이 링크를 열면 team_list.js가 검색창에 팀명을 채워 그 팀만 바로 보여줌
    // (팀 목록은 정렬/페이지네이션이 있어서 ID로 특정 카드에 스크롤하는 방식이 안 맞음).
    shareToKakao: (teamId) => {
        const team = Boako.TeamList.State.teams.find(t => t.id === teamId);
        if (!team) return;
        const currentTo = team.member_count || 0;
        Boako.Util.shareToKakao({
            title: `[${team.team_name}] 팀원을 모집합니다`,
            description: `${team.team_motto ? `"${team.team_motto}" · ` : ''}👥 ${currentTo}/4명 · 팀장 ${team.leader_name || '미지정'}`,
            imageUrl: team.logo_url || 'https://placehold.co/150x150?text=NO+LOGO',
            view: 'team_list',
            postId: team.team_name,
            buttonTitle: '팀 보러가기'
        });
    },

    renderPagination: (totalCount) => {
        const container = document.getElementById('team-pagination-container');
        const totalPages = Math.ceil(totalCount / Boako.TeamList.itemsPerPage);
        
        if (totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        const isFirstPage = Boako.TeamList.currentPage === 1;
        const isLastPage = Boako.TeamList.currentPage === totalPages;

        const prevDisabledClass = isFirstPage ? 'opacity-30 cursor-not-allowed' : 'hover:bg-slate-200 cursor-pointer shadow-sm';
        const nextDisabledClass = isLastPage ? 'opacity-30 cursor-not-allowed' : 'hover:bg-slate-200 cursor-pointer shadow-sm';
        
        const prevClick = isFirstPage ? '' : `onclick="Boako.TeamList.loadTeams(${Boako.TeamList.currentPage - 1})"`;
        const nextClick = isLastPage ? '' : `onclick="Boako.TeamList.loadTeams(${Boako.TeamList.currentPage + 1})"`;

        container.innerHTML = `
            <button ${prevClick} class="w-10 h-10 flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 transition-all ${prevDisabledClass}"><i data-lucide="chevron-left" class="w-5 h-5"></i></button>
            <span class="text-sm font-black text-slate-700 mx-2 bg-slate-100 px-4 py-2 rounded-xl">${Boako.TeamList.currentPage} <span class="text-slate-400">/ ${totalPages}</span></span>
            <button ${nextClick} class="w-10 h-10 flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 transition-all ${nextDisabledClass}"><i data-lucide="chevron-right" class="w-5 h-5"></i></button>
        `;
        
        if(typeof lucide !== 'undefined') lucide.createIcons();
    },

    requestJoin: async (teamName, leaderName, teamId) => {
        if (!Boako.state.user) {
            Boako.Util.toast("카카오 로그인이 필요합니다.");
            return;
        }
        if (Boako.state.team) {
            Boako.Util.toast("❌ 현재 소속된 팀이 있습니다. 이적을 원하시면 먼저 탈퇴해 주세요.");
            return;
        }
        // 🌟 같은 팀 재가입 30일 제한: 예전엔 신청 쪽지는 그냥 나가고 팀장이 수락할 때서야 막혀서,
        //    신청자는 왜 안 되는지 모른 채 "가입이 막혔다"고 느꼈음 → 신청 단계에서 바로 안내.
        try {
            const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
            const { data: recentLeave } = await Boako.db
                .from('team_members')
                .select('left_at')
                .eq('team_id', teamId)
                .eq('player_name', Boako.state.user.nickname)
                .eq('is_active', false)
                .gt('left_at', since)
                .order('left_at', { ascending: false })
                .limit(1);
            if (recentLeave && recentLeave.length > 0) {
                const until = new Date(new Date(recentLeave[0].left_at).getTime() + 30 * 24 * 60 * 60 * 1000);
                Boako.Util.toast(`❌ [${teamName}] 팀은 탈퇴·방출 후 30일이 지나야 다시 가입할 수 있어요. (${until.getMonth() + 1}월 ${until.getDate()}일부터 가능)`);
                return;
            }
        } catch (e) { console.warn('재가입 제한 확인 실패:', e); }

        if (!confirm(`[${teamName}] 팀장(${leaderName})님에게 가입 신청 쪽지를 보내시겠습니까?`)) return;

        try {
            const { data: leaderProfile, error: profileErr } = await Boako.db
                .from('profiles')
                .select('id')
                .eq('full_name', leaderName)
                .single();

            if (profileErr || !leaderProfile) throw new Error("팀장 정보를 찾을 수 없습니다.");

            const payload = {
                sender_id: Boako.state.user.id,
                sender_name_override: Boako.state.user.nickname, // 🌟 안 채우면 대화방 제목이 "null 님과의 대화"로 뜨는 원인이었음
                receiver_id: leaderProfile.id,
                receiver_name_override: leaderName, // 🌟 마찬가지로 필수
                content: JSON.stringify({
                    text: `👋 안녕하세요! [${teamName}] 팀에 가입을 신청합니다!`,
                    team_id: teamId,
                    team_name: teamName
                }),
                action_type: 'TEAM_JOIN' 
            };

            const { error: msgErr } = await Boako.db.from('messages').insert([payload]);
            if (msgErr) throw msgErr;

            Boako.Util.toast("🎉 성공! 팀장에게 가입 신청 쪽지가 발송되었습니다.");

        } catch (err) {
            console.error("가입 신청 실패:", err);
            Boako.Util.toast("❌ 쪽지 발송 실패: " + err.message);
        }
    }
};

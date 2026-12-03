/**
 * ==============================================================================
 * [BOAKO INVENTORY SYSTEM - V4.0 FINAL]
 * ==============================================================================
 * 
 * 주요 해결 과제:
 * 1. 타입 불일치 해결: DB의 숫자(1)와 JSONB의 문자열("1") 비교 오류 완벽 차단
 * 2. 데이터 유효성 검사: DB 데이터가 배열이 아닌 경우(null, 숫자 등) 자동 복구
 * 3. 스마트 아이콘: 이미지 URL과 이모지를 자동 판별하여 최적화된 HTML 출력
 * 4. 사용자 피드백: 장착/해제 시 컨펌창(Confirm)을 통한 오클릭 방지
 * 5. 🌟 업적 배지(achv_<code>_<user_achievements.id>): achievements.js의 renderBadgeHTML로 위임
 *    (시즌 로고/게임 로고 합성, 정사각형 강제 없이 배경 원본 비율 유지)
 * 6. 🌟 [전체 배지 통일] 일반 아이템 아이콘/서포터즈 유니폼 배지도 정사각형·원형 강제 없이
 *    높이만 고정하고 폭은 원본 비율 그대로(auto) — 업적 배지와 동일한 원칙 적용
 * 7. 🌟 [버그수정] 만료된 서포터즈 배지가 "장착하기" 버튼을 눌러 그대로 장착되던 문제 —
 *    화면에는 "만료됨" 표시만 하고 실제 클릭은 막지 않고 있었음. 만료된 서포터즈는 버튼 자체를
 *    비활성화하고, useItem() 안에서도 DB의 최신 expires_at을 다시 확인해서 이중으로 차단.
 */

Boako.Inventory = {

    /**
     * [함수] 아이콘 HTML 생성기
     * 아이콘 데이터가 이미지 주소인지 이모지인지 판단하여 적절한 태그를 반환합니다.
     */
    getIconHTML: function(icon, size) {
        if (!icon) return `<span style="font-size:${size};">❓</span>`;

        // 문자열이 'http'로 시작하면 <img> 태그로 생성 (🌟 정사각형 강제 금지: 높이만 고정, 폭은 원본 비율)
        if (icon.startsWith('http')) {
            return `<img src="${Boako.Util.cdn(icon)}" style="height:${size}; width:auto; object-fit:contain; display:block;">`;
        }
        // 그렇지 않으면 일반 텍스트(이모지)로 생성
        else {
            return `<span style="font-size:${size}; line-height:1; display:block;">${icon}</span>`;
        }
    },

    /**
     * [함수] 서포터즈 유니폼 배지 HTML 생성기
     * 시즌 유니폼 이미지(있으면) 또는 코드로 그린 기본 실루엣 위에 팀 로고를 겹쳐 보여줍니다.
     */
    getUniformBadgeHTML: function(item, size) {
        const opacity = item.isExpired ? 'opacity:0.4;' : '';

        // 🌟 정사각형 강제 금지: 유니폼 이미지가 있으면 실제 img 태그로 그려서 원본 비율 그대로(높이만 고정, 폭 자동)
        //    유니폼 이미지가 없을 때의 실루엣 SVG는 원래부터 1:1 벡터(viewBox 100x100)라 정사각형처럼 보이는 게 자연스러움
        const uniformContent = item.uniformImage
            ? `<img src="${Boako.Util.cdn(item.uniformImage)}" style="height:100%; width:auto; display:block;">`
            : `<svg height="${size}" viewBox="0 0 100 100" style="display:block;">
                <path d="M50 22 L60 22 L74 30 L68 42 L60 37 L60 78 L40 78 L40 37 L32 42 L26 30 L40 22 Z" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2"/>
              </svg>`;

        return `
            <div style="height:${size}; position:relative; display:inline-flex; align-items:center; justify-content:center; ${opacity}">
                ${uniformContent}
                ${item.teamLogo ? `
                    <img src="${Boako.Util.cdn(item.teamLogo)}" style="position:absolute; top:48%; left:50%; transform:translate(-50%,-50%); width:42%; height:42%; object-fit:contain;">
                ` : ''}
            </div>
        `;
    },

    /**
     * [함수] 인벤토리 로드 및 전체 렌더링
     * 프로필의 장착 슬롯과 가방의 아이템 리스트를 화면에 그립니다.
     */
    injectZoomStyle: function() {
        if (document.getElementById('badge-zoom-style')) return;
        const style = document.createElement('style');
        style.id = 'badge-zoom-style';
        style.innerHTML = `
            .badge-zoom-wrap { display:inline-block; position:relative; transition: transform .18s ease; transform-origin:center; cursor:help; }
            .badge-zoom-wrap:hover { z-index:999; }
            .badge-zoom-sm:hover { transform: scale(3); }
            .badge-zoom-md:hover { transform: scale(1.8); }
        `;
        document.head.appendChild(style);
    },

    loadItems: async function() {
        Boako.Inventory.injectZoomStyle();
        // 로그인 체크
        if (!Boako.state.user) {
            console.error("사용자 정보가 없습니다. 로그인을 확인하세요.");
            return;
        }
        // 🌟 업적 배지 합성 렌더링에 필요 (없으면 로드)
        if (!Boako.Achievements) await Boako.Util.loadScript('js/achievements.js');

        const badgeArea = document.getElementById('equipped-badges'); // 장착 슬롯 영역
        const listArea = document.getElementById('inventory-list');   // 가방 목록 영역

        try {
            // --- 1단계: 프로필 정보(배지 슬롯) 가져오기 ---
            const { data: profile, error: pError } = await Boako.db
                .from('profiles')
                .select('equipped_badges, unlocked_badge_slots')
                .eq('id', Boako.state.user.id)
                .single();

            if (pError) throw pError;

            /**
             * 🛡️ [타입 세탁기]
             * DB의 equipped_badges가 ["1"] 형태든 [1] 형태든, 혹은 그냥 숫자 1이든
             * 무조건 자바스크립트에서 다루기 쉬운 '문자열 배열'로 변환합니다.
             */
            let equippedIds = [];
            if (profile && profile.equipped_badges) {
                if (Array.isArray(profile.equipped_badges)) {
                    equippedIds = profile.equipped_badges.map(id => String(id));
                } else {
                    // 배열이 아닌 단일 값(숫자 등)이 들어있을 경우 배열로 감싸줌
                    equippedIds = [String(profile.equipped_badges)];
                }
            }
            
            // 해금된 슬롯 수 (데이터가 없으면 기본 1개)
            const maxSlots = profile.unlocked_badge_slots || 1;

            // --- 2단계: 유저 인벤토리 아이템 가져오기 (FK 없이 수동 조인) ---
            const { data: myItems, error: iError } = await Boako.db
                .from('inventory')
                .select('id, item_id, quantity, expires_at, season_no, meta')
                .eq('user_id', Boako.state.user.id);

            if (iError) throw iError;

            // 서포터즈/업적 배지가 아닌 일반 아이템들의 상점 정보를 별도로 조회해서 합침
            // (업적 배지는 achievements 테이블에서 직접 이름/배경/오버레이 정보를 가져오므로 shop_items 조회 불필요)
            const normalItemIds = [...new Set((myItems || [])
                .filter(row => !(row.item_id && (row.item_id.startsWith('item_supporter_badge_') || row.item_id.startsWith('achv_'))))
                .map(row => row.item_id))];

            let shopItemsMap = {};
            if (normalItemIds.length > 0) {
                const { data: shopRows } = await Boako.db.from('shop_items').select('item_id, name, icon, item_type').in('item_id', normalItemIds);
                (shopRows || []).forEach(s => { shopItemsMap[s.item_id] = s; });
            }
            (myItems || []).forEach(row => { row.shop_items = shopItemsMap[row.item_id] || null; });

            // --- 2-1단계: 서포터즈 배지 팀/시즌 정보 미리 조회 ---
            const supporterRows = (myItems || []).filter(row => row.item_id && row.item_id.startsWith('item_supporter_badge_'));
            const supporterTeamIds = [...new Set(supporterRows.map(row => Number(row.item_id.split('_').pop())))];
            const supporterSeasonNos = [...new Set(supporterRows.map(row => row.season_no).filter(Boolean))];

            let teamsMap = {};
            if (supporterTeamIds.length > 0) {
                const { data: teamsData } = await Boako.db.from('teams').select('id, team_name, logo_url').in('id', supporterTeamIds);
                (teamsData || []).forEach(t => { teamsMap[t.id] = t; });
            }

            let seasonsMap = {};
            if (supporterSeasonNos.length > 0) {
                const { data: seasonsData } = await Boako.db.from('seasons').select('season_no, uniform_image_url').in('season_no', supporterSeasonNos);
                (seasonsData || []).forEach(s => { seasonsMap[s.season_no] = s; });
            }

            // 데이터 분류를 위한 바구니 준비
            const equippedList = []; // 장착된 배지들
            const bagList = [];      // 가방에 남은 아이템들

            // --- 3단계: 장착 여부에 따른 리스트 분류 (업적 배지 합성 때문에 비동기 처리) ---
            for (const row of (myItems || [])) {
                const isSupporter = row.item_id && row.item_id.startsWith('item_supporter_badge_');
                const isAchievement = row.item_id && row.item_id.startsWith('achv_');

                let itemData;
                if (isSupporter) {
                    const teamId = Number(row.item_id.split('_').pop());
                    const team = teamsMap[teamId];
                    const season = seasonsMap[row.season_no];
                    const isExpired = row.expires_at && new Date(row.expires_at) < new Date();

                    itemData = {
                        inv_id: String(row.id),
                        name: team ? `${team.team_name} 서포터즈` : '서포터즈 배지',
                        type: 'SUPPORTER',
                        quantity: row.quantity,
                        isSupporter: true,
                        teamLogo: team ? team.logo_url : null,
                        uniformImage: season ? season.uniform_image_url : null,
                        expiresAt: row.expires_at,
                        isExpired: isExpired
                    };
                } else if (isAchievement) {
                    // 🌟 업적 배지: achv_<code>_<user_achievements.id> — 획득마다 별도 인스턴스
                    const parsed = Boako.Achievements.parseAchievementItemId(row.item_id);
                    const achievement = parsed ? await Boako.Achievements.getAchievementByCode(parsed.code) : null;
                    // 🌟 [버그수정] 'OO' 자리표시자를 게임 이름으로 치환 ("OO매니아 (동) (아크 노바)" → "아크 노바 매니아 (동)")
                    const displayName = achievement ? Boako.Achievements.displayName(achievement, row.meta, row.season_no) : '업적 배지';

                    itemData = {
                        inv_id: String(row.id),
                        name: displayName,
                        type: 'BADGE',
                        quantity: row.quantity,
                        isSupporter: false,
                        isAchievement: true,
                        // 🌟 업적 설명 툴팁 (이름 + 설명)
                        tip: achievement ? Boako.Achievements.tooltipText(achievement, row.meta, row.season_no) : null,
                        // 🌟 배경 원본 비율 유지(정사각형 강제 X) + 시즌 로고/게임 로고 합성까지 끝난 완성 HTML
                        badgeHtmlSm: await Boako.Achievements.renderBadgeHTML(row.item_id, row.season_no, row.meta, 22),
                        badgeHtmlMd: await Boako.Achievements.renderBadgeHTML(row.item_id, row.season_no, row.meta, 48)
                    };
                } else {
                    const info = row.shop_items;
                    if (!info) continue; // 상점 정보가 없는 데이터는 패스

                    itemData = {
                        inv_id: String(row.id),
                        name: info.name,
                        icon: info.icon,
                        type: info.item_type,
                        quantity: row.quantity,
                        isSupporter: false
                    };
                }

                // 프로필 장착 배열에 내 인벤토리 고유 ID가 들어있는지 확인
                if (equippedIds.includes(itemData.inv_id)) {
                    equippedList.push(itemData);
                } else {
                    bagList.push(itemData);
                }
            }

            // --- 4단계: 장착 슬롯 화면 그리기 ---
            let badgeHTML = `
                <div style="margin-bottom:15px; border-bottom:1px solid #f1f5f9; padding-bottom:10px;">
                    <p style="font-size:13px; color:#475569; font-weight:800;">
                        🛡️ 장착된 배지 <span style="color:#10b981;">(${equippedList.length}/${maxSlots})</span>
                    </p>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:12px; min-height:60px; align-items:center;">
            `;

            if (equippedList.length === 0) {
                badgeHTML += `<p style="color:#cbd5e1; font-size:13px; padding-left:5px;">장착된 배지가 없습니다.</p>`;
            } else {
                badgeHTML += equippedList.map(b => `
                    <div onclick="Boako.Inventory.unequip('${b.inv_id}')" ${b.tip ? `data-achv-tip="${Boako.Util.escapeHtml(b.tip)}"` : ''} 
                         style="background:white; border:2px solid #10b981; border-radius:50px; padding:8px 18px; display:flex; align-items:center; gap:10px; cursor:pointer; box-shadow:0 4px 6px -1px rgba(0,0,0,0.1); transition:transform 0.2s;"
                         onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
                        <div class="badge-zoom-wrap badge-zoom-sm">${b.isSupporter ? this.getUniformBadgeHTML(b, '22px') : (b.isAchievement ? b.badgeHtmlSm : this.getIconHTML(b.icon, '22px'))}</div>
                        <span style="font-weight:800; font-size:14px; color:#064e3b;">${Boako.Util.escapeHtml(b.name)}</span>
                    </div>
                `).join('');
            }
            badgeHTML += `</div>`;
            badgeArea.innerHTML = badgeHTML;

            // --- 5단계: 가방 아이템 목록 그리기 ---
            if (bagList.length === 0) {
                listArea.innerHTML = `
                    <div style="text-align:center; padding:60px 0; color:#94a3b8;">
                        <div style="font-size:40px; margin-bottom:10px;">🎒</div>
                        <p>가방이 비어 있습니다.</p>
                    </div>
                `;
            } else {
                let bagHTML = `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(120px, 1fr)); gap:16px;">`;
                bagHTML += bagList.map(item => {
                    const expiryLabel = item.isSupporter
                        ? `<div style="font-size:10px; font-weight:700; color:${item.isExpired ? '#ef4444' : '#94a3b8'}; margin-bottom:8px;">${item.isExpired ? '만료됨' : new Date(item.expiresAt).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' }) + '까지'}</div>`
                        : '';

                    return `
                    <div ${item.tip ? `data-achv-tip="${Boako.Util.escapeHtml(item.tip)}"` : ''} style="background:white; border:1px solid #e2e8f0; border-radius:16px; padding:20px 10px; text-align:center; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                        <div style="height:60px; display:flex; align-items:center; justify-content:center; margin-bottom:12px; position:relative;">
                            <div class="badge-zoom-wrap badge-zoom-md">${item.isSupporter ? this.getUniformBadgeHTML(item, '48px') : (item.isAchievement ? item.badgeHtmlMd : this.getIconHTML(item.icon, '48px'))}</div>
                            ${item.quantity > 1 ? `
                                <span style="position:absolute; bottom:0; right:15%; background:#ef4444; color:white; font-size:11px; font-weight:900; padding:2px 7px; border-radius:10px; border:2px solid white;">
                                    x${item.quantity}
                                </span>
                            ` : ''}
                        </div>
                        <div style="font-size:13px; font-weight:800; color:#1e293b; margin-bottom:6px; height:36px; display:flex; align-items:center; justify-content:center; word-break:keep-all; padding:0 5px;">
                            ${Boako.Util.escapeHtml(item.name)}
                        </div>
                        ${expiryLabel}
                        ${item.isSupporter && item.isExpired
                            ? `<button disabled style="width:100%; padding:9px; font-size:12px; font-weight:800; background:#e2e8f0; color:#94a3b8; border:none; border-radius:8px; cursor:not-allowed;">만료됨</button>`
                            : `<button style="width:100%; padding:9px; font-size:12px; font-weight:800; background:${item.isSupporter ? '#8b5cf6' : (item.type === 'BADGE' ? '#10b981' : '#f59e0b')}; color:white; border:none; border-radius:8px; cursor:pointer;"
                                onclick="Boako.Inventory.useItem('${item.inv_id}', '${item.type}')">
                            ${item.isSupporter || item.type === 'BADGE' ? '장착하기' : '사용하기'}
                        </button>`}
                    </div>
                `}).join('');
                bagHTML += `</div>`;
                listArea.innerHTML = bagHTML;
            }

        } catch (err) {
            console.error("인벤토리 로딩 오류:", err);
            badgeArea.innerHTML = "데이터 연동 중 오류 발생";
        }
    },

    /**
     * [함수] 아이템 사용 및 장착 처리
     */
    useItem: async function(inventoryId, itemType) {
        if (itemType !== 'BADGE' && itemType !== 'SUPPORTER') {
            alert("소모성 아이템은 현재 사용할 수 없습니다.");
            return;
        }

        // 🌟 [버그수정] 만료된 서포터즈 배지가 그대로 장착되던 문제 — 화면 목록은 로드 시점 스냅샷이라
        // 오래 열어두면 그 사이 만료될 수 있으므로, 장착 직전에 DB에서 만료 시각을 다시 한번 확인.
        if (itemType === 'SUPPORTER') {
            try {
                const { data: invRow } = await Boako.db.from('inventory').select('expires_at').eq('id', inventoryId).single();
                if (invRow?.expires_at && new Date(invRow.expires_at) < new Date()) {
                    alert("만료된 배지는 장착할 수 없습니다.");
                    this.loadItems(); // 화면을 새로고침해서 만료 상태(비활성 버튼)를 반영
                    return;
                }
            } catch (e) {
                console.error('배지 만료 여부 재확인 실패:', e);
            }
        }

        // 🌟 확인 창 띄우기
        if (!confirm("이 배지를 장착하시겠습니까?")) return;

        try {
            // 최신 슬롯 정보 조회
            const { data: profile } = await Boako.db.from('profiles').select('equipped_badges, unlocked_badge_slots').eq('id', Boako.state.user.id).single();
            
            let equipped = Array.isArray(profile.equipped_badges) ? profile.equipped_badges : [];
            const maxSlots = profile.unlocked_badge_slots || 1;

            // 슬롯 초과 체크
            if (equipped.length >= maxSlots) {
                alert(`장착 슬롯이 부족합니다! (현재 최대 ${maxSlots}개)`);
                return;
            }

            // 중복 장착 방지 (이미 배열에 있다면 무시)
            if (equipped.map(id => String(id)).includes(String(inventoryId))) return;

            // 새로운 장착 목록 생성 (기존 목록 + 신규 ID)
            const newEquipped = [...equipped, String(inventoryId)];
            
            // 1. 프로필 테이블 업데이트 (JSONB 배열 갱신)
            await Boako.db.from('profiles').update({ equipped_badges: newEquipped }).eq('id', Boako.state.user.id);
            
            // 2. 인벤토리 테이블 업데이트 (TRUE로 변경)
            await Boako.db.from('inventory').update({ is_equipped: true }).eq('id', inventoryId);

            this.loadItems(); // 화면 새로고침
            if (Boako.Auth && typeof Boako.Auth.loadWidgetBadges === 'function') Boako.Auth.loadWidgetBadges();

        } catch (err) {
            console.error("장착 중 오류:", err);
            alert("장착 처리에 실패했습니다.");
        }
    },

    /**
     * [함수] 배지 해제 처리
     */
    unequip: async function(inventoryId) {
        if (!confirm("이 배지를 장착 해제하시겠습니까?")) return;

        try {
            const { data: profile } = await Boako.db.from('profiles').select('equipped_badges').eq('id', Boako.state.user.id).single();
            let equipped = Array.isArray(profile.equipped_badges) ? profile.equipped_badges : [];

            // 배열에서 해당 ID만 제외 (필터링)
            const newEquipped = equipped.filter(id => String(id) !== String(inventoryId));

            // 1. 프로필 테이블 업데이트 (JSONB 배열 갱신)
            await Boako.db.from('profiles').update({ equipped_badges: newEquipped }).eq('id', Boako.state.user.id);
            
            // 2. 인벤토리 테이블 업데이트 (FALSE로 변경)
            await Boako.db.from('inventory').update({ is_equipped: false }).eq('id', inventoryId);

            this.loadItems(); // 화면 새로고침
            if (Boako.Auth && typeof Boako.Auth.loadWidgetBadges === 'function') Boako.Auth.loadWidgetBadges();

        } catch (err) {
            console.error("해제 중 오류:", err);
            alert("해제 처리에 실패했습니다.");
        }
    }
};

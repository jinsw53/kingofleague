/**
 * [MESSENGER - V3.6] 아카이브 통신망
 * - 대항전 소통채널 우측 패널 통합 렌더링 (모달 완전 제거)
 * - grandprix_match_chats 테이블 & messages 테이블 이원화 처리 완료
 * - 🌟 [V3.5 업데이트] 일정 조율 투표(POLL) 데이터 통합 렌더링 시스템 탑재
 * - 🌟 [V3.6 업데이트] 챌린지(4대4 로스터전) 전용 그룹채팅방 추가 — 챌린지 1건당 방 1개, 양 팀 로스터 전원 참여
 * - 🌟 [V3.7 업데이트] 라이벌전 수락 시 오늘의 주사위 시도 (팀 리그 외 활동, 하루 1회)
 */
Boako.Messenger = {
    unreadCount: 0,
    chatRooms: {},       
    currentRoomId: null, 
    realtimeChannels: [], 

    // 🌟 [추가] 대항전 다수결 투표 브릿지 (달력 모달 호출기)
   openMatchPoll: async (roomId) => {
        const room = Boako.Messenger.chatRooms[roomId];
        if (!room || !room.isMatchChannel) return;
        
        // 🚨 [핵심 추가] 이미 일정이 확정된 방이면 모달 오픈 자체를 강제 차단
        if (room.isConfirmed) {
            Boako.Util.toast("이미 일정이 최종 확정되어 투표를 진행할 수 없습니다.");
            return;
        }

        Boako.Match.Chat.currentSeason = room.seasonNo;
        Boako.Match.Chat.currentGame = room.gameName;
        Boako.Match.Chat.currentEntryCount = room.entryCount || 2;
        
        Boako.Match.Chat.openPollModal();
    },

    fetchUnreadCount: async () => {
        if (!Boako.state.user) return 0;
        try {
            const { count, error } = await Boako.db
                .from('messages')
                .select('*', { count: 'exact', head: true })
                .eq('receiver_id', Boako.state.user.id)
                .eq('is_read', false);
            if (error) throw error;
            Boako.Messenger.unreadCount = count || 0;
            return count;
        } catch (err) { return 0; }
    },

    loadChatRooms: async () => {
        Boako.Messenger.chatRooms = {};
        const myId = Boako.state.user.id;
        const matchReadStorage = JSON.parse(localStorage.getItem('boako_match_read') || '{}');

        // 1. [대항전] 내가 출전 중인 본선 채널 방 생성 및 메시지/투표 로드
        try {
            const { data: finalGames } = await Boako.db.from('grandprix_games').select('game_name, season_no, entry_count').eq('status', 'FINAL');
            if (finalGames && finalGames.length > 0) {
                const finalGameNames = finalGames.map(g => g.game_name);
                const { data: myEntries } = await Boako.db.from('grandprix_entries')
                    .select('game_name, season_no').eq('player_name', Boako.state.user.nickname).eq('is_finalized', true).in('game_name', finalGameNames);
                
                if (myEntries && myEntries.length > 0) {
                    const validRoomIds = [];
                    myEntries.forEach(entry => {
                        const dbRoomId = `${entry.season_no}_${entry.game_name}`;
                        const uiRoomId = `match_channel_${dbRoomId}`;
                        const gameInfo = finalGames.find(g => g.game_name === entry.game_name);
                        validRoomIds.push(dbRoomId);
                        
                        Boako.Messenger.chatRooms[uiRoomId] = {
                            id: uiRoomId,
                            isMatchChannel: true, 
                            seasonNo: entry.season_no,
                            gameName: entry.game_name,
                            entryCount: gameInfo ? gameInfo.entry_count : 2,
                            dbRoomId: dbRoomId,
                            title: `[${entry.game_name}] 소통 채널`,
                            badge: `<span class="bg-indigo-100 text-indigo-600 text-[10px] px-2 py-0.5 rounded font-black ml-2">대항전</span>`,
                            lastMessage: '채널이 개설되었습니다. 자유롭게 소통하세요.',
                            lastTime: new Date(0).toISOString(), 
                            unread: 0,
                            isConfirmed: false, // 🌟 [추가됨] 기본값은 미확정
                            messages: []
                        };
                    });

                    const { data: matchMsgs } = await Boako.db.from('grandprix_match_chats')
                        .select('*, profiles(full_name)')
                        .in('room_id', validRoomIds);

                    const { data: matchPolls } = await Boako.db.from('schedule_polls')
                        .select('*')
                        .in('target_id', validRoomIds);

                    let combined = [];
                    if (matchMsgs) combined = combined.concat(matchMsgs.map(m => ({ ...m, type: 'CHAT' })));
                    if (matchPolls) {
                        const activePolls = matchPolls.filter(p => p.status === 'OPEN' || p.status === 'PROPOSED');
                        const activePollIds = activePolls.map(p => p.poll_id);
                        matchPolls.forEach(p => {
                            const uiRoomId = `match_channel_${p.target_id}`;
                            const room = Boako.Messenger.chatRooms[uiRoomId];
                            
                            // 🌟 [핵심 변경] 일정이 확정된 기록이 있다면, 해당 방 전체에 '확정 딱지'를 붙임!
                            if (p.status === 'CONFIRMED' && room) {
                                room.isConfirmed = true;
                            }

                            if (p.status === 'CONFIRMED' || activePollIds.includes(p.poll_id)) {
                                combined.push({ ...p, type: 'POLL', room_id: p.target_id, created_at: p.created_at });
                            }
                        });
                    }

                    combined.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

                    combined.forEach(item => {
                        const uiRoomId = `match_channel_${item.room_id}`;
                        const room = Boako.Messenger.chatRooms[uiRoomId];
                        if (room) {
                            room.messages.unshift(item);
                            if (item.type === 'CHAT') {
                                if (new Date(item.created_at) > new Date(room.lastTime)) {
                                    room.lastTime = item.created_at;
                                    room.lastMessage = item.content;
                                }
                                const lastRead = matchReadStorage[uiRoomId] || 0;
                                if (item.sender_id !== myId && new Date(item.created_at).getTime() > lastRead) {
                                    room.unread++;
                                }
                            } else {
                                if (new Date(item.created_at) > new Date(room.lastTime)) {
                                    room.lastTime = item.created_at;
                                    room.lastMessage = '📊 일정 투표가 업데이트되었습니다.';
                                }
                            }
                        }
                    });
                }
            }
        } catch (e) { console.error("소통채널 로드 실패:", e); }

        // 1-2. [챌린지] 우리 팀이 도전(공격) 또는 응전(수비)으로 매칭된 챌린지 그룹채팅방 로드
        // 🌟 챌린지 1건 = 방 1개, 양 팀 로스터 전원이 참여 (엔트리 대 엔트리 1:1이 아니라 팀 전체 그룹채팅)
        try {
            const myTeamId = Boako.state?.team?.info?.id;
            if (myTeamId) {
                const { data: myChallenges } = await Boako.db
                    .from('challenges')
                    .select('id, attacker_team_id, attacker_team_name, defender_team_id, defender_team_name, game_name, status')
                    .or(`attacker_team_id.eq.${myTeamId},defender_team_id.eq.${myTeamId}`)
                    .not('defender_team_id', 'is', null) // 상대가 매칭된 챌린지만 (공개 모집 중인 PENDING은 제외)
                    .not('status', 'ilike', 'CANCELED%'); // 취소된 챌린지는 목록에서 제외

                if (myChallenges && myChallenges.length > 0) {
                    const challengeReadStorage = JSON.parse(localStorage.getItem('boako_challenge_read') || '{}');
                    const challengeIds = myChallenges.map(c => c.id);

                    myChallenges.forEach(c => {
                        const uiRoomId = `challenge_${c.id}`;
                        Boako.Messenger.chatRooms[uiRoomId] = {
                            id: uiRoomId,
                            isChallengeChat: true,
                            challengeId: c.id,
                            gameName: c.game_name,
                            title: `${c.attacker_team_name} vs ${c.defender_team_name} 챌린지`,
                            badge: `<span class="bg-rose-100 text-rose-600 text-[10px] px-2 py-0.5 rounded font-black ml-2">챌린지</span>`,
                            lastMessage: '방이 개설되었습니다. 팀원들과 자유롭게 소통하세요.',
                            lastTime: new Date(0).toISOString(),
                            unread: 0,
                            messages: []
                        };
                    });

                    const { data: challengeMsgs } = await Boako.db.from('challenge_chats')
                        .select('*, profiles(full_name)')
                        .in('challenge_id', challengeIds)
                        .order('created_at', { ascending: true });

                    (challengeMsgs || []).forEach(m => {
                        const uiRoomId = `challenge_${m.challenge_id}`;
                        const room = Boako.Messenger.chatRooms[uiRoomId];
                        if (!room) return;
                        room.messages.push({ ...m, type: 'CHALLENGE_CHAT' });
                        if (new Date(m.created_at) >= new Date(room.lastTime)) {
                            room.lastTime = m.created_at;
                            room.lastMessage = m.content;
                        }
                        const lastRead = challengeReadStorage[uiRoomId] || 0;
                        if (m.sender_id !== myId && new Date(m.created_at).getTime() > lastRead) {
                            room.unread++;
                        }
                    });
                }
            }
        } catch (e) { console.error("챌린지 채팅방 로드 실패:", e); }

        // 3. [같이하자] 확정된 모임 채팅방 로드
        try {
            const { data: myTogetherParticipation } = await Boako.db
                .from('together_participants')
                .select('post_id')
                .eq('user_id', myId);

            const myTogetherPostIds = [...new Set((myTogetherParticipation || []).map(r => r.post_id))];
            if (myTogetherPostIds.length > 0) {
                const { data: togetherPosts } = await Boako.db
                    .from('together_posts')
                    .select('*')
                    .in('id', myTogetherPostIds);

                const confirmedPosts = (togetherPosts || []).filter(p =>
                    Boako.Together && Boako.Together.isReallyConfirmed
                        ? Boako.Together.isReallyConfirmed(p)
                        : p.status === 'CONFIRMED'
                );

                confirmedPosts.forEach(post => {
                    const uiRoomId = `together_${post.id}`;
                    Boako.Messenger.chatRooms[uiRoomId] = {
                        id: uiRoomId,
                        isTogether: true,
                        postId: post.id,
                        gameName: post.game_name,
                        title: post.title || `${post.game_name || '같이하자'} 모임`,
                        badge: `<span class="bg-sky-100 text-sky-600 text-[10px] px-2 py-0.5 rounded font-black ml-2">같이하자</span>`,
                        lastMessage: '채팅방이 열렸습니다. 자유롭게 소통하세요.',
                        lastTime: post.created_at,
                        unread: 0,
                        messages: []
                    };
                });

                if (confirmedPosts.length > 0) {
                    const { data: togetherMsgs } = await Boako.db.from('together_chats')
                        .select('*, profiles(full_name)')
                        .in('post_id', confirmedPosts.map(p => p.id))
                        .order('created_at', { ascending: true });

                    const togetherReadStorage = JSON.parse(localStorage.getItem('boako_together_read') || '{}');

                    (togetherMsgs || []).forEach(m => {
                        const uiRoomId = `together_${m.post_id}`;
                        const room = Boako.Messenger.chatRooms[uiRoomId];
                        if (!room) return;
                        room.messages.push({ ...m, type: 'TOGETHER_CHAT' });
                        if (new Date(m.created_at) >= new Date(room.lastTime)) {
                            room.lastTime = m.created_at;
                            room.lastMessage = m.content;
                        }
                        const lastRead = togetherReadStorage[uiRoomId] || 0;
                        if (m.sender_id !== myId && new Date(m.created_at).getTime() > lastRead) {
                            room.unread++;
                        }
                    });
                }
            }
        } catch (e) { console.error("같이하자 채팅방 로드 실패:", e); }

        // 2. [일반 쪽지] 기존 messages 테이블 데이터 로드
        try {
            const { data: directMsgs, error } = await Boako.db.from('messages')
                .select('*')
                .or(`sender_id.eq.${myId},receiver_id.eq.${myId}`)
                .order('created_at', { ascending: false });
            
            if (error) throw error;

            if (directMsgs) {
                directMsgs.forEach(msg => {
                    const isMeSender = msg.sender_id === myId;
                    const otherId = isMeSender ? msg.receiver_id : msg.sender_id;
                    const otherName = isMeSender ? msg.receiver_name_override : msg.sender_name_override;
                    const roomId = msg.match_id || otherId; 
                    
                    if (!Boako.Messenger.chatRooms[roomId]) {
                        const isMatch = !!msg.match_id;
                        let roomTitle = `${otherName} 님과의 대화`;
                        let matchBadge = '';

                        if (isMatch) {
                            const gameName = msg.metadata?.game_name || '종목미정';
                            const typeName = msg.metadata?.match_type === 'CHALLENGE' ? '🔥 승자연전' : '⚔️ 라이벌전';
                            roomTitle = `[${gameName}] ${typeName}`;
                            matchBadge = `<span class="bg-red-100 text-red-600 text-[10px] px-2 py-0.5 rounded font-black ml-2">${msg.metadata?.match_type || 'MATCH'}</span>`;
                        }

                        const displayMessage = msg.action_type === 'TEAM_JOIN' ? '🛡️ 입단 지원서 도착' : 
                           (msg.action_type === 'TEAM_INVITE' ? '💌 팀 영입 제안서 도착' : msg.content);

                        Boako.Messenger.chatRooms[roomId] = {
                            id: roomId,
                            isMatch: isMatch,
                            matchType: msg.metadata?.match_type,
                            gameName: msg.metadata?.game_name || '종목미정',
                            otherId: otherId,
                            otherName: otherName, 
                            title: roomTitle,
                            badge: matchBadge,
                            lastMessage: displayMessage,
                            lastTime: msg.created_at,
                            unread: (!isMeSender && !msg.is_read) ? 1 : 0,
                            messages: [{ ...msg, type: 'DM' }] 
                        };
                    } else {
                        Boako.Messenger.chatRooms[roomId].messages.unshift({ ...msg, type: 'DM' });
                        if (!isMeSender && !msg.is_read) Boako.Messenger.chatRooms[roomId].unread++;
                    }
                });
            }
            return Boako.Messenger.chatRooms;
        } catch (err) {
            console.error("일반 메시지 로드 실패:", err);
            return Boako.Messenger.chatRooms;
        }
    },

    setSendAsAdmin: (on) => {
        Boako.Messenger.sendAsAdmin = !!on;
        try { localStorage.setItem('boako_send_as_admin', on ? '1' : '0'); } catch (e) {}
    },

    sendDirect: async (receiverId, content, receiverName, actionType = 'DEFAULT', metadata = {}, matchId = null, asAdmin = false) => {
        try {
            const payload = {
                sender_id: Boako.state.user.id,
                // 관리자 계정이 '관리자 이름으로 보내기'를 켠 경우에만 '관리자'로 표시 (서버 트리거가 관리자 권한도 한 번 더 검증)
                sender_name_override: asAdmin ? '관리자' : Boako.state.user.nickname,
                receiver_id: receiverId,
                receiver_name_override: receiverName,
                content: content,
                action_type: actionType,
                metadata: metadata,
                match_id: matchId
            };
            const { error } = await Boako.db.from('messages').insert([payload]);
            if (error) throw error;
            return true;
        } catch (err) { console.error(err); return false; }
    },

    sendMatchChannel: async (seasonNo, gameName, content) => {
        try {
            const payload = {
                season_no: seasonNo,
                game_name: gameName,
                sender_id: Boako.state.user.id,
                content: content
            };
            const { error } = await Boako.db.from('grandprix_match_chats').insert([payload]);
            if (error) throw error;
            return true;
        } catch (err) { console.error(err); return false; }
    },

    sendTogetherChat: async (postId, content) => {
        try {
            const payload = {
                post_id: postId,
                sender_id: Boako.state.user.id,
                content: content
            };
            const { error } = await Boako.db.from('together_chats').insert([payload]);
            if (error) throw error;
            return true;
        } catch (err) { console.error(err); return false; }
    },

    // 🌟 [신규] 챌린지 그룹채팅 전송
    sendChallengeChat: async (challengeId, content) => {
        try {
            const payload = {
                challenge_id: challengeId,
                sender_id: Boako.state.user.id,
                content: content
            };
            const { error } = await Boako.db.from('challenge_chats').insert([payload]);
            if (error) throw error;
            return true;
        } catch (err) { console.error(err); return false; }
    },

    hideRoom: async (roomId) => {
        const room = Boako.Messenger.chatRooms[roomId];
        if(!room || !confirm("이 대화방을 나가시겠습니까?\n(새로운 쪽지가 도착하면 다시 나타납니다.)")) return;

        if (!room.isMatchChannel && !room.isTogether && !room.isChallengeChat) {
            await Boako.db.from('messages').update({ is_read: true }).eq('receiver_id', Boako.state.user.id).or(`match_id.eq.${roomId},sender_id.eq.${roomId}`);
        }
        
        let hidden = JSON.parse(localStorage.getItem('boako_hidden_rooms') || '{}');
        hidden[roomId] = room.lastTime;
        localStorage.setItem('boako_hidden_rooms', JSON.stringify(hidden));

        if (Boako.Messenger.currentRoomId === roomId) {
            Boako.Messenger.currentRoomId = null;
            document.getElementById('chat-room-content').innerHTML = `
                <div class="flex-1 flex items-center justify-center text-slate-400 font-bold flex-col gap-3">
                    <i data-lucide="door-open" class="w-12 h-12 opacity-50"></i>방에서 나갔습니다.
                </div>
            `;
            lucide.createIcons();
        }
        await Boako.Messenger.fetchUnreadCount();
        // 🌟 방 나가기(읽음 처리)로 안 읽은 쪽지 수가 바뀌므로 로그인 위젯 배지도 즉시 갱신
        if (Boako.Auth && Boako.Auth.renderWidget) Boako.Auth.renderWidget();
        Boako.Messenger.View.refreshRoomList();
    },

    // 🌟 [리팩토링] 사이트를 여러 탭으로 띄워두면 탭마다 각자 이 7개 채널을 구독해서
    // Supabase Realtime 동시연결 한도를 탭 수만큼 잡아먹는 문제 방지 — 확장(boako-widget.js)과
    // 동일한 탭 리더 선출 패턴을 js/realtime_coordinator.js로 공용화해서 적용.
    // 실제 구독(_subscribeChannelsAsLeader)은 리더 탭에서만 한 번 일어나고, 각 채널의 실제
    // 반응 로직은 아래 _onXxx 공용 함수로 분리해서 리더(직접 호출) + 팔로워(중계 수신) 모두
    // 완전히 동일한 화면 반응(토스트/배지/방 목록 갱신)을 보이도록 함.
    async _onMessageInsert(newMsg) {
        const myId = Boako.state.user.id;
        if (newMsg.receiver_id === myId || newMsg.sender_id === myId) {
            // 그 대화를 지금 보고 있을 때는 울리지 않음
            const incomingRoomId = newMsg.match_id || (newMsg.sender_id === myId ? newMsg.receiver_id : newMsg.sender_id);
            // 쪽지함을 떠나도 currentRoomId는 남아 있으므로, 대화창이 실제로 화면에 있는지까지 확인
            const isRoomOpen = () => Boako.Messenger.currentRoomId === incomingRoomId && !!document.getElementById('chat-room-content');
            const isReading = !document.hidden && isRoomOpen();
            if (newMsg.receiver_id === myId && !isReading) Boako.Util.messageChime(newMsg.message_id);
            await Boako.Messenger.fetchUnreadCount();
            // 🌟 새 쪽지가 오면 로그인 위젯의 안 읽은 쪽지 배지도 실시간으로 갱신
            if (Boako.Auth && Boako.Auth.renderWidget) Boako.Auth.renderWidget();
            await Boako.Messenger.View.refreshRoomList();
            if (isRoomOpen()) Boako.Messenger.View.openRoom(incomingRoomId);
            else if (newMsg.receiver_id === myId) Boako.Util.toast(`💬 ${newMsg.sender_name_override}님의 쪽지가 도착했습니다!`);
        }
    },

    async _onMatchChatInsert(newMsg) {
        const uiRoomId = `match_channel_${newMsg.room_id}`;
        if (Boako.Messenger.chatRooms[uiRoomId]) {
            await Boako.Messenger.View.refreshRoomList();
            if (Boako.Messenger.currentRoomId === uiRoomId) Boako.Messenger.View.openRoom(uiRoomId);
            else if (newMsg.sender_id !== Boako.state.user.id) Boako.Util.toast(`📣 [대항전] 채널에 새 메시지가 도착했습니다!`);
        }
    },

    async _onPollChange(newPoll) {
        const uiRoomId = `match_channel_${newPoll.target_id}`;
        if (Boako.Messenger.chatRooms[uiRoomId]) {
            await Boako.Messenger.loadChatRooms(); // 데이터 리로드
            if (Boako.Messenger.currentRoomId === uiRoomId) Boako.Messenger.View.openRoom(uiRoomId);
        }
    },

    async _onTogetherChatInsert(newMsg) {
        const uiRoomId = `together_${newMsg.post_id}`;
        if (Boako.Messenger.chatRooms[uiRoomId]) {
            await Boako.Messenger.View.refreshRoomList();
            if (Boako.Messenger.currentRoomId === uiRoomId) Boako.Messenger.View.openRoom(uiRoomId);
            else if (newMsg.sender_id !== Boako.state.user.id) Boako.Util.toast(`🎲 [같이하자] 채팅방에 새 메시지가 도착했습니다!`);
        }
    },

    async _onTogetherPostsChange() {
        await Boako.Messenger.View.refreshRoomList();
    },

    async _onChallengeChatInsert(newMsg) {
        const uiRoomId = `challenge_${newMsg.challenge_id}`;
        if (Boako.Messenger.chatRooms[uiRoomId]) {
            await Boako.Messenger.View.refreshRoomList();
            if (Boako.Messenger.currentRoomId === uiRoomId) Boako.Messenger.View.openRoom(uiRoomId);
            else if (newMsg.sender_id !== Boako.state.user.id) Boako.Util.toast(`🔥 [챌린지] 채팅방에 새 메시지가 도착했습니다!`);
        }
    },

    async _onChallengesChange() {
        await Boako.Messenger.View.refreshRoomList();
    },

    // 🌟 리더 탭에서만 호출됨 — 실제 Boako.RT.channel(...).subscribe()가 여기 안에만 존재
    _subscribeChannelsAsLeader: () => {
        if (!Boako.state.user || Boako.Messenger.realtimeChannels.length > 0) return;

        // 🛡️ 전체 사용자의 쪽지를 받지 않고 내가 받는/보내는 쪽지만 구독 (DB 부하 감소)
        const _onMsg = (payload) => {
            Boako.Messenger._onMessageInsert(payload.new);
            Boako.RealtimeCoordinator.broadcast('messenger:message-insert', payload.new);
        };
        const _myUid = Boako.state.user.id;
        const msgChannel = Boako.RT.channel('messages-changes')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${_myUid}` }, _onMsg)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `sender_id=eq.${_myUid}` }, _onMsg)
            .subscribe();

        const matchChannel = Boako.RT.channel('grandprix-chats-changes')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'grandprix_match_chats' }, (payload) => {
                Boako.Messenger._onMatchChatInsert(payload.new);
                Boako.RealtimeCoordinator.broadcast('messenger:match-chat-insert', payload.new);
            }).subscribe();

        // 🌟 [추가] 투표 데이터 리얼타임 감지
        const pollChannel = Boako.RT.channel('grandprix-polls-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_polls' }, (payload) => {
                Boako.Messenger._onPollChange(payload.new);
                Boako.RealtimeCoordinator.broadcast('messenger:poll-change', payload.new);
            }).subscribe();

        // 🌟 [추가] 같이하자 채팅 리얼타임 감지
        const togetherChannel = Boako.RT.channel('together-chats-changes')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'together_chats' }, (payload) => {
                Boako.Messenger._onTogetherChatInsert(payload.new);
                Boako.RealtimeCoordinator.broadcast('messenger:together-chat-insert', payload.new);
            }).subscribe();

        // 🌟 [추가] 같이하자 모집글 상태 변화(확정/취소) 감지 → 방 목록 자체가 새로 생기거나 사라짐
        const togetherPostsChannel = Boako.RT.channel('together-posts-status-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'together_posts' }, () => {
                Boako.Messenger._onTogetherPostsChange();
                Boako.RealtimeCoordinator.broadcast('messenger:together-posts-change', null);
            }).subscribe();

        // 🌟 [신규] 챌린지 그룹채팅 리얼타임 감지
        const challengeChatChannel = Boako.RT.channel('challenge-chats-changes')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'challenge_chats' }, (payload) => {
                Boako.Messenger._onChallengeChatInsert(payload.new);
                Boako.RealtimeCoordinator.broadcast('messenger:challenge-chat-insert', payload.new);
            }).subscribe();

        // 🌟 [신규] 챌린지 매칭 상태 변화 감지 → 방 목록 자체가 새로 생기거나 사라짐
        const challengesChannel = Boako.RT.channel('challenges-status-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'challenges' }, () => {
                Boako.Messenger._onChallengesChange();
                Boako.RealtimeCoordinator.broadcast('messenger:challenges-change', null);
            }).subscribe();

        Boako.Messenger.realtimeChannels.push(msgChannel, matchChannel, pollChannel, togetherChannel, togetherPostsChannel, challengeChatChannel, challengesChannel);
    },

    startRealtime: () => {
        if (!Boako.state.user || Boako.Messenger._realtimeStarted) return;
        Boako.Messenger._realtimeStarted = true;

        // 🌟 팔로워 탭(및 리더 탭 스스로도 아닌 중계 경로)에서 리더가 방송하는 이벤트를 받아서
        // 실제 구독 로직과 완전히 동일한 반응 함수를 호출 — 화면(토스트/배지/방 목록)은 각 탭이 알아서 그림
        Boako.RealtimeCoordinator.onRelay('messenger:message-insert', (p) => Boako.Messenger._onMessageInsert(p));
        Boako.RealtimeCoordinator.onRelay('messenger:match-chat-insert', (p) => Boako.Messenger._onMatchChatInsert(p));
        Boako.RealtimeCoordinator.onRelay('messenger:poll-change', (p) => Boako.Messenger._onPollChange(p));
        Boako.RealtimeCoordinator.onRelay('messenger:together-chat-insert', (p) => Boako.Messenger._onTogetherChatInsert(p));
        Boako.RealtimeCoordinator.onRelay('messenger:together-posts-change', () => Boako.Messenger._onTogetherPostsChange());
        Boako.RealtimeCoordinator.onRelay('messenger:challenge-chat-insert', (p) => Boako.Messenger._onChallengeChatInsert(p));
        Boako.RealtimeCoordinator.onRelay('messenger:challenges-change', () => Boako.Messenger._onChallengesChange());

        // 🌟 이 탭이 리더가 될 때(최초 선출 or 승격)만 실제 채널 구독 시작
        Boako.RealtimeCoordinator.onBecomeLeader(() => Boako.Messenger._subscribeChannelsAsLeader());
    },

    // 🌟 [신규] 라이벌/승자연전 1:1 일정 제안용 달력 모달 (다중 날짜 선택)
    ScheduleModal: {
        roomId: null,
        calYear: new Date().getFullYear(),
        calMonth: new Date().getMonth() + 1,
        selectedTimesState: [],
        currentFixedTime: '20:00',

        open: (roomId) => {
            Boako.Messenger.ScheduleModal.roomId = roomId;
            Boako.Messenger.ScheduleModal.calYear = new Date().getFullYear();
            Boako.Messenger.ScheduleModal.calMonth = new Date().getMonth() + 1;
            Boako.Messenger.ScheduleModal.selectedTimesState = [];
            Boako.Messenger.ScheduleModal.currentFixedTime = '20:00';

            const existing = document.getElementById('dm-schedule-modal');
            if (existing) existing.remove();

            const modalHtml = `
                <div id="dm-schedule-modal" class="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
                    <div class="bg-white rounded-3xl w-80 shadow-2xl overflow-hidden flex flex-col relative">

                        <div class="bg-indigo-600 text-white p-4 flex justify-between items-center shadow-md z-10">
                            <button onclick="Boako.Messenger.ScheduleModal.changeMonth(-1)" class="p-1 hover:bg-white/20 rounded-lg transition-colors">◀</button>
                            <h3 id="dm-cal-month-title" class="font-black text-sm tracking-widest"></h3>
                            <button onclick="Boako.Messenger.ScheduleModal.changeMonth(1)" class="p-1 hover:bg-white/20 rounded-lg transition-colors">▶</button>
                        </div>
                        <button onclick="document.getElementById('dm-schedule-modal').remove()" class="absolute top-3 right-3 text-white/50 hover:text-white font-black text-xl z-20">×</button>

                        <div class="bg-indigo-50 p-3 border-b border-indigo-100 flex items-center gap-2">
                            <span class="text-[10px] font-black text-indigo-800 shrink-0">⏰ 고정 시간</span>
                            <div class="flex-1">
                                ${Boako.Util.renderCSelect(
                                    'dm-fixed-time',
                                    Array.from({length: 24}, (_, i) => {
                                        const time = String(i).padStart(2, '0') + ':00';
                                        const ampm = i < 12 ? '오전' : '오후';
                                        const h = i === 0 ? 12 : (i > 12 ? i - 12 : i);
                                        return { value: time, label: `${time} (${ampm} ${h}시)` };
                                    }),
                                    '20:00',
                                    'w-full bg-white border border-indigo-200 text-indigo-900 text-xs font-bold rounded-lg px-2 py-1.5 focus:outline-none',
                                    'Boako.Messenger.ScheduleModal.changeFixedTime'
                                )}
                            </div>
                        </div>

                        <div class="grid grid-cols-7 text-center text-[10px] font-black text-slate-400 bg-white pt-3 pb-1">
                            <div class="text-red-400">일</div><div>월</div><div>화</div><div>수</div><div>목</div><div>금</div><div class="text-blue-400">토</div>
                        </div>

                        <div id="dm-cal-days-grid" class="grid grid-cols-7 gap-1.5 p-3 bg-white mb-2"></div>

                        <div class="p-3 bg-white border-t border-slate-100">
                            <button id="dm-schedule-submit-btn" onclick="Boako.Messenger.ScheduleModal.submit()" class="w-full bg-slate-200 text-slate-500 text-xs font-black py-3 rounded-xl transition-all shadow-sm cursor-not-allowed" disabled>
                                날짜를 클릭하여 선택하세요
                            </button>
                        </div>

                    </div>
                </div>
            `;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            Boako.Messenger.ScheduleModal.renderCalendarGrid();
        },

        changeFixedTime: (val) => {
            Boako.Messenger.ScheduleModal.currentFixedTime = val;
        },

        changeMonth: (delta) => {
            let m = Boako.Messenger.ScheduleModal.calMonth + delta;
            let y = Boako.Messenger.ScheduleModal.calYear;
            if (m > 12) { m = 1; y++; }
            if (m < 1) { m = 12; y--; }
            Boako.Messenger.ScheduleModal.calYear = y;
            Boako.Messenger.ScheduleModal.calMonth = m;
            Boako.Messenger.ScheduleModal.renderCalendarGrid();
        },

        renderCalendarGrid: () => {
            const year = Boako.Messenger.ScheduleModal.calYear;
            const month = Boako.Messenger.ScheduleModal.calMonth;
            document.getElementById('dm-cal-month-title').innerText = `${year}년 ${month}월`;

            const firstDay = new Date(year, month - 1, 1).getDay();
            const lastDate = new Date(year, month, 0).getDate();
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            let gridHtml = '';
            for (let i = 0; i < firstDay; i++) gridHtml += `<div class="p-2"></div>`;

            for (let day = 1; day <= lastDate; day++) {
                const currentCellDate = new Date(year, month - 1, day);
                const isPast = currentCellDate < today;
                const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

                const dayTimes = Boako.Messenger.ScheduleModal.selectedTimesState.filter(t => t.dateKey === dateStr);
                const isSelected = dayTimes.length > 0;

                let cellClass = "w-full aspect-square flex flex-col items-center justify-center rounded-xl transition-all relative ";
                let innerHtml = `<span class="text-xs font-bold">${day}</span>`;

                if (isPast) {
                    cellClass += "text-slate-300 cursor-not-allowed bg-slate-50/50";
                } else if (isSelected) {
                    cellClass += "bg-indigo-600 text-white shadow-md transform scale-105 cursor-pointer ring-2 ring-indigo-200 ring-offset-1";
                    innerHtml += `<span class="text-[8px] font-mono mt-0.5 opacity-90">${dayTimes[0].timeLabel}</span>`;
                } else {
                    cellClass += "text-slate-700 bg-slate-50 hover:bg-indigo-100 hover:text-indigo-700 cursor-pointer border border-slate-100";
                }

                gridHtml += `<div onclick="${isPast ? '' : `Boako.Messenger.ScheduleModal.toggleDate('${dateStr}')`}" class="${cellClass}">${innerHtml}</div>`;
            }

            document.getElementById('dm-cal-days-grid').innerHTML = gridHtml;
            Boako.Messenger.ScheduleModal.updateSubmitButton();
        },

        toggleDate: (dateStr) => {
            const timeStr = Boako.Messenger.ScheduleModal.currentFixedTime;
            const [hh, mm] = timeStr.split(':');
            const isoTime = new Date(`${dateStr}T${hh}:${mm}:00+09:00`).toISOString();

            const idx = Boako.Messenger.ScheduleModal.selectedTimesState.findIndex(t => t.dateKey === dateStr);
            if (idx > -1) {
                Boako.Messenger.ScheduleModal.selectedTimesState.splice(idx, 1);
            } else {
                Boako.Messenger.ScheduleModal.selectedTimesState.push({ dateKey: dateStr, iso: isoTime, timeLabel: timeStr });
            }
            Boako.Messenger.ScheduleModal.renderCalendarGrid();
        },

        updateSubmitButton: () => {
            const btn = document.getElementById('dm-schedule-submit-btn');
            const count = Boako.Messenger.ScheduleModal.selectedTimesState.length;
            if (count > 0) {
                btn.disabled = false;
                btn.className = "w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black py-3 rounded-xl transition-all shadow-md active:scale-95 flex justify-center items-center gap-2";
                btn.innerHTML = `<span class="bg-white text-indigo-700 px-1.5 py-0.5 rounded-md text-[10px] leading-none">${count}</span> 개 후보 일정 제안하기`;
            } else {
                btn.disabled = true;
                btn.className = "w-full bg-slate-200 text-slate-500 text-xs font-black py-3 rounded-xl transition-all shadow-sm cursor-not-allowed";
                btn.innerHTML = "달력의 날짜를 클릭하여 선택하세요";
            }
        },

        submit: async () => {
            const times = Boako.Messenger.ScheduleModal.selectedTimesState;
            if (times.length === 0) return;
            if (!confirm(`${times.length}개의 후보 일정을 제안하시겠습니까?`)) return;

            const roomId = Boako.Messenger.ScheduleModal.roomId;
            const room = Boako.Messenger.chatRooms[roomId];

            const md = {
                match_type: room.matchType,
                game_name: room.gameName,
                proposed_times: times.map(t => t.iso)
            };

            const success = await Boako.Messenger.sendDirect(room.otherId, "매치 일정을 제안합니다.", room.otherName, 'SCHEDULE_PROPOSE', md, roomId);
            document.getElementById('dm-schedule-modal').remove();

            if (success) {
                Boako.Util.toast(`📅 ${times.length}개의 후보 일정이 제안되었습니다!`);
                await Boako.Messenger.View.refreshRoomList();
                Boako.Messenger.View.openRoom(roomId);
            } else {
                Boako.Util.toast("❌ 전송에 실패했습니다.");
            }
        }
    },

    View: {
        renderMain: async () => {
            const container = document.getElementById('main-content');
            if (!container) return;
            container.innerHTML = `
                <div class="main-banner" style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding:25px; border-radius:16px; margin-bottom:20px;">
                    <h1 style="font-size: 24px; font-weight: 900; color: white;">💬 아카이브 통신망</h1>
                    <p style="color: #94a3b8; font-size: 14px; margin-top:5px;">매치업 일정 조율과 전략 논의를 위한 암호화 채널입니다.</p>
                </div>
                <div class="flex flex-col md:flex-row h-[600px] bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                    <div class="w-full md:w-1/3 border-r border-slate-100 flex flex-col bg-slate-50/50">
                        <div class="p-4 border-b border-slate-200 font-black text-slate-800 flex justify-between items-center bg-white">
                            <span>대화 목록</span>
                        </div>
                        <div id="chat-room-list" class="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                            <div class="text-center py-10 text-slate-400 font-bold text-sm">목록을 불러오는 중...</div>
                        </div>
                    </div>
                    <div class="w-full md:w-2/3 flex flex-col bg-slate-50 relative" id="chat-room-content">
                        <div class="flex-1 flex items-center justify-center text-slate-400 font-bold flex-col gap-3">
                            <i data-lucide="message-square" class="w-12 h-12 opacity-50"></i>
                            좌측에서 대화방을 선택해주세요.
                        </div>
                    </div>
                </div>
            `;
            lucide.createIcons();
            await Boako.Messenger.View.refreshRoomList();
            Boako.Messenger.startRealtime();
        },

        refreshRoomList: async () => {
            const rooms = await Boako.Messenger.loadChatRooms();
            const listContainer = document.getElementById('chat-room-list');
            if (!listContainer) return;
            let hidden = JSON.parse(localStorage.getItem('boako_hidden_rooms') || '{}');
            const roomArray = Object.values(rooms).filter(room => {
                const hideTime = hidden[room.id];
                if (hideTime) return new Date(room.lastTime) > new Date(hideTime);
                return true;
            }).sort((a, b) => new Date(b.lastTime) - new Date(a.lastTime));

            if (roomArray.length === 0) {
                listContainer.innerHTML = `<div class="text-center py-10 text-slate-400 font-bold text-sm">참여 중인 대화가 없습니다.</div>`;
                return;
            }

            let listHtml = '';
            roomArray.forEach(room => {
                const unreadBadge = room.unread > 0 ? `<div class="bg-red-500 text-white text-[10px] font-black w-5 h-5 flex items-center justify-center rounded-full">${room.unread}</div>` : '';
                const activeClass = Boako.Messenger.currentRoomId === room.id ? 'bg-white shadow-sm border-indigo-200' : 'border-transparent hover:bg-white/60';
                const icon = room.isMatchChannel ? '📣' : (room.isChallengeChat ? '🔥' : (room.isMatch ? '⚔️' : (room.isTogether ? '🎲' : room.title.charAt(0))));
                listHtml += `
                    <div onclick="Boako.Messenger.View.openRoom('${room.id}')" class="p-3 rounded-xl border cursor-pointer transition-all group ${activeClass} flex items-center gap-3 relative">
                        <div class="w-10 h-10 rounded-full bg-gradient-to-br from-slate-200 to-slate-300 flex-shrink-0 flex items-center justify-center text-slate-500 font-black">${icon}</div>
                        <div class="flex-1 min-w-0 pr-4">
                            <div class="font-bold text-sm text-slate-800 truncate flex items-center">${Boako.Util.escapeHtml(room.title)} ${room.badge}</div>
                            <div class="text-xs text-slate-500 truncate mt-0.5">${room.lastMessage}</div>
                        </div>
                        <div>${unreadBadge}</div>
                        <button onclick="event.stopPropagation(); Boako.Messenger.hideRoom('${room.id}')" class="absolute right-3 top-3 opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-opacity bg-white/80 rounded-full p-0.5"><i data-lucide="x" class="w-4 h-4"></i></button>
                    </div>
                `;
            });
            listContainer.innerHTML = listHtml;
            lucide.createIcons(); 
        },

        openRoom: (roomId) => {
            Boako.Messenger.currentRoomId = roomId;
            // 관리자 계정 여부를 한 번만 조회 (관리자면 입력창에 '관리자 이름으로 보내기' 선택지 표시)
            if (Boako.Messenger.isAdmin === undefined && Boako.state.user) {
                Boako.Messenger.isAdmin = false;
                Boako.db.from('profiles').select('is_admin').eq('id', Boako.state.user.id).single().then(({ data }) => {
                    if (data && data.is_admin) {
                        Boako.Messenger.isAdmin = true;
                        try { Boako.Messenger.sendAsAdmin = localStorage.getItem('boako_send_as_admin') === '1'; } catch (e) {}
                        if (Boako.Messenger.currentRoomId === roomId) Boako.Messenger.View.openRoom(roomId);
                    }
                }).catch(() => {});
            }
            const room = Boako.Messenger.chatRooms[roomId];
            const contentContainer = document.getElementById('chat-room-content');
            if (!room || !contentContainer) return;

            if (room.isMatchChannel) {
                let matchRead = JSON.parse(localStorage.getItem('boako_match_read') || '{}');
                matchRead[roomId] = Date.now();
                localStorage.setItem('boako_match_read', JSON.stringify(matchRead));
                room.unread = 0;
            } else if (room.isTogether) {
                let togetherRead = JSON.parse(localStorage.getItem('boako_together_read') || '{}');
                togetherRead[roomId] = Date.now();
                localStorage.setItem('boako_together_read', JSON.stringify(togetherRead));
                room.unread = 0;
            } else if (room.isChallengeChat) {
                let challengeRead = JSON.parse(localStorage.getItem('boako_challenge_read') || '{}');
                challengeRead[roomId] = Date.now();
                localStorage.setItem('boako_challenge_read', JSON.stringify(challengeRead));
                room.unread = 0;
            } else {
                Boako.db.from('messages').update({ is_read: true }).eq('receiver_id', Boako.state.user.id).or(`match_id.eq.${roomId},sender_id.eq.${roomId}`).then(async () => {
                    await Boako.Messenger.fetchUnreadCount();
                    // 🌟 쪽지를 읽으면 로그인 위젯의 배지 숫자도 즉시 줄어들도록 갱신
                    if (Boako.Auth && Boako.Auth.renderWidget) Boako.Auth.renderWidget();
                });
            }

            let bannerHtml = '';
            if (room.isMatchChannel) {
                // 🌟 [핵심 변경] 확정된 방이면 파란 투표 버튼을 없애고 초록색 '완료' 배지로 렌더링
                const actionBtn = room.isConfirmed 
                    ? `<div class="text-xs bg-emerald-800/80 text-emerald-100 px-3 py-1.5 rounded-lg font-black border border-emerald-700 shadow-inner cursor-not-allowed">✅ 일정 확정 완료</div>`
                    : `<button onclick="Boako.Messenger.openMatchPoll('${roomId}')" class="text-xs bg-white text-indigo-900 px-3 py-1.5 rounded-lg font-bold hover:bg-slate-200 shadow-sm transition-colors">📅 일정 투표/조율</button>`;
                    
                bannerHtml = `
                    <div class="bg-indigo-900 border-b border-indigo-800 p-3 px-5 flex items-center justify-between shadow-sm z-10">
                        <div class="font-black text-white text-sm flex items-center gap-2"><span class="animate-pulse">📣</span> [대항전] ${Boako.Util.escapeHtml(room.gameName)} 채널</div>
                        <div class="flex gap-2">
                            <a href="${Boako.config.discordInviteUrl}" target="_blank" class="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-indigo-700 shadow-sm">🎮 디스코드 입장</a>
                            ${actionBtn}
                        </div>
                    </div>`;
            } else if (room.isChallengeChat) {
                bannerHtml = `
                    <div class="bg-rose-900 border-b border-rose-800 p-3 px-5 flex items-center justify-between shadow-sm z-10">
                        <div class="font-black text-white text-sm flex items-center gap-2"><span class="animate-pulse">🔥</span> ${Boako.Util.escapeHtml(room.title)}</div>
                        <div class="flex gap-2">
                            <a href="${Boako.config.discordInviteUrl}" target="_blank" class="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-indigo-700 shadow-sm">🎮 디스코드 입장</a>
                        </div>
                    </div>`;
            } else if (room.isTogether) {
                bannerHtml = `
                    <div class="bg-sky-900 border-b border-sky-800 p-3 px-5 flex items-center justify-between shadow-sm z-10">
                        <div class="font-black text-white text-sm flex items-center gap-2">🎲 ${Boako.Util.escapeHtml(room.title)}</div>
                        <div class="flex gap-2">
                            <a href="${Boako.config.discordInviteUrl}" target="_blank" class="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-indigo-700 shadow-sm">🎮 디스코드 입장</a>
                        </div>
                    </div>`;
            } else if (room.isMatch) {
                bannerHtml = `
                    <div class="bg-indigo-50 border-b border-indigo-100 p-3 px-5 flex items-center justify-between shadow-sm z-10">
                        <div class="font-black text-indigo-900 text-sm flex items-center gap-2"><span class="animate-pulse">🔴</span> 이 대화방은 ${Boako.Util.escapeHtml(room.title)} 전용 공간입니다.</div>
                        <div class="flex gap-2">
                            <a href="${Boako.config.discordInviteUrl}" target="_blank" class="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-indigo-700 shadow-sm">🎮 디스코드 입장</a>
                            <button onclick="Boako.Messenger.hideRoom('${roomId}')" class="text-xs bg-white border border-slate-300 text-slate-600 px-3 py-1.5 rounded-lg font-bold hover:bg-slate-100">나가기</button>
                            <button onclick="Boako.Messenger.View.promptScheduleProposal('${roomId}')" class="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-indigo-700 shadow-sm">📅 일정 제안</button>
                        </div>
                    </div>`;
            } else {
                bannerHtml = `
                    <div class="bg-white border-b border-slate-200 p-4 font-black text-slate-800 shadow-sm z-10 flex items-center justify-between">
                        <span>${Boako.Util.escapeHtml(room.title)}</span>
                        <button onclick="Boako.Messenger.hideRoom('${roomId}')" class="text-xs bg-slate-100 text-slate-600 px-3 py-1.5 rounded-lg font-bold hover:bg-slate-200">방 나가기</button>
                    </div>`;
            }

            let messagesHtml = '<div class="flex-1 overflow-y-auto p-5 space-y-4 flex flex-col custom-scrollbar" id="chat-scroll-area">';
            room.messages.forEach(msg => {
                const isMe = msg.sender_id === Boako.state.user.id;
                const timeStr = new Date(msg.created_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
                const senderName = Boako.Util.escapeHtml((room.isMatchChannel || room.isTogether || room.isChallengeChat) ? (msg.profiles?.full_name || '참여자') : msg.sender_name_override);

                if (msg.type === 'POLL') {
                    const poll = msg;
                    const votersCount = Object.keys(poll.votes || {}).length;
                    const status = poll.status;
                    const myId = String(Boako.state.user.id);
                    const majorityCount = Math.floor(room.entryCount / 2) + 1;
                    
                    let cardInnerHtml = '';
                    if (status === 'OPEN') {
                        cardInnerHtml = `
                            <div class="font-black text-indigo-900 text-xs mb-1 flex items-center gap-1">📊 일정 조율 투표 진행 중</div>
                            <p class="text-[11px] text-slate-500 font-bold mb-3">전체 ${room.entryCount}명 중 ${votersCount}명이 일정을 제출했습니다.</p>
                            <div class="text-xs text-center bg-indigo-600 text-white p-2 rounded-xl font-black shadow-sm cursor-pointer hover:bg-indigo-700 active:scale-95 transition-all" onclick="Boako.Messenger.openMatchPoll('${Boako.Messenger.currentRoomId}')">나도 달력으로 시간 찍기</div>
                        `;
                    } else if (status === 'PROPOSED') {
                        const confirmedUsers = poll.confirmations || [];
                        const isAcceptedByMe = confirmedUsers.some(id => String(id) === myId);
                        const confirmedCount = confirmedUsers.length;
                        const isMajorityReached = confirmedCount >= majorityCount;
                        const hoursPassed = (new Date().getTime() - new Date(poll.created_at).getTime()) / (1000 * 60 * 60);
                        
                        if (isMajorityReached && hoursPassed >= 12) {
                            cardInnerHtml = `<div class="font-black text-amber-700 text-xs text-center p-3">⏳ 확정 처리 진행 중...</div>`;
                            const _seasonNo = parseInt(poll.target_id?.split('_')[0]);
                            setTimeout(() => Boako.Match.Chat.forceConfirmPoll(poll.poll_id, poll.proposed_time, poll.proposer_id, poll.game_name, _seasonNo), 100);
                        } else {
                            let statusHtml = isMajorityReached ? 
                                `<div class="bg-amber-50 border border-amber-200 text-amber-700 p-2.5 rounded-xl text-[11px] font-black mb-3">🔥 과반수 수락 완료! (${confirmedCount}/${room.entryCount}명)<br><span class="font-bold text-amber-600 mt-0.5 block">남은 인원 무관 12시간 뒤 자동 확정</span></div>` : 
                                `<div class="bg-slate-50 border border-slate-200 text-slate-600 p-2.5 rounded-xl text-[11px] font-black mb-3 flex justify-between items-center"><span>수락 진행도: ${confirmedCount} / ${room.entryCount}명</span><span class="text-indigo-600">과반수(${majorityCount}명) 필요</span></div>`;
                            let btnHtml = !isAcceptedByMe ? 
                                `<div class="flex flex-col gap-2 w-full"><button onclick="Boako.Match.Chat.acceptProposedTime('${poll.poll_id}')" class="w-full bg-emerald-600 text-white text-xs font-black py-2.5 rounded-xl shadow-sm">🟢 수락하기</button><button onclick="Boako.Match.Chat.rejectProposedTime('${poll.poll_id}')" class="w-full bg-rose-50 text-rose-600 border border-rose-200 text-xs font-black py-2 rounded-xl">🔴 거절 및 재투표</button></div>` :
                                `<div class="flex flex-col gap-2 w-full"><div class="text-xs text-center bg-slate-100 text-slate-400 py-2.5 rounded-xl font-bold">✅ 나는 수락 완료 (대기 중)</div><button onclick="Boako.Match.Chat.rejectProposedTime('${poll.poll_id}')" class="w-full bg-slate-100 text-slate-500 text-[11px] font-bold py-1.5 rounded-lg">↩️ 수락 취소</button></div>`;
                            cardInnerHtml = `<div class="font-black text-emerald-800 text-xs mb-1 flex items-center gap-1">🎯 교집합 일정 제안됨!</div><div class="text-sm font-black text-indigo-900 bg-white p-3 rounded-xl border border-indigo-200 text-center shadow-inner mb-3">${poll.proposed_time}</div>${statusHtml} ${btnHtml}`;
                        }
                    } else if (status === 'CONFIRMED') {
                        cardInnerHtml = `<div class="font-black text-slate-700 text-xs mb-1 flex items-center gap-1">🏁 일정 최종 확정!</div><div class="text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-100 p-2.5 rounded-xl text-center shadow-sm">🎉 확정 일정: ${poll.confirmed_time}</div>`;
                    }
                    messagesHtml += `<div class="flex justify-center my-2 w-full self-center"><div class="bg-gradient-to-b from-indigo-50 to-white border-2 border-indigo-200/60 rounded-2xl p-4 w-72 shadow-md">${cardInnerHtml}</div></div>`;
                } 
                else if (msg.action_type === 'SCHEDULE_PROPOSE') {
                    const proposedTimes = Array.isArray(msg.metadata?.proposed_times) ? msg.metadata.proposed_times : [];
                    const status = msg.action_status || 'PENDING';
                    const fmt = (iso) => new Date(iso).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

                    let bodyHtml = '', statusBadge = '';
                    if (status === 'PENDING') {
                        if (!isMe) {
                            const optionButtons = proposedTimes.map(t => `
                                <button onclick="Boako.Messenger.View.replySchedule('${msg.message_id}', 'ACCEPTED', '${t}')" class="w-full text-left bg-white border border-indigo-200 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 text-slate-700 text-xs font-bold py-2 px-3 rounded-lg mb-1.5 transition-all">
                                    🟢 ${fmt(t)}
                                </button>
                            `).join('');
                            bodyHtml = `
                                <div class="text-[11px] text-slate-400 font-bold mb-2">아래 후보 중 하나를 선택하면 바로 확정됩니다.</div>
                                ${optionButtons}
                                <button onclick="Boako.Messenger.View.replySchedule('${msg.message_id}', 'REJECTED')" class="w-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-xs font-bold py-2 rounded-lg mt-1">
                                    ❌ 전부 거절
                                </button>
                            `;
                        } else {
                            bodyHtml = proposedTimes.map(t => `<div class="text-sm font-bold text-slate-700 bg-white p-2 rounded-lg border border-indigo-100 text-center mb-1.5">${fmt(t)}</div>`).join('');
                            statusBadge = `<div class="mt-1 text-xs text-slate-500 font-bold text-center bg-white/50 py-1.5 rounded-lg">상대방의 선택 대기 중...</div>`;
                        }
                    } else if (status === 'ACCEPTED') {
                        const chosen = msg.metadata?.chosen_time;
                        bodyHtml = `<div class="text-sm font-black text-emerald-800 bg-white p-2 rounded-lg border border-emerald-200 text-center mb-2">${chosen ? fmt(chosen) : '확정됨'}</div>`;
                        statusBadge = `<div class="text-xs text-emerald-600 font-bold text-center bg-emerald-50 py-1.5 rounded-lg border border-emerald-100">✅ 수락됨 (캘린더 등록 완료)</div>`;
                    } else if (status === 'REJECTED') {
                        statusBadge = `<div class="text-xs text-red-500 font-bold text-center bg-red-50 py-1.5 rounded-lg border border-red-100">❌ 거절됨</div>`;
                    }

                    messagesHtml += `<div class="flex flex-col items-${isMe ? 'end' : 'start'} self-${isMe ? 'end' : 'start'} mb-2">${!isMe ? `<div class="font-bold text-xs text-slate-800 mb-1 ml-1">${senderName}</div>` : ''}<div class="flex items-end gap-2">${isMe ? `<span class="text-[10px] text-slate-400 mb-1">${timeStr}</span>` : ''}<div class="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 w-72 shadow-sm text-slate-800"><div class="flex items-center gap-2 font-black text-indigo-900 mb-2">📅 일정 제안 (${proposedTimes.length}개 후보)</div>${bodyHtml}${statusBadge}</div>${!isMe ? `<span class="text-[10px] text-slate-400 mb-1">${timeStr}</span>` : ''}</div></div>`;
                } else if (msg.action_type === 'CHALLENGE_CARD') {
                    const gameName = msg.metadata?.game_name || '종목미정';
                    const points = msg.metadata?.reward_points || 0;
                    const status = msg.action_status || 'PENDING';
                    let cardContent = '';
                    if (status === 'PENDING') {
                        if (!isMe) cardContent = `<div class="flex gap-2 mt-3"><button onclick="Boako.Messenger.View.replyChallenge('${msg.message_id}', '${msg.match_id}', 'ACCEPTED')" class="flex-1 bg-red-500 text-white text-xs font-black py-2 rounded-lg">🔥 수락</button><button onclick="Boako.Messenger.View.replyChallenge('${msg.message_id}', '${msg.match_id}', 'REJECTED')" class="flex-1 bg-slate-600 text-white text-xs font-bold py-2 rounded-lg">거절</button></div>`;
                        else cardContent = `<div class="mt-3 text-xs text-slate-400 font-bold text-center bg-white/5 py-1.5 rounded-lg">응답 대기 중... ⏳</div>`;
                    } else if (status === 'ACCEPTED') cardContent = `<div class="mt-3 text-xs text-red-400 font-black text-center bg-red-500/10 py-1.5 rounded-lg border border-red-500/20">🔥 매치 수락됨</div>`;
                    else if (status === 'REJECTED') cardContent = `<div class="mt-3 text-xs text-slate-400 font-bold text-center bg-white/5 py-1.5 rounded-lg">❌ 거절됨</div>`;
                    messagesHtml += `<div class="flex flex-col items-${isMe ? 'end' : 'start'} self-${isMe ? 'end' : 'start'} mb-2">${!isMe ? `<div class="font-bold text-xs text-slate-800 mb-1 ml-1">${senderName}</div>` : ''}<div class="flex items-end gap-2">${isMe ? `<span class="text-[10px] text-slate-400 mb-1">${timeStr}</span>` : ''}<div class="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-2xl p-4 w-64 shadow-lg text-white"><div class="font-black text-red-400 text-xs mb-2">⚔️ 라이벌 매치 도착</div><div class="text-sm font-black text-slate-800 bg-white p-2.5 rounded-lg text-center mb-2">${Boako.Util.escapeHtml(gameName)}</div><div class="text-center text-yellow-400 text-[11px] font-bold">보상: <span class="text-sm">${points} P</span></div>${cardContent}</div>${!isMe ? `<span class="text-[10px] text-slate-400 mb-1">${timeStr}</span>` : ''}</div></div>`;
                } else if (msg.action_type === 'TEAM_JOIN' || msg.action_type === 'TEAM_INVITE') {
                    const isJoin = msg.action_type === 'TEAM_JOIN';
                    let pData = {};
                    try { pData = JSON.parse(msg.content); } catch(e) { pData = { team_name: '오류' }; }
                    const status = msg.action_status || 'PENDING';
                    let btnHtml = '';
                    if (status === 'PENDING' && !isMe) {
                        const fn = isJoin ? 'replyTeamJoin' : 'replyTeamInvite';
                        btnHtml = `<div class="flex gap-2 mt-3"><button onclick="Boako.Messenger.View.${fn}('${msg.message_id}', 'ACCEPTED')" class="flex-1 bg-blue-600 text-white text-xs font-black py-2 rounded-lg">✅ 수락</button><button onclick="Boako.Messenger.View.${fn}('${msg.message_id}', 'REJECTED')" class="flex-1 bg-slate-200 text-slate-600 text-xs font-bold py-2 rounded-lg">거절</button></div>`;
                    } else if (status === 'PENDING') btnHtml = `<div class="mt-3 text-xs text-slate-500 text-center bg-slate-100 py-1.5 rounded-lg">결재 대기 중...</div>`;
                    else if (status === 'ACCEPTED') btnHtml = `<div class="mt-3 text-xs text-blue-600 text-center bg-blue-50 py-1.5 rounded-lg">✅ 승인됨</div>`;
                    else btnHtml = `<div class="mt-3 text-xs text-red-500 text-center bg-red-50 py-1.5 rounded-lg">❌ 거절됨</div>`;
                    messagesHtml += `<div class="flex flex-col items-${isMe ? 'end' : 'start'} self-${isMe ? 'end' : 'start'} mb-2">${!isMe ? `<div class="font-bold text-xs text-slate-800 mb-1 ml-1">${senderName}</div>` : ''}<div class="flex items-end gap-2">${isMe ? `<span class="text-[10px] text-slate-400 mb-1">${timeStr}</span>` : ''}<div class="bg-white border border-blue-200 rounded-2xl p-4 w-64 shadow-sm text-slate-800"><div class="font-black text-blue-600 text-xs mb-2">${isJoin ? '🛡️ 입단 지원' : '💌 스카웃 제안'}</div><div class="text-sm font-bold bg-slate-50 p-2.5 rounded-lg text-center border">[${Boako.Util.escapeHtml(pData.team_name)}] 합류</div>${btnHtml}</div>${!isMe ? `<span class="text-[10px] text-slate-400 mb-1">${timeStr}</span>` : ''}</div></div>`;
                } else if (msg.action_type === 'FIRST_WIN_NOTICE' && !isMe) {
                    // 반려 후 발송되는 '첫 승 판 기록 요청' 쪽지: 링크가 사실과 다르면 관리자에게 신고
                    const nStatus = msg.action_status || 'PENDING';
                    const reportHtml = nStatus === 'PENDING'
                        ? `<button onclick="Boako.Messenger.View.reportFirstWin('${msg.message_id}')" class="mt-3 w-full text-xs font-black py-2 rounded-lg border border-rose-200 text-rose-600 bg-white hover:bg-rose-50">🚩 위 링크가 사실과 달라요 (관리자에게 신고)</button>`
                        : `<div class="mt-3 text-xs text-slate-500 font-bold text-center bg-slate-50 py-1.5 rounded-lg border border-slate-200">🚩 신고 완료 · 관리자가 확인합니다</div>`;
                    messagesHtml += `<div class="flex items-end justify-start gap-2 self-start max-w-[85%]"><div class="bg-white border border-slate-200 text-slate-700 p-3 rounded-2xl rounded-tl-sm shadow-sm text-sm break-words leading-relaxed"><div class="font-bold text-xs text-slate-800 mb-1">${senderName}</div>${Boako.Util.linkifyBga(Boako.Util.escapeHtml(msg.content)).replace(/\n/g, '<br>')}${reportHtml}</div><span class="text-[10px] text-slate-400 mb-1">${timeStr}</span></div>`;
                } else if (msg.type === 'TOGETHER_CHAT' || msg.type === 'CHALLENGE_CHAT') {
                    if (isMe) {
                        messagesHtml += `<div class="flex items-end justify-end gap-2 self-end max-w-[85%]"><span class="text-[10px] text-slate-400 mb-1">${timeStr}</span><div class="bg-sky-600 text-white p-3 rounded-2xl rounded-tr-sm shadow-sm text-sm break-words leading-relaxed">${Boako.Util.linkifyBga(Boako.Util.escapeHtml(msg.content)).replace(/\n/g, '<br>')}</div></div>`;
                    } else {
                        messagesHtml += `<div class="flex items-end justify-start gap-2 self-start max-w-[85%]"><div class="bg-white border border-slate-200 text-slate-700 p-3 rounded-2xl rounded-tl-sm shadow-sm text-sm break-words leading-relaxed"><div class="font-bold text-xs text-slate-800 mb-1">${senderName}</div>${Boako.Util.linkifyBga(Boako.Util.escapeHtml(msg.content)).replace(/\n/g, '<br>')}</div><span class="text-[10px] text-slate-400 mb-1">${timeStr}</span></div>`;
                    }
                } else {
                    if (isMe) {
                        messagesHtml += `<div class="flex items-end justify-end gap-2 self-end max-w-[85%]"><span class="text-[10px] text-slate-400 mb-1">${timeStr}</span><div class="bg-indigo-500 text-white p-3 rounded-2xl rounded-tr-sm shadow-sm text-sm break-words leading-relaxed">${Boako.Util.linkifyBga(Boako.Util.escapeHtml(msg.content)).replace(/\n/g, '<br>')}</div></div>`;
                    } else {
                        messagesHtml += `<div class="flex items-end justify-start gap-2 self-start max-w-[85%]"><div class="bg-white border border-slate-200 text-slate-700 p-3 rounded-2xl rounded-tl-sm shadow-sm text-sm break-words leading-relaxed"><div class="font-bold text-xs text-slate-800 mb-1">${senderName}</div>${Boako.Util.linkifyBga(Boako.Util.escapeHtml(msg.content)).replace(/\n/g, '<br>')}</div><span class="text-[10px] text-slate-400 mb-1">${timeStr}</span></div>`;
                    }
                }
            });
            messagesHtml += '</div>';

            const canAdminName = Boako.Messenger.isAdmin === true && !room.isMatchChannel && !room.isTogether && !room.isChallengeChat;
            // 첫 승 반려 쪽지 / 첫 승 신고 쪽지가 오간 대화방에서는 관리자 이름으로 자동 발송
            const isFirstWinThread = canAdminName && room.messages.some(m =>
                m.action_type === 'FIRST_WIN_NOTICE' || String(m.content || '').startsWith('🚩 [첫 승 판 번호 신고]'));
            const adminToggleHtml = canAdminName ? `
                <label class="px-4 pt-3 bg-white border-t border-slate-200 flex items-center gap-2 text-xs font-bold text-slate-600 ${isFirstWinThread ? '' : 'cursor-pointer'} select-none">
                    <input type="checkbox" ${(isFirstWinThread || Boako.Messenger.sendAsAdmin) ? 'checked' : ''} ${isFirstWinThread ? 'disabled' : ''} onchange="Boako.Messenger.setSendAsAdmin(this.checked)">
                    <span>관리자 이름으로 보내기${isFirstWinThread ? ' (첫 승 신고·반려 대화: 자동)' : ''}</span>
                </label>` : '';
            const inputHtml = adminToggleHtml + `
                <div class="p-4 bg-white ${canAdminName ? '' : 'border-t border-slate-200'} flex gap-2 z-10">
                    <textarea id="chat-input" rows="1" placeholder="메시지를 입력하세요... (엔터로 전송)" class="flex-1 resize-none border border-slate-300 rounded-xl p-3 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"></textarea>
                    <button onclick="Boako.Messenger.View.executeChatSend()" class="bg-slate-800 hover:bg-slate-900 text-white px-5 rounded-xl font-bold transition-colors flex items-center justify-center">전송</button>
                </div>
            `;

            contentContainer.innerHTML = bannerHtml + messagesHtml + inputHtml;

            const scrollArea = document.getElementById('chat-scroll-area');
            if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
            
            Boako.Messenger.View.refreshRoomList(); 
            
            const chatInput = document.getElementById('chat-input');
            if(chatInput) {
                chatInput.addEventListener('keydown', function(e) {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); Boako.Messenger.View.executeChatSend(); }
                });
                chatInput.focus();
            }
        },

        executeChatSend: async () => {
            const roomId = Boako.Messenger.currentRoomId;
            const inputEl = document.getElementById('chat-input');
            if (!roomId || !inputEl) return;

            const content = inputEl.value.trim();
            if (!content) return;

            const room = Boako.Messenger.chatRooms[roomId];
            inputEl.value = ''; 

            let success = false;
            if (room.isMatchChannel) {
                success = await Boako.Messenger.sendMatchChannel(room.seasonNo, room.gameName, content);
            } else if (room.isTogether) {
                success = await Boako.Messenger.sendTogetherChat(room.postId, content);
            } else if (room.isChallengeChat) {
                success = await Boako.Messenger.sendChallengeChat(room.challengeId, content);
            } else {
                const matchId = room.isMatch ? room.id : null;
const metadata = room.isMatch ? { match_type: room.matchType, game_name: room.gameName } : {};
                success = await Boako.Messenger.sendDirect(room.otherId, content, room.otherName, 'DEFAULT', metadata, matchId, Boako.Messenger.isAdmin === true && (!!Boako.Messenger.sendAsAdmin || (room.messages || []).some(m => m.action_type === 'FIRST_WIN_NOTICE' || String(m.content || '').startsWith('🚩 [첫 승 판 번호 신고]'))));
            }

            if (success) {
                await Boako.Messenger.View.refreshRoomList();
                Boako.Messenger.View.openRoom(roomId); 
            } else {
                Boako.Util.toast("❌ 전송에 실패했습니다.");
            }
        },

        promptScheduleProposal: async (roomId) => {
            const room = Boako.Messenger.chatRooms[roomId];
            if (!room.isMatch) { Boako.Util.toast("매치 전용 대화방에서만 가능합니다."); return; }

            Boako.Messenger.ScheduleModal.open(roomId);
        },

        reportFirstWin: async (messageId) => {
            if (!confirm('안내된 링크가 사실과 다르다고 관리자에게 신고하시겠습니까?\n신고하면 해당 첫 승 업적은 자동 승인되지 않고 관리자 확인을 거칩니다.')) return;
            const { error } = await Boako.db.rpc('report_first_win_link', { p_message_id: Number(messageId) });
            if (error) { Boako.Util.toast('❌ 신고에 실패했습니다: ' + (error.message || '')); return; }
            Boako.Util.toast('🚩 신고가 접수되었습니다. 관리자가 확인합니다.');
            await Boako.Messenger.View.refreshRoomList(); Boako.Messenger.View.openRoom(Boako.Messenger.currentRoomId);
        },

        replySchedule: async (messageId, status, chosenTime = null) => {
            if (!confirm(`이 일정을 ${status === 'ACCEPTED' ? '수락' : '거절'}하시겠습니까?`)) return;
            await Boako.db.from('messages').update({ action_status: status }).eq('message_id', messageId);
            if (status === 'ACCEPTED') {
                const { error } = await Boako.db.rpc('confirm_direct_match_schedule', { p_message_id: messageId, p_chosen_time: chosenTime });
                if (error) {
                    Boako.Util.toast("캘린더 등록에 실패했습니다: " + error.message);
                } else {
                    if (window.sfx) window.sfx.rosterLock();
                    Boako.Util.toast("🎉 일정이 수락되어 캘린더에 공식 등록되었습니다!");
                }
            }
            await Boako.Messenger.fetchUnreadCount(); if (Boako.Auth && Boako.Auth.renderWidget) Boako.Auth.renderWidget(); await Boako.Messenger.View.refreshRoomList(); Boako.Messenger.View.openRoom(Boako.Messenger.currentRoomId);
        },

        replyChallenge: async (messageId, matchId, status) => {
            if (!confirm(`라이벌 도전을 ${status === 'ACCEPTED' ? '수락' : '거절'}하시겠습니까?`)) return;
            try {
                const { error } = await Boako.db.rpc('respond_to_rival_match', { p_match_id: matchId, p_action: status });
                if (error) throw new Error(error.message || "처리 실패");
                if (status === 'ACCEPTED' && window.sfx) window.sfx.rosterLock();
                Boako.Util.toast(`✅ 라이벌 도전을 처리했습니다!`);

                // 🌟 팀 리그 외 활동(라이벌전 수락) 성공 시 오늘의 주사위 시도 (하루 1회, 이미 굴렸으면 조용히 무시)
                // 거절(REJECTED)이 아니라 수락(ACCEPTED)했을 때만 발동
                if (status === 'ACCEPTED') Boako.Util.tryRollDailyDice();

                await Boako.Messenger.fetchUnreadCount(); if (Boako.Auth && Boako.Auth.renderWidget) Boako.Auth.renderWidget(); await Boako.Messenger.View.refreshRoomList(); Boako.Messenger.View.openRoom(Boako.Messenger.currentRoomId);
            } catch (err) { alert(err.message); }
        },

        replyTeamJoin: async (messageId, status) => {
            if (!confirm(`가입 신청을 ${status === 'ACCEPTED' ? '수락' : '거절'}하시겠습니까?`)) return;
            try {
                const { error } = await Boako.db.rpc('respond_to_team_join', { p_message_id: messageId, p_action: status });
                if (error) throw new Error(error.message || "처리 실패");
                Boako.Util.toast(`✅ 가입 신청을 처리했습니다!`);
                await Boako.Messenger.fetchUnreadCount(); if (Boako.Auth && Boako.Auth.renderWidget) Boako.Auth.renderWidget(); await Boako.Messenger.View.refreshRoomList(); Boako.Messenger.View.openRoom(Boako.Messenger.currentRoomId);
            } catch (err) { alert(err.message); }
        },

        replyTeamInvite: async (messageId, status) => {
            if (!confirm(`스카웃 제안을 ${status === 'ACCEPTED' ? '수락' : '거절'}하시겠습니까?`)) return;
            try {
                const { error } = await Boako.db.rpc('respond_to_team_invite', { p_message_id: messageId, p_action: status });
                if (error) throw new Error(error.message || "처리 실패");
                Boako.Util.toast(`✅ 영입 제안을 처리했습니다!`);
                await Boako.Messenger.fetchUnreadCount(); if (Boako.Auth && Boako.Auth.renderWidget) Boako.Auth.renderWidget(); await Boako.Messenger.View.refreshRoomList(); Boako.Messenger.View.openRoom(Boako.Messenger.currentRoomId);
            } catch (err) { alert(err.message); }
        }
    }
};

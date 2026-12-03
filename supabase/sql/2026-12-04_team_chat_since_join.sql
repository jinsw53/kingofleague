-- 팀챗: 팀에 들어오기 전 대화는 안 보이게
-- 문제: "채팅 조회 가능" 정책이 '지금 활성 팀원인가'만 봐서, 새로 들어온 팀원도 팀 창단 때부터의 대화를 다 읽을 수 있었음.
-- 수정: 지금의 활성 소속(team_members 행)의 joined_at 이후에 쓰인 메시지만 보임.
--   - 탈퇴 후 재가입은 새 행(새 joined_at)으로 들어가므로(트리거가 직접 복귀를 막음), 재가입하면 재가입 시점 이후만 보임.
--   - joined_at은 trg_guard_client_columns가 클라이언트 수정을 막고 있어 조작으로 과거 대화를 열 수 없음.
--   - 실시간(Broadcast)은 새 메시지를 그 순간의 활성 팀원에게만 보내므로 따로 고칠 것 없음.

drop policy if exists "채팅 조회 가능" on public.team_chats;
create policy "채팅 조회 가능" on public.team_chats
  for select
  using (exists (
    select 1
    from team_members tm
    join profiles p on p.full_name = tm.player_name
    where p.id = auth.uid()
      and tm.team_id = team_chats.team_id
      and tm.is_active = true
      and team_chats.created_at >= tm.joined_at
  ));

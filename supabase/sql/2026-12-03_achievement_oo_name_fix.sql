-- 업적 이름의 'OO' 자리표시자 치환 (OO매니아 → 아크 노바 매니아)
-- 1) 업적 포인트 지급 내역 문구: "🏅 업적 달성: OO매니아 (동) (아크 노바)" → "🏅 업적 달성: 아크 노바 매니아 (동)"
-- 2) 이미 쌓인 point_history 문구도 같은 형식으로 일괄 정정

CREATE OR REPLACE FUNCTION public.fn_grant_achievement_rewards()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_achievement record;
    v_item_id text;
    v_game_name text;
    v_display_name text;
BEGIN
    SELECT * INTO v_achievement FROM public.achievements WHERE id = NEW.achievement_id;
    IF NOT FOUND THEN RETURN NEW; END IF;

    v_game_name := nullif(btrim(NEW.meta->>'game_name'), '');
    v_display_name := v_achievement.name;

    IF position('OO' in v_display_name) > 0 THEN
        -- 'OO' 자리에 게임 이름을 끼워 넣음: "OO매니아 (동)" → "아크 노바 매니아 (동)"
        v_display_name := btrim(regexp_replace(v_display_name, 'OO\s*', coalesce(v_game_name || ' ', ''), 'g'));
    ELSIF v_game_name IS NOT NULL THEN
        v_display_name := v_display_name || ' (' || v_game_name || ')';
    END IF;

    -- 1. 포인트 지급
    IF v_achievement.point_reward IS NOT NULL AND v_achievement.point_reward > 0 THEN
        UPDATE public.profiles SET points = points + v_achievement.point_reward WHERE id = NEW.user_id;
        INSERT INTO public.point_history (user_id, point_change, description)
        VALUES (NEW.user_id, v_achievement.point_reward, '🏅 업적 달성: ' || v_display_name);
    END IF;

    -- 2. 인벤토리 배지 지급 — 매 획득(user_achievements 행)마다 별도의 인벤토리 아이템으로 생성
    v_item_id := 'achv_' || v_achievement.code || '_' || NEW.id;

    INSERT INTO public.inventory (user_id, item_id, quantity, item_type, is_equipped, season_no, meta)
    VALUES (NEW.user_id, v_item_id, 1, 'BADGE', false, NEW.season_no, NEW.meta);

    RETURN NEW;
END;
$$;

-- 기존 내역 정정: "🏅 업적 달성: OO매니아 (동) (아크 노바)" → "🏅 업적 달성: 아크 노바 매니아 (동)"
UPDATE public.point_history
SET description = regexp_replace(
        description,
        '^(🏅 업적 달성: )OO\s*(매니아 \([^)]*\)) \((.+)\)$',
        '\1\3 \2')
WHERE description ~ '^🏅 업적 달성: OO\s*매니아 \([^)]*\) \(.+\)$';

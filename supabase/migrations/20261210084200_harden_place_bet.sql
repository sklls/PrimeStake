-- Move two betting rules from the app into the database, so every client of
-- this database obeys them (the older bcl-bet deployment does not check them).
--
-- 1. Referees cannot bet or enter fantasy contests. They see every event
--    before anyone else, so this was only enforced in PrimeStake's routes.
-- 2. A pre-match market stops taking bets at kick-off (match_date), not only
--    once a referee starts live scoring. A match nobody scores stayed
--    'upcoming' after it began, so bets could be placed on a known result.
--
-- Body is the live place_bet with those two checks added.

CREATE OR REPLACE FUNCTION public.place_bet(p_user_id uuid, p_market_id uuid, p_bet_option_id uuid, p_amount numeric)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_bet_id UUID;
  v_balance NUMERIC;
  v_role TEXT;
  v_amount NUMERIC := ROUND(p_amount, 2);
  v_status market_status;
  v_phase TEXT;
  v_match_id UUID;
  v_min NUMERIC;
  v_max NUMERIC;
  v_match_status match_status;
  v_match_date TIMESTAMPTZ;
BEGIN
  SELECT status, phase, match_id, min_bet, max_bet
    INTO v_status, v_phase, v_match_id, v_min, v_max
    FROM markets WHERE id = p_market_id FOR UPDATE;

  IF v_status IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'Market is not open for betting';
  END IF;

  IF v_phase = 'pre' THEN
    SELECT status, match_date INTO v_match_status, v_match_date FROM matches WHERE id = v_match_id;
    IF v_match_status IS DISTINCT FROM 'upcoming' OR NOW() >= v_match_date THEN
      RAISE EXCEPTION 'Betting on this market closed when the match started';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bet_options WHERE id = p_bet_option_id AND market_id = p_market_id
  ) THEN
    RAISE EXCEPTION 'Invalid bet option';
  END IF;

  IF v_amount IS NULL OR v_amount < v_min THEN
    RAISE EXCEPTION 'The minimum bet is % CR', trim_scale(v_min);
  END IF;
  IF v_max IS NOT NULL AND v_amount > v_max THEN
    RAISE EXCEPTION 'The most you can bet here is % CR', trim_scale(v_max);
  END IF;

  SELECT wallet_balance, role::text INTO v_balance, v_role
  FROM profiles WHERE id = p_user_id FOR UPDATE;

  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_role = 'umpire' THEN
    RAISE EXCEPTION 'Referee accounts cannot place bets';
  END IF;
  IF v_balance < v_amount THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  UPDATE profiles SET wallet_balance = wallet_balance - v_amount
  WHERE id = p_user_id;

  INSERT INTO bets (user_id, market_id, bet_option_id, amount)
  VALUES (p_user_id, p_market_id, p_bet_option_id, v_amount)
  RETURNING id INTO v_bet_id;

  UPDATE bet_options SET total_amount_bet = total_amount_bet + v_amount
  WHERE id = p_bet_option_id;

  UPDATE markets SET total_pool = total_pool + v_amount, updated_at = NOW()
  WHERE id = p_market_id;

  INSERT INTO transactions (user_id, type, amount, description, reference_id)
  VALUES (p_user_id, 'bet', -v_amount, 'Bet placed', v_bet_id);

  RETURN json_build_object('bet_id', v_bet_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.place_bet(uuid, uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_bet(uuid, uuid, uuid, numeric) TO service_role;

-- enter_contest: the same referee rule, checked before any money moves.
CREATE OR REPLACE FUNCTION public.enter_contest_referee_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM profiles WHERE id = NEW.user_id AND role = 'umpire') THEN
    RAISE EXCEPTION 'Referee accounts cannot enter fantasy contests';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enter_contest_referee_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contest_entries_referee_guard ON public.contest_entries;
CREATE TRIGGER contest_entries_referee_guard
  BEFORE INSERT ON public.contest_entries
  FOR EACH ROW EXECUTE FUNCTION public.enter_contest_referee_guard();

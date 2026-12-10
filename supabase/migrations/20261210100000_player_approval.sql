-- Player approval: the weekly stipend goes only to players an admin approved.
--
-- Sign-up is open and the stipend is free credit, so anyone could open many
-- accounts, collect a stipend on each, and pour it into one account through
-- the shared pools, fantasy prizes or the jackpot. New accounts now start
-- unapproved; an admin approves them on the Users page.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT false;

-- Everyone already here is someone you let in, so they stay eligible.
UPDATE public.profiles SET approved = true WHERE approved = false;

-- Body is the live grant_stipend; only the WHERE clause gained "AND approved".
CREATE OR REPLACE FUNCTION public.grant_stipend(p_week_start date, p_amount numeric, p_granted_by uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_amount NUMERIC := ROUND(p_amount, 2);
  v_players INT := 0;
BEGIN
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'The stipend is set to nothing';
  END IF;

  -- The primary key is what makes this once a week: a second call fails here
  -- before any credits move.
  BEGIN
    INSERT INTO stipend_grants (week_start, amount, granted_by)
    VALUES (p_week_start, v_amount, p_granted_by);
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'This week''s stipend has already been given';
  END;

  WITH paid AS (
    UPDATE profiles SET wallet_balance = wallet_balance + v_amount
     WHERE role = 'user' AND approved
    RETURNING id
  )
  INSERT INTO transactions (user_id, type, amount, description)
  SELECT id, 'stipend'::transaction_type, v_amount, 'Weekly stipend' FROM paid;
  GET DIAGNOSTICS v_players = ROW_COUNT;

  UPDATE stipend_grants SET players = v_players WHERE week_start = p_week_start;

  RETURN json_build_object('players', v_players, 'amount', v_amount);
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_stipend(date, numeric, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_stipend(date, numeric, uuid) TO service_role;

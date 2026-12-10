-- Signed-in players could read every other player's wallet_balance and role
-- straight from /rest/v1/profiles. Nothing in the app reads another player's
-- profile with a player's session: the leaderboard and admin pages read on the
-- server with the service-role key. Players keep reading their own row.
DROP POLICY IF EXISTS "Authenticated users can view all profiles for leaderboard" ON public.profiles;

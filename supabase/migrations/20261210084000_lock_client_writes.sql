-- Close the client write path into public tables.
--
-- profiles had an "update own profile" policy with no column limits, and the
-- anon/authenticated roles held table-wide INSERT/UPDATE/DELETE grants. Any
-- signed-in player could PATCH /rest/v1/profiles?id=eq.<self> with
-- {"role":"admin","wallet_balance":99999999} using the public anon key.
--
-- Neither app writes from the browser: every write goes through a server
-- route with the service-role key, or a SECURITY DEFINER RPC. So the browser
-- roles lose write access to every public table, and keep SELECT (still
-- filtered by RLS).

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- Tables created later by the migration owner start without them too.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;

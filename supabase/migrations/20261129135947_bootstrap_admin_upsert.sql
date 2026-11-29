/*
# Keep admin password hash in sync with server environment

1. Plain-English explanation
- bootstrap_admin previously stored the admin password hash only once. If the server's
  ADMIN_PASSWORD was later changed, the stored hash would no longer match and admin
  functions would fail. Now the server refreshes the stored hash on every startup, so the
  environment variable remains the single source of truth.

2. Functions modified (bodies only):
- bootstrap_admin: upserts the hash (ON CONFLICT DO UPDATE) instead of ignoring conflicts.

3. Security
- No changes to roles, grants or RLS.
*/

CREATE OR REPLACE FUNCTION bootstrap_admin(p_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_password IS NULL OR length(p_password) < 1 OR length(p_password) > 200 THEN
    RAISE EXCEPTION 'invalid admin password';
  END IF;
  INSERT INTO public.admin_config (id, password_hash)
  VALUES (1, extensions.crypt(p_password, extensions.gen_salt('bf')))
  ON CONFLICT (id) DO UPDATE
  SET password_hash = extensions.crypt(p_password, extensions.gen_salt('bf'));
END;
$$;
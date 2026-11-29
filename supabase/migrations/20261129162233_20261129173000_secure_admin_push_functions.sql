/*
# Secure admin push notification functions

1. Functions
- `admin_get_push_config(p_password)` returns the server's Web Push key pair only after verifying the admin password.
- `admin_create_push_config(...)` stores the first generated key pair after verifying the admin password and never replaces an existing pair.
- `admin_upsert_push_subscription(...)` stores one admin device subscription after verifying the admin password.
- `admin_list_push_subscriptions(p_password)` returns stored device subscriptions only after verifying the admin password.
- `admin_delete_push_subscription(...)` removes expired device subscriptions after verifying the admin password.

2. Security
- Push tables remain inaccessible directly to browser roles.
- Every function uses `SECURITY DEFINER`, a fixed empty search path, explicit `public` schema qualification, and bcrypt verification against the existing admin password hash.
- Functions are granted only to the anon role because the existing Express server uses the app's public Supabase connection and supplies the password after checking its admin session.
- The private Web Push key is returned only to the server-side route, never to the browser.

3. Important Notes
- Existing push subscriptions and keys are preserved.
- The functions allow the current runtime to work without depending on a service-role connection being present.
*/

DROP FUNCTION IF EXISTS public.admin_get_push_config(text);
CREATE FUNCTION public.admin_get_push_config(p_password text)
RETURNS TABLE (public_key text, private_key text, subject text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = extensions.crypt(p_password, c.password_hash)
  ) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  RETURN QUERY
  SELECT c.public_key, c.private_key, c.subject
  FROM public.admin_push_config c
  WHERE c.id = true;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_create_push_config(text, text, text, text);
CREATE FUNCTION public.admin_create_push_config(
  p_public_key text,
  p_private_key text,
  p_subject text,
  p_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = extensions.crypt(p_password, c.password_hash)
  ) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  INSERT INTO public.admin_push_config (id, public_key, private_key, subject)
  VALUES (true, p_public_key, p_private_key, p_subject)
  ON CONFLICT (id) DO NOTHING;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_upsert_push_subscription(text, text, text, text, text);
CREATE FUNCTION public.admin_upsert_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text,
  p_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = extensions.crypt(p_password, c.password_hash)
  ) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  INSERT INTO public.admin_push_subscriptions (endpoint, p256dh, auth, user_agent, last_seen_at)
  VALUES (p_endpoint, p_p256dh, p_auth, p_user_agent, now())
  ON CONFLICT (endpoint) DO UPDATE SET
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    user_agent = EXCLUDED.user_agent,
    last_seen_at = now();
END;
$$;

DROP FUNCTION IF EXISTS public.admin_list_push_subscriptions(text);
CREATE FUNCTION public.admin_list_push_subscriptions(p_password text)
RETURNS TABLE (endpoint text, p256dh text, auth text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = extensions.crypt(p_password, c.password_hash)
  ) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  RETURN QUERY
  SELECT s.endpoint, s.p256dh, s.auth
  FROM public.admin_push_subscriptions s;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_delete_push_subscription(text, text);
CREATE FUNCTION public.admin_delete_push_subscription(p_endpoint text, p_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = extensions.crypt(p_password, c.password_hash)
  ) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  DELETE FROM public.admin_push_subscriptions WHERE endpoint = p_endpoint;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_push_config(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_create_push_config(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_upsert_push_subscription(text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_push_subscriptions(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_delete_push_subscription(text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.admin_get_push_config(text) TO anon;
GRANT EXECUTE ON FUNCTION public.admin_create_push_config(text, text, text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_push_subscription(text, text, text, text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.admin_list_push_subscriptions(text) TO anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_push_subscription(text, text) TO anon;
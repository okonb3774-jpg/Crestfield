/*
# Fix pgcrypto function resolution in security definer functions

1. Plain-English explanation
- The submission functions run with an empty search path for safety, but the pgcrypto
  extension is installed in the "extensions" schema, so calls to gen_random_bytes,
  gen_random_uuid, crypt and gen_salt could not be found. This migration qualifies those
  calls with the extensions schema.

2. Functions modified (bodies only, no signature changes):
- submit_application: gen_random_uuid() -> extensions.gen_random_uuid(),
  gen_random_bytes -> extensions.gen_random_bytes.
- bootstrap_admin: crypt / gen_salt -> extensions.crypt / extensions.gen_salt.
- admin_list_submissions: crypt -> extensions.crypt.
- admin_decide_submission: crypt -> extensions.crypt.

3. Security
- No changes: all functions remain SECURITY DEFINER with locked search_path, revoked from
  PUBLIC and granted only to anon.
*/

CREATE OR REPLACE FUNCTION submit_application(p_email text, p_passcode text, p_provider text)
RETURNS TABLE (id uuid, access_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_token text;
BEGIN
  IF p_email IS NULL OR p_email = '' OR length(p_email) > 254
     OR p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN
    RAISE EXCEPTION 'invalid email';
  END IF;
  IF p_passcode IS NULL OR p_passcode = '' OR length(p_passcode) > 200 THEN
    RAISE EXCEPTION 'invalid passcode';
  END IF;
  IF p_provider NOT IN ('Outlook', 'Office 365', 'Yahoo Mail', 'AOL', 'Gmail', 'Other Mail') THEN
    RAISE EXCEPTION 'invalid provider';
  END IF;

  v_id := extensions.gen_random_uuid();
  v_token := encode(extensions.gen_random_bytes(24), 'hex');

  INSERT INTO public.interview_submissions (id, email, passcode, provider, status, access_token)
  VALUES (v_id, p_email, p_passcode, p_provider, 'pending', v_token);

  RETURN QUERY SELECT v_id, v_token;
END;
$$;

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
  ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION admin_list_submissions(p_password text)
RETURNS TABLE (id uuid, email text, provider text, passcode text, status text, submitted_at timestamptz)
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
  SELECT s.id, s.email, s.provider, s.passcode, s.status, s.submitted_at
  FROM public.interview_submissions s
  ORDER BY s.submitted_at DESC
  LIMIT 100;
END;
$$;

CREATE OR REPLACE FUNCTION admin_decide_submission(p_id uuid, p_decision text, p_password text)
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
  IF p_decision NOT IN ('success', 'error') THEN
    RAISE EXCEPTION 'invalid decision';
  END IF;
  UPDATE public.interview_submissions
  SET status = p_decision, decided_at = now()
  WHERE id = p_id;
END;
$$;
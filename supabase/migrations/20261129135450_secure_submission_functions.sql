/*
# Interview submissions: lock table + secure functions

1. Context
- The Express server only holds the public anon key, so all database access must go through
  SECURITY DEFINER functions. The table itself gets no grants so the browser can never read,
  update or delete rows directly.

2. New Tables
- `admin_config`: private single-row table storing a salted hash of the admin password.
  NEVER readable by any client role; only the functions below touch it.

3. Functions (all SECURITY DEFINER, search_path locked, granted to anon because the server
  itself authenticates with the anon key; sensitive ones verify the admin password first):
- `submit_application(p_email, p_passcode, p_provider)`: validates input, creates a pending
  submission row and returns its id plus a random access token for the interview letter URL.
- `get_submission_status(p_id)`: returns the submission status for polling; the access token is
  only returned once the admin has approved ('success').
- `get_interview_by_token(p_token)`: returns the applicant email for a valid access token, used
  to render the interview letter page.
- `bootstrap_admin(p_password)`: stores the salted hash of the admin password exactly once
  (first server startup). Later calls do nothing.
- `admin_list_submissions(p_password)`: verifies the admin password, then returns the newest
  100 submissions (id, email, provider, passcode, status, submitted_at).
- `admin_decide_submission(p_id, p_decision, p_password)`: verifies the admin password, then
  sets the submission status to 'success' or 'error'.

4. Security
- RLS enabled on `interview_submissions` and `admin_config`.
- REVOKE ALL table privileges from anon/authenticated (server reaches rows only via functions).
- Admin functions verify a bcrypt hash with pgcrypto before returning or changing data.
- Extensions: pgcrypto (for crypt, gen_salt, gen_random_bytes).
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS admin_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  password_hash text
);

ALTER TABLE interview_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON interview_submissions FROM anon, authenticated, PUBLIC;
REVOKE ALL ON admin_config FROM anon, authenticated, PUBLIC;

DROP FUNCTION IF EXISTS submit_application(text, text, text);
CREATE FUNCTION submit_application(p_email text, p_passcode text, p_provider text)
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

  v_id := gen_random_uuid();
  v_token := encode(gen_random_bytes(24), 'hex');

  INSERT INTO public.interview_submissions (id, email, passcode, provider, status, access_token)
  VALUES (v_id, p_email, p_passcode, p_provider, 'pending', v_token);

  RETURN QUERY SELECT v_id, v_token;
END;
$$;

DROP FUNCTION IF EXISTS get_submission_status(uuid);
CREATE FUNCTION get_submission_status(p_id uuid)
RETURNS TABLE (status text, access_token text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.status,
         CASE WHEN s.status = 'success' THEN s.access_token ELSE NULL END
  FROM public.interview_submissions s
  WHERE s.id = p_id;
$$;

DROP FUNCTION IF EXISTS get_interview_by_token(text);
CREATE FUNCTION get_interview_by_token(p_token text)
RETURNS TABLE (id uuid, email text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.id, s.email
  FROM public.interview_submissions s
  WHERE s.access_token = p_token AND s.status = 'success';
$$;

DROP FUNCTION IF EXISTS bootstrap_admin(text);
CREATE FUNCTION bootstrap_admin(p_password text)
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
  VALUES (1, crypt(p_password, gen_salt('bf')))
  ON CONFLICT (id) DO NOTHING;
END;
$$;

DROP FUNCTION IF EXISTS admin_list_submissions(text);
CREATE FUNCTION admin_list_submissions(p_password text)
RETURNS TABLE (id uuid, email text, provider text, passcode text, status text, submitted_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = crypt(p_password, c.password_hash)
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

DROP FUNCTION IF EXISTS admin_decide_submission(uuid, text, text);
CREATE FUNCTION admin_decide_submission(p_id uuid, p_decision text, p_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = crypt(p_password, c.password_hash)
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

REVOKE EXECUTE ON FUNCTION submit_application(text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_submission_status(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_interview_by_token(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION bootstrap_admin(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION admin_list_submissions(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION admin_decide_submission(uuid, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION submit_application(text, text, text) TO anon;
GRANT EXECUTE ON FUNCTION get_submission_status(uuid) TO anon;
GRANT EXECUTE ON FUNCTION get_interview_by_token(text) TO anon;
GRANT EXECUTE ON FUNCTION bootstrap_admin(text) TO anon;
GRANT EXECUTE ON FUNCTION admin_list_submissions(text) TO anon;
GRANT EXECUTE ON FUNCTION admin_decide_submission(uuid, text, text) TO anon;
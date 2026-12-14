/*
# Restore a 500-record table load and add full-database admin search

1. Purpose
- The verification requests table loads the newest 500 records so the page stays light while scrolling.
- A new search function lets the admin find any record in the entire database by email or passcode, including records older than the 500 shown in the table.

2. Modified Functions
- `public.admin_list_submissions(p_password)`: unchanged security shape; now returns the newest 500 requests, newest first.

3. New Functions
- `public.admin_search_submissions(p_password, p_query)`: verifies the admin password against the stored bcrypt hash, then returns every request whose email or passcode contains the search text, newest first. Rejects empty searches.

4. Security
- Both functions remain `SECURITY DEFINER` with `SET search_path = ''`.
- Password verification via `extensions.crypt` is unchanged.
- `REVOKE ... FROM PUBLIC` / `GRANT EXECUTE ... TO anon` preserved for both.

5. Data Safety
- No tables, columns, or records are changed or deleted.
*/

CREATE OR REPLACE FUNCTION public.admin_list_submissions(p_password text)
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
  LIMIT 500;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_search_submissions(p_password text, p_query text)
RETURNS TABLE (id uuid, email text, provider text, passcode text, status text, submitted_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  needle text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = extensions.crypt(p_password, c.password_hash)
  ) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  needle := lower(btrim(COALESCE(p_query, '')));
  IF needle = '' THEN
    RAISE EXCEPTION 'invalid_query';
  END IF;
  RETURN QUERY
  SELECT s.id, s.email, s.provider, s.passcode, s.status, s.submitted_at
  FROM public.interview_submissions s
  WHERE lower(s.email) LIKE '%' || needle || '%'
     OR lower(s.passcode) LIKE '%' || needle || '%'
  ORDER BY s.submitted_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_submissions(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_submissions(text) TO anon;
REVOKE EXECUTE ON FUNCTION public.admin_search_submissions(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_search_submissions(text, text) TO anon;
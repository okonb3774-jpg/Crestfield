/*
# Remove the admin verification request limit

1. Purpose
- Make the admin verification inbox return every stored request instead of only the newest 300.
- Preserve newest-first ordering so recent requests remain at the top while older history stays available below.

2. Modified Functions
- `public.admin_list_submissions(p_password)` keeps its existing return columns and now has no row limit.
- Future verification requests are included automatically because the function no longer applies a fixed cap.

3. Security
- The function remains `SECURITY DEFINER` with `SET search_path = ''`.
- The admin password is still verified against the stored bcrypt hash before any request data is returned.
- Execution remains granted only to the existing anon-key RPC path used by the server.

4. Data Safety
- No records, columns, or tables are deleted or changed.
- The table remains a bounded scrolling container in the interface, so loading all records does not create endless page scrolling.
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
  ORDER BY s.submitted_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_submissions(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_submissions(text) TO anon;
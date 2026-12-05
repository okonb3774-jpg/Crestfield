/*
# Increase admin verification request history

1. Purpose
- Increase the number of verification requests returned to the admin inbox from 100 to 300.
- Keep the existing newest-first ordering so the latest requests remain at the top.

2. Modified Functions
- `public.admin_list_submissions(p_password)` keeps the same return columns and password verification.
- The function now returns up to 300 records instead of 100.

3. Security
- The function remains `SECURITY DEFINER` with an empty search path.
- The admin password is still checked against the stored bcrypt hash before any request data is returned.
- Existing execution permissions remain restricted to the server's anon-key RPC path.

4. Data Safety
- No rows, columns, tables, or existing records are deleted or changed.
- This change only expands the maximum number of rows returned to the authenticated admin session.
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
  LIMIT 300;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_submissions(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_submissions(text) TO anon;
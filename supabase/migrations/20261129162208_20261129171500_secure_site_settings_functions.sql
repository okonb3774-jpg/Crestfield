/*
# Secure persistent site settings functions

1. Functions
- `get_site_settings()` returns the single public invitation settings row for the server to render the public pages.
- `admin_save_site_settings(...)` verifies the existing admin password before inserting or updating the settings row.

2. Security
- The settings table remains inaccessible directly to browser roles.
- Public settings are exposed only through the read-only function because those values already appear on the public invitation pages.
- The write function is callable through the existing anon-key server connection, but it requires the stored bcrypt-verified admin password before changing anything.
- Both functions use a fixed search path and explicit schema qualification.

3. Important Notes
- This matches the existing application's secure function pattern, so it works in runtimes where only the public Supabase connection is available.
- Existing settings are preserved; the write function updates the single settings row in place.
*/

DROP FUNCTION IF EXISTS public.get_site_settings();
CREATE FUNCTION public.get_site_settings()
RETURNS TABLE (
  site_title text,
  heading text,
  description text,
  countdown_target text,
  event_date text,
  event_time text,
  event_venue text,
  button_text text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.site_title,
         s.heading,
         s.description,
         s.countdown_target,
         s.event_date,
         s.event_time,
         s.event_venue,
         s.button_text
  FROM public.site_settings s
  WHERE s.id = true;
$$;

DROP FUNCTION IF EXISTS public.admin_save_site_settings(text, text, text, text, text, text, text, text, text);
CREATE FUNCTION public.admin_save_site_settings(
  p_site_title text,
  p_heading text,
  p_description text,
  p_countdown_target text,
  p_event_date text,
  p_event_time text,
  p_event_venue text,
  p_button_text text,
  p_password text
)
RETURNS TABLE (
  site_title text,
  heading text,
  description text,
  countdown_target text,
  event_date text,
  event_time text,
  event_venue text,
  button_text text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.admin_config c
    WHERE c.password_hash IS NOT NULL
      AND c.password_hash = extensions.crypt(p_password, c.password_hash)
  ) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF p_site_title IS NULL OR length(trim(p_site_title)) = 0 OR length(p_site_title) > 120
     OR p_heading IS NULL OR length(trim(p_heading)) = 0 OR length(p_heading) > 160
     OR p_description IS NULL OR length(trim(p_description)) = 0 OR length(p_description) > 1500
     OR p_countdown_target IS NULL OR length(trim(p_countdown_target)) = 0 OR length(p_countdown_target) > 40
     OR p_event_date IS NULL OR length(trim(p_event_date)) = 0 OR length(p_event_date) > 100
     OR p_event_time IS NULL OR length(trim(p_event_time)) = 0 OR length(p_event_time) > 100
     OR p_event_venue IS NULL OR length(trim(p_event_venue)) = 0 OR length(p_event_venue) > 200
     OR p_button_text IS NULL OR length(trim(p_button_text)) = 0 OR length(p_button_text) > 80 THEN
    RAISE EXCEPTION 'invalid site settings';
  END IF;

  INSERT INTO public.site_settings (
    id, site_title, heading, description, countdown_target,
    event_date, event_time, event_venue, button_text, updated_at
  )
  VALUES (
    true, trim(p_site_title), trim(p_heading), trim(p_description), trim(p_countdown_target),
    trim(p_event_date), trim(p_event_time), trim(p_event_venue), trim(p_button_text), now()
  )
  ON CONFLICT (id) DO UPDATE SET
    site_title = EXCLUDED.site_title,
    heading = EXCLUDED.heading,
    description = EXCLUDED.description,
    countdown_target = EXCLUDED.countdown_target,
    event_date = EXCLUDED.event_date,
    event_time = EXCLUDED.event_time,
    event_venue = EXCLUDED.event_venue,
    button_text = EXCLUDED.button_text,
    updated_at = now();

  RETURN QUERY SELECT * FROM public.get_site_settings();
END;
$$;

REVOKE ALL ON FUNCTION public.get_site_settings() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_save_site_settings(text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_site_settings() TO anon;
GRANT EXECUTE ON FUNCTION public.admin_save_site_settings(text, text, text, text, text, text, text, text, text) TO anon;
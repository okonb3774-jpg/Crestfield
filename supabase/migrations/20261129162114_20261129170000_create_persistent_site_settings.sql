/*
# Persist site settings in Supabase

1. New Tables
- `public.site_settings`
  - Stores the single shared set of public invitation settings.
  - `id` is a single-tenant boolean key that allows exactly one settings row.
  - `site_title`, `heading`, `description`, `countdown_target`, `event_date`, `event_time`, `event_venue`, and `button_text` store the values shown by the public pages and admin editor.
  - `created_at` and `updated_at` record when the settings row was created and last changed.

2. Security
- Row Level Security is enabled.
- Public and signed-in browser roles receive no direct table privileges because the Express server is the only path that reads or changes settings.
- Only `service_role` receives the CRUD privileges and matching separate CRUD policies.

3. Important Notes
- The application will copy the existing local settings into this table the first time it finds the table empty.
- Future admin edits are stored in Supabase so they survive restarts and redeployments.
*/

CREATE TABLE IF NOT EXISTS public.site_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  site_title text NOT NULL,
  heading text NOT NULL,
  description text NOT NULL,
  countdown_target text NOT NULL,
  event_date text NOT NULL,
  event_time text NOT NULL,
  event_venue text NOT NULL,
  button_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.site_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_settings TO service_role;

DROP POLICY IF EXISTS "Server can read site settings" ON public.site_settings;
CREATE POLICY "Server can read site settings"
ON public.site_settings FOR SELECT
TO service_role
USING (true);

DROP POLICY IF EXISTS "Server can create site settings" ON public.site_settings;
CREATE POLICY "Server can create site settings"
ON public.site_settings FOR INSERT
TO service_role
WITH CHECK (true);

DROP POLICY IF EXISTS "Server can update site settings" ON public.site_settings;
CREATE POLICY "Server can update site settings"
ON public.site_settings FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Server can delete site settings" ON public.site_settings;
CREATE POLICY "Server can delete site settings"
ON public.site_settings FOR DELETE
TO service_role
USING (true);
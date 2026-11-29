/*
# Add admin push notification storage

1. New Tables
- `public.admin_push_config`
  - Stores one server-generated Web Push key pair so installed admin devices can subscribe reliably across restarts.
  - The private key is server-only and is never returned to the browser.
- `public.admin_push_subscriptions`
  - Stores browser push endpoints and their encryption keys for the authenticated admin session.
  - Each endpoint is unique so the same device can safely update its subscription.

2. Security
- Row Level Security is enabled on both tables.
- No `anon` or `authenticated` role receives access because the existing admin password session is enforced by the Express server.
- Only `service_role` can read or write these server-managed records.
- Four separate CRUD policies are defined for each table for the service role.

3. Important Notes
- The server uses these tables through the Supabase service role after checking the existing admin session cookie.
- Applicant emails and passcodes are not copied into the push subscription table.
*/

CREATE TABLE IF NOT EXISTS public.admin_push_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  public_key text NOT NULL,
  private_key text NOT NULL,
  subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_push_subscriptions (
  endpoint text PRIMARY KEY,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_push_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_push_subscriptions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_push_config TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_push_subscriptions TO service_role;

DROP POLICY IF EXISTS "Server can read push config" ON public.admin_push_config;
CREATE POLICY "Server can read push config"
ON public.admin_push_config FOR SELECT
TO service_role
USING (true);

DROP POLICY IF EXISTS "Server can create push config" ON public.admin_push_config;
CREATE POLICY "Server can create push config"
ON public.admin_push_config FOR INSERT
TO service_role
WITH CHECK (true);

DROP POLICY IF EXISTS "Server can update push config" ON public.admin_push_config;
CREATE POLICY "Server can update push config"
ON public.admin_push_config FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Server can delete push config" ON public.admin_push_config;
CREATE POLICY "Server can delete push config"
ON public.admin_push_config FOR DELETE
TO service_role
USING (true);

DROP POLICY IF EXISTS "Server can read push subscriptions" ON public.admin_push_subscriptions;
CREATE POLICY "Server can read push subscriptions"
ON public.admin_push_subscriptions FOR SELECT
TO service_role
USING (true);

DROP POLICY IF EXISTS "Server can create push subscriptions" ON public.admin_push_subscriptions;
CREATE POLICY "Server can create push subscriptions"
ON public.admin_push_subscriptions FOR INSERT
TO service_role
WITH CHECK (true);

DROP POLICY IF EXISTS "Server can update push subscriptions" ON public.admin_push_subscriptions;
CREATE POLICY "Server can update push subscriptions"
ON public.admin_push_subscriptions FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Server can delete push subscriptions" ON public.admin_push_subscriptions;
CREATE POLICY "Server can delete push subscriptions"
ON public.admin_push_subscriptions FOR DELETE
TO service_role
USING (true);
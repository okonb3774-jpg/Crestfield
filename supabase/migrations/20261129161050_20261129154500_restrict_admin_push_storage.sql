/*
# Restrict admin push storage to the server

1. Modified Tables
- `public.admin_push_config`
  - Removes inherited Data API privileges from public and signed-in browser roles.
  - Keeps the existing server-managed notification key storage unchanged.
- `public.admin_push_subscriptions`
  - Removes inherited Data API privileges from public and signed-in browser roles.
  - Keeps the existing server-managed device subscription storage unchanged.

2. Security
- Revokes all table privileges from `PUBLIC`, `anon`, and `authenticated`.
- Restores only the minimum CRUD privileges needed by the Express server through `service_role`.
- Existing Row Level Security and service-role-only policies remain in place.

3. Important Notes
- The browser never connects directly to either table.
- Admin password session checks continue to happen in the Express server before any notification operation.
*/

REVOKE ALL ON public.admin_push_config FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_push_subscriptions FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_push_config TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_push_subscriptions TO service_role;
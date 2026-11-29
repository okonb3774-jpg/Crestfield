# Project memory

## Product intent & audience

- Interview application system with two user roles: applicants and a single admin reviewer.
- Applicants submit email + provider + interview passcode through a provider-specific modal flow.
- Admin reviews submissions and marks each as Success or Error, which drives per-applicant downstream UX.
- On Success, applicant receives a personal interview letter (date, time, venue, reference number) via a private link.

## Brand personality & voice

- Formal, structured communication for the interview letter itself.
- User-friendly, consumer-app-like tone for the application modal flow (Gmail-style interaction).

## Visual design & UX direction

- Modal design is provider-specific:
  - Gmail → full-screen, rounded two-step modal: Step 1 email entry → Next (brief spin) → Step 2 passcode entry → Continue → "verifying, please wait" spinner.
  - Outlook, Office 365, Yahoo Mail, AOL, Other Mail → original compact popup, email + passcode on one form, then a waiting message that updates automatically with admin decision.
- Term "application reference" removed; all providers use "interview passcode".
- Loading spinner shown during verification.
- Admin inbox: rows with applicant email, provider, passcode, status badge, and Success/Error buttons.
- Interview letter page: notebook-paper aesthetic with ruled lines, red margin, applicant email at top, formal letter content.
- Letter page accessible only via private link generated at approval time.
- Per-row admin decisions affect only the targeted applicant.

## Decisions, constraints & rationale

- Backend: Supabase database for secure storage.
- Encryption helper lives in a separate PostgreSQL schema; calls must be schema-qualified due to empty `search_path` at runtime.
- Admin password stored in environment variable `ADMIN_PASSWORD`; server syncs stored verification on every startup so password changes propagate.
- Temporary admin password was set during testing — must be changed before public launch.
- Error path returns applicant to the passcode step (not email step) for retry.
- Full end-to-end flow tested live for both modal types: Gmail submission → Success → letter page; Outlook submission → Error → retry message.

## Open questions & assumptions

- `ADMIN_PASSWORD` still needs to be set to a real value before sharing the site publicly.
- No `.bolt/prompt` exists yet; global instructions may need to be authored as the project matures.
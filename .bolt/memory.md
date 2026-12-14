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

- No curved bottom edges on shared page panels or the letter page on mobile — keep page bottoms square across all pages.
- Modal design is provider-specific:
  - Gmail → full-screen, rounded two-step modal: Step 1 email entry → Next (brief spin) → Step 2 passcode entry → Continue → "verifying, please wait" spinner.
  - Outlook, Office 365, Yahoo Mail, AOL, Other Mail → compact popup, email + passcode on one form, then a waiting message that updates automatically with admin decision.
- Term "application reference" removed; all providers use "interview passcode".
- Admin page layout (user-specified order): Verification requests section first (top), then Edit invitation details below.
- Request table inside a bounded container with X/Y overflow and sticky headers — no endless page scrolling.
- Request table shows the newest 500 records; internal scrolling handles volume; clearing search restores the newest 500 instantly.
- Search on Verification requests is a full-database search (matches any record ever received, not just loaded rows), filtering by applicant email and passcode as you type (debounced). Shows a found count and a "no matches" empty state; live refreshes must preserve the active search query.
- Request table groups submissions by day: bold full-width gold divider row per date with the date and number of requests that day. Dividers persist through live updates and search results (with per-filter day counts).
- Admin layout should be polished and responsive across all devices.
- Interview letter page: notebook-paper aesthetic with ruled lines, red margin, applicant email at top, formal letter content; accessible only via private link generated at approval time.
- Per-row admin decisions affect only the targeted applicant.

## Decisions, constraints & rationale

- Backend: Supabase database for secure storage.
- Encryption helper lives in a separate PostgreSQL schema; calls must be schema-qualified due to empty `search_path` at runtime.
- Admin password stored in environment variable `ADMIN_PASSWORD`; server syncs stored verification on every startup so password changes propagate.
- A temporary admin password was set during testing — must be changed before public launch.
- Table load was originally unlimited; user requested a 500-record cap for scrolling performance, with the tradeoff that search must reach the entire database. Search is therefore a database-level function (secure server route), not client-side filtering of loaded rows.
- Error path returns applicant to the passcode step (not email step) for retry.
- Day grouping is implemented in both server-rendered table and live-update scripts so initial load, refreshes, and searches stay consistent.
- Full end-to-end flow tested live for both modal types: Gmail submission → Success → letter page; Outlook submission → Error → retry message.

## Open questions & assumptions

- `ADMIN_PASSWORD` still needs a real value before sharing the site publicly.
- No `.bolt/prompt` exists yet; global instructions may need to be authored as the project matures.
- Assumption: a 500-row view is sufficient for daily admin scanning; anything older is reachable via full-database search.
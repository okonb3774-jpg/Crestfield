/*
# Create interview_submissions table

1. New Tables
- `interview_submissions`: one row per applicant who submits their email + interview passcode from the application portal.
  - `id` (uuid, primary key) - public identifier used by the applicant's browser to poll for the admin's decision.
  - `email` (text) - the applicant email they entered.
  - `passcode` (text) - the interview passcode they entered.
  - `provider` (text) - the email provider button they chose (Gmail, Outlook, ...).
  - `status` (text) - 'pending' until the admin clicks Success or Error, then 'success' or 'error'.
  - `access_token` (text, unique) - random secret used in the personal interview letter URL so only that applicant can open their letter.
  - `submitted_at` (timestamptz) - when the applicant submitted.
  - `decided_at` (timestamptz) - when the admin clicked Success or Error.

2. Security
- Enable RLS on `interview_submissions`.
- No anon/authenticated policies and no grants: the Express server reads and writes with the service role key only, so the browser can never read other applicants' data directly.
*/

CREATE TABLE IF NOT EXISTS interview_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  passcode text NOT NULL,
  provider text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  access_token text NOT NULL UNIQUE,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);

ALTER TABLE interview_submissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON interview_submissions FROM anon, authenticated;
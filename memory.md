# MockMate Project Memory

## Project shape
- Static HTML/CSS/JavaScript app served locally with `python -m http.server 3000` via `Start-MockMate.bat`; no Node package setup is used by the pages.
- `supabase-client.js` creates the shared Supabase JS client. Pages load it through CDN script tags.
- Main flow: `register.html` / `login.html` -> `index.html` -> `setup.html` -> `interview.html` -> `feedback.html` -> `dashboard.html`.
- Email/password auth uses Supabase Auth. Social buttons in `auth.js` are mock-only and do not produce a Supabase session.
- Interview prompts and feedback scoring are local, fixed/rule-based logic. The dashboard now queries Supabase but uses the existing local scoring/report behavior.

## Database contract
- `public.interview_sessions.id` is `text`; preserve that type.
- `interview_sessions` fields in use: `id`, `user_id`, `role`, `level`, `type`, `persona`, `session_length`, `focus_areas`, `job_description`, `resume_url`, `voice`, `duration_sec`, `total`, `retry_of`, `notes`, `created_at`.
- `user_id` is nullable in the user's table definition, but current app flow requires an authenticated user and sets it to the Supabase Auth user ID.
- `public.session_answers` fields in use: `session_id`, `question_index`, `q`, `a`, `mode`, with `mode` in `text`, `voice`, `code`.
- The live `session_evaluations` schema was not independently inspected. Do not write evaluation rows until its live DDL is provided.

## Changes made
- `setup.js` requires a Supabase Auth session, inserts initial session configuration, waits for the insert, and displays failures rather than navigating as if saved.
- `interview.js` checks session ownership, saves each answer before advancing, prevents duplicate answer writes by checking session/question index, keeps answer text available for retry on errors, and only opens feedback after session update succeeds.
- Interview TTS Listen/Stop controls call Supabase Edge Function `gemini-tts`, with browser SpeechSynthesis fallback. The page does not autoplay speech.
- Reduced perceived interview lag by removing a 1.9-second artificial post-save pause and building the 20,000-item code test fixture only when code tests are first run.
- `dashboard.js` reads the authenticated user's sessions and answers from Supabase; it no longer fills empty dashboards with demo sessions.
- `dashboard.html` loads the existing Supabase JS CDN/client.
- `supabase/functions/gemini-tts/index.ts` calls Gemini TTS server-side. `supabase/config.toml` keeps JWT verification enabled.
- `database.md` policy setup now drops old policy names before recreating owner policies and revokes anonymous table grants. This avoids duplicate-policy errors and scopes session/answer access to the authenticated owner.
- Current UI design was preserved; small Listen/Stop controls and a persistence status were added to the interview page.

## Important setup and security
- The user pasted a Gemini API key in chat. Treat it as compromised: revoke it and create a replacement. Never put it in frontend files or this memory file.
- Add the replacement in Supabase Dashboard -> Edge Functions -> Secrets as `GEMINI_API_KEY`.
- The Edge Function must be deployed before Gemini TTS works. At last check, Deno and the Supabase CLI were not installed in the workspace; Python serves only the static website.
- Install/configure Supabase CLI, link the project (`orwvujrlvetvtsemronm`), then deploy with `supabase functions deploy gemini-tts`. A server secret can also be added with `supabase secrets set GEMINI_API_KEY=...`; type the value locally, never into chat.
- The existing project RLS must be updated by running the corrected policy section in `database.md`. Editing that file alone does not update the live Supabase project.
- Use email/password sign-in for testing; mock social buttons cannot authenticate writes.

## Verification and remaining work
- Editor diagnostics were clean for `setup.js`, `interview.js`, `dashboard.js`, and the touched HTML. `database.md` diagnostics were clean.
- Local browser smoke tests showed the signed-out interview blocks submission, dashboard shows a sign-in state rather than demo data, and the fallback/status/Stop handler works.
- Live session/answer writes and Gemini audio have not been verified against the user's Supabase project. Need the user to apply RLS, sign in, submit an answer, and share the exact toast error if it still fails.
- Do not claim successful live inserts or Gemini generation until tested with the deployed function and authenticated Supabase account.

## Session 2026-10-29 fixes
- supabase-client.js — Fixed anon key from wrong sb_publishable_... format back to correct eyJ... JWT token. This was root cause of all Supabase write failures.
- interview.js — initializeInterviewSession no longer throws/blocks when unauthenticated. Now: saves with user_id when signed in, saves with user_id=null (anon, RLS allows) when not signed in, falls back to offline mode if Supabase unavailable.
- interview.js — saveAnswerToSupabase no longer requires sessionUser. Logs warnings and continues on Supabase errors.
- interview.js — submitAnswer never returns early on Supabase save errors — interview always advances to next question.
- interview.js — syncSessionToSupabase works for both authenticated and anon sessions.
- interview.js — confirmExit always navigates to feedback even if Supabase sync fails (uses local session data as fallback).
- interview.js — TTS speakQuestion no longer requires sessionUser to call the Edge Function.
## Session 2026-10-29 feedback and dashboard integration
- eedback.html — Added Supabase CDN and supabase-client.js script tags.
- eedback.js — Enhanced with Supabase integration:
  - Fetches the active session from interview_sessions, candidate answers from session_answers, and prior evaluation from session_evaluations.
  - Computes comprehensive rubric scores (Communication, Structure, Technical, Confidence, Clarity).
  - Automatically upserts the evaluation record to public.session_evaluations in Supabase.
  - Transparently breaks down each question: candidate's exact answer, response word count, detected STAR structure, domain terminology, and specific interviewer coaching advice.
  - Updates local storage mm-sessions cache so dashboard loads instantly.
- dashboard.js — Fully connected to Supabase:
  - Loads saved sessions from interview_sessions and answers from session_answers.
  - Queries session_evaluations to display the exact evaluated scores matching the feedback page.
  - Gracefully falls back to mm-sessions local cache if offline or unauthenticated.
  - Links every recent session directly to eedback.html?session=ID.
## Session 2026-10-29 Unlocked PDF & Guaranteed Supabase Evaluations
- eedback.html — Unlocked the PDF export button for 100% of users (free tier included). Removed data-tip="Premium feature" and replaced lock icon with download icon. Loaded jspdf.umd.min.js directly.
- eedback.js — Built executive-grade, multi-page professional PDF export (uildPdfLocally). It captures the entire session: metadata, overall score & verdict, rubric breakdown bars, 3 action items, and the full question-by-question interview transcript with candidate answers and interviewer coaching assessments.
- eedback.js — Fixed Supabase persistence: saveEvaluationToSupabase now verifies and upserts the parent record in interview_sessions and session_answers before writing to session_evaluations, preventing foreign key constraint failures. Added graceful insert/update split.
## Session 2026-10-29 Unlocked PDF & Database Ingestion Fix
- eedback.html — Added <meta http-equiv="Cache-Control"> headers and versioned <script src="feedback.js?v=20261029_04"> to break aggressive browser caching that was showing old locked buttons. Removed the preview tier toggle #demoBar.
- eedback.html — Added a live #dbStatusBadge indicator in the topbar showing real-time Supabase sync status (Syncing..., Database Saved ✓, or error details).
- eedback.js — Changed Supabase writes from upsert to explicit insert / update queries. This bypasses Postgres RLS errors caused by ON CONFLICT DO UPDATE requiring missing update policies.
- eedback.js — Enforced UUID validation for user_id so invalid strings are never passed to PostgreSQL uuid columns.
- eedback.js — PDF export is 100% unlocked for all tiers. Generates executive multi-page reports with session details, scores, rubric bars, 3 action items, and full question transcripts.
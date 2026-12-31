# LOOP — Global social platform reconstruction

This branch preserves the existing authentication work and removes institution-specific product assumptions. LOOP is being built as a global social platform open to everyone who meets the minimum-age requirements.

## Applied in this branch
- Global product identity and registration copy; no school, university or student-status gate.
- Generic interest-based community examples and removal of institution verification prompts.
- App display name changed to LOOP.
- Profile/social data model no longer requests or displays the legacy department field.
- Signup requires a minimum-age declaration, versioned Terms acceptance and Privacy Policy acknowledgement.
- Optional analytics, personalisation and marketing choices are separate and default to off.
- Supabase stores versioned consent events, minimum-age declarations and per-user privacy preferences with row-level security.
- Settings includes privacy-preference controls, native in-app Privacy Policy and Terms pages, and a confirmed account-deletion flow.
- Authenticated account deletion runs through a server-side Edge Function, requires current-password reauthentication within 10 minutes and a typed DELETE confirmation.
- Privacy Policy and Terms of Service drafts are included in the repository and clearly marked as drafts.
- Replaced the legacy orange palette with a semantic deep-navy, primary-blue, sky-accent and soft-ice palette for light and dark modes.
- Added a shared appearance context supporting light, dark and system modes; authenticated user preferences are saved in Supabase and reused across app, auth and legal routes.
- Added a documented visual design system with representative WCAG contrast calculations and non-generic component direction.

## Still prototype or not ready for public release
- Analytics, personalised recommendation processing and marketing delivery are not active; the current settings only store the user's choices.
- Communities and group creation are still preview states and are not yet backed by the database.
- Messaging and notifications are not yet connected end to end.
- Data export is not implemented.
- Independent age assurance and any required parent/guardian consent for 16–17-year-olds remain legal and implementation blockers.
- The legal drafts need qualified review, completion of outstanding placeholders, and final approval before the in-app documents can be treated as production policies.
- Account deletion and signup consent have not yet been end-to-end tested with a disposable test account. If media storage or additional processors are added, deletion must be extended to cover them.

## Backend changes applied to the connected LOOP Supabase project
- Added `user_privacy_preferences`, `user_consent_events` and `user_age_attestations` with row-level security.
- Added a signup trigger that records the required acknowledgements and age declaration and defaults optional choices to off.
- Added the transactional `save_my_privacy_preferences` RPC, restricted to authenticated users.
- Added `user_appearance_preferences` with row-level security and per-user light/dark/system preference storage.
- Deployed the authenticated `delete-account` Edge Function (version 3). It verifies the caller, requires recent sign-in and deletes only the caller's account. Current user-owned records cascade from the Auth user; the project currently has no Storage buckets.

## Validation
- Supabase tables, RLS policies, signup trigger, preference RPC and active Edge Function were verified through read-only inspection.
- A GitHub Actions workflow runs TypeScript and lint checks. Its first run exposed a TypeScript configuration issue because Deno Edge Functions were included in the Expo app check; the TypeScript configuration now excludes the Deno function directory. The rerun is pending.
- No production release or merge to `main` has been performed.

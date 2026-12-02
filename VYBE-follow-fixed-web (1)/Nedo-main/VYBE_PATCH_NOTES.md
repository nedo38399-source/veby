# VYBE patch notes — 2026-11-30

## Changes made
- `src/components/PostCard.tsx`: comment deletion controls now use the same granular permissions as Firestore Rules (`manage_content` or `moderate_reports`) instead of showing the control to every staff role. A comment's author can still delete their own comment.
- `src/components/FeedAndExplore.tsx` and `src/App.tsx`: removed the obsolete broad `isAdmin` prop from feed/community post cards so the UI cannot accidentally grant a moderation control based only on a staff role.
- `tests/firestore.emulator.test.ts`: corrected the comment-deletion transaction test to include `lastCommentId`, matching the production transaction and the local Firestore Rules condition that validates which comment is being removed.

## Verification status
- Source-level checks for the intended changes passed.
- `tsc --noEmit` could not complete because project dependencies are not installed (`vite/client` and `vite-plugin-pwa/client` type definitions are missing).
- `npm install --no-audit --no-fund` timed out in this environment. Therefore a production build and Firestore Emulator test have **not** been claimed as passing.
- No Firebase rules were deployed and no production Firebase data was changed.

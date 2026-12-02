# VYBE Follow Fix

## Root cause
The follow transaction updated the signed-in user's public profile with an extra `lastFollowTargetId` field. The Firestore rules currently used in the Firebase Console (the rules shared during troubleshooting) do not allow that field in the public user document schema or in the allowed field list for the counter update. Firestore therefore rejects the entire transaction, including creation of the follow document. The UI briefly showed the optimistic follow state and then reverted it after the failed transaction.

## Changes
- Removed `lastFollowTargetId` from follow and unfollow user-document writes.
- Kept the transaction atomic: follow document and both user counters still update together.
- Updated the bundled `firestore.rules` counter validation to permit a signed-in owner to change `followingCount` by exactly one (and preserve the existing bounded post-count increment behavior), without requiring the unsupported field.

## Deployment note
The client code change requires a new Vercel deployment. The bundled Firestore rules are included for consistency; compare them with the currently published rules before deploying. Do not replace production rules blindly if other recent changes have been made in Firebase Console.

## Verification status
Source-level checks only. A full TypeScript/Vite build and live Firestore rules test were not run because dependencies are not installed in this working copy. No Firebase or Vercel deployment was performed.

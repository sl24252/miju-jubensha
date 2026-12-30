# Firestore Security Specification

## 1. Data Invariants
1. Default-deny catch-all closes all unlisted paths.
2. All writes require verified Google authentication (`request.auth != null && request.auth.token.email_verified == true`).
3. Admin status is only derived from the bootstrapped verified email (`janetkang1227@gmail.com`) or existence of `/admins/{uid}` (never client-writable).
4. PII (`users/{userId}/private/{profileId}`) is strictly isolated to owner (`userId == request.auth.uid`) or verified admin.
5. `notes`, `history`, and `driveExports` enforce owner equality on `ownerId`, immutability of `ownerId` and `createdAt`, and server timestamp checks (`request.time`).
6. Every single-document ID path parameter validates via `isValidId(id)`.
7. Every string enforces explicit `.size()` caps synced with `firebase-blueprint.json`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read/write** to `/users/u1/notes/n1` → `PERMISSION_DENIED`.
2. **Unverified email spoof** matching admin email (`email_verified: false`) → `PERMISSION_DENIED`.
3. **Self-assign admin** creating `/admins/{uid}` → `PERMISSION_DENIED`.
4. **Cross-user profile read** reading `/users/other/private/profile` → `PERMISSION_DENIED`.
5. **Cross-user note spoof** writing `ownerId: "victim"` under `/users/attacker/notes/n1` → `PERMISSION_DENIED`.
6. **Shadow field injection** adding `isAdmin: true` to `/users/u1/notes/n1` → `PERMISSION_DENIED` (`hasOnly`).
7. **ID poisoning** with 500-char or slash/symbol document ID → `PERMISSION_DENIED` (`isValidId`).
8. **Oversized note payload** (`content.size() > 8000`) → `PERMISSION_DENIED`.
9. **Client-forged timestamp** (`createdAt` != `request.time`) → `PERMISSION_DENIED`.
10. **Immutable field tampering** changing `ownerId` or `createdAt` on note update → `PERMISSION_DENIED`.
11. **Invalid enum value** in `/driveExports/{id}` (`kind: "executable"`) → `PERMISSION_DENIED`.
12. **Unscoped list scraping** listing `/driveExports` belonging to another user → `PERMISSION_DENIED` (`resource.data.ownerId == request.auth.uid`).

# Security Specification & Red Team Audit (Firestore Rules — Spark Frontend-Only)

## 1. Data Invariants
1. **User Isolation (`users/{uid}`)**: Only the authenticated owner (`request.auth.uid == uid`) or verified supervisor admin (`email_verified == true && email == 'mawya1214@gmail.com'`) may read a user profile. On `create`, `certificateId` must be `''` and `passedCertificate` must be `false`. Once `certificateId` is linked atomically to a certificate document (`scorePct >= 80`), it is permanently locked and cannot be changed again.
2. **Progress Isolation (`progress/{uid}`)**: Only the owner or verified admin may read progress, and only the owner may create/update their own `progress/{uid}` document with bounded types (`passedScenariosCount` `0..5`, `lastVisitedLessonId` `1..10`, `updatedAt == request.time`).
3. **Public Certificate Verification & One-Time Creation (`certificates/{certId}`)**:
   - `certId` must match `^SYEA-2026-[A-Z0-9]{6}$`.
   - Public `get` by exact `certId` is permitted without authentication for QR/code verification, returning only `{ certId, studentName, scorePct, issuedDateLabel, status, issuedAt }` (zero PII and zero `ownerUid`).
   - `list` is restricted strictly to verified admin.
   - `create` is allowed once per user via atomic batch (`users/{uid}.certificateId == ''` before, `getAfter(users/{uid}).certificateId == certId` after) and requires `scorePct >= 80`, `progress/{uid}.passedScenariosCount == 5`, and `progress/{uid}.simulatorAvgScore >= 80`.
   - `update` and `delete` are permanently forbidden (`false`).
4. **Admin Read-Only Access**: The supervisor admin account has read-only (`get`, `list`) access across `users`, `progress`, and `certificates`.

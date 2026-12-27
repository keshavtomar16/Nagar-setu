# NagarSetu Firestore Security Specification

## 1. Data Invariants
- Users cannot self-assign `admin`, `developer`, `city_commissioner`, `department_head`, `department_officer`, or `field_crew` roles during profile creation; self-registration creates `role: "citizen"` and `departmentId: "none"`.
- A user's PII (`email`, `fullName`) in `/users/{userId}` is readable only by that exact owner or an Admin.
- Every `/incidents/{incidentId}` document belongs to one `departmentId` and one `reporterId`.
  - Citizens can read and confirm/reopen only incidents where `reporterId == request.auth.uid`.
  - Department staff can read and update only incidents where `departmentId == userProfile.departmentId`. Cross-department access is strictly denied.
  - Once `status == "closed"`, only an Admin can reopen/modify the incident.
  - Closing an incident requires `hasPhotoProof == true` and (`citizenConfirmed == true` or `sensorConfirmed == true`).
- `/policeWatchlist/{recordId}` is readable only by Admins or verified Police department staff (`departmentId == "police"`).
- `/aiConversations/{conversationId}` is private to `ownerId == request.auth.uid` (or Admin).
- `/auditLogs/{logId}` is append-only (`update` and `delete` always denied for clients).
- All writes mandate `request.auth.token.email_verified == true`, exact server timestamps (`request.time`), `isValidId()`, strict `hasAll` / `hasOnly` keys, and bounded string lengths.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Self-escalate role on `/users/{uid}` create (`role: "developer"`). → DENIED
2. Self-escalate `departmentId` to `"police"` on `/users/{uid}` update. → DENIED
3. Cross-user PII read on `/users/{otherUid}`. → DENIED
4. Spoofed `reporterId` on `/incidents/{id}` create (`reporterId != auth.uid`). → DENIED
5. Cross-department incident read (`water` dept querying `fire` incident). → DENIED
6. Cross-department incident update (`water` dept updating `police` status). → DENIED
7. Premature close without `hasPhotoProof == true`. → DENIED
8. Shadow field injection (`isAdmin: true`) on `/incidents/{id}` create/update. → DENIED
9. Poisoned 2KB document ID on `/incidents/{junkId}`. → DENIED
10. Modify closed terminal incident as non-admin. → DENIED
11. Unverified email account (`email_verified: false`) attempting write. → DENIED
12. Water department reading `/policeWatchlist/pw_01`. → DENIED

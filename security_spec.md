# Security Specification: NIGHTMARE: THE ABANDONED

## 1. Data Invariants
- Every document in `/users/{userId}` belongs strictly to the authenticated user whose `request.auth.uid == userId` and `incoming().uid == request.auth.uid`.
- No PII (`email`, `phone`, `address`) is stored inside `/users/{userId}`; only survivor display callsign, avatar/skin IDs, progression counters, and bounded unlocked item IDs (`<= 30`) are persisted.
- `uid` and `createdAt` are immutable once created (`incoming().uid == existing().uid` and `incoming().createdAt == existing().createdAt`).
- Timestamps (`createdAt` on create, `updatedAt` on create and update) must equal `request.time`.
- List queries on `/users` are completely forbidden (`allow list: if false`) so users cannot enumerate or scrape other players' profiles.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Unauthenticated write to `/users/userA`.
3. Cross-user read: `userB` reads `/users/userA`.
4. Cross-user create: `userB` creates `/users/userA` with `uid: "userA"`.
5. Identity spoofing: `userA` creates `/users/userA` with `uid: "userB"`.
6. Shadow field injection: `userA` creates `/users/userA` with an extra `"isAdmin": true` field.
7. ID poisoning: `userA` targets `/users/invalid$id!with*badchars`.
8. Oversized username (`> 24` chars) or blank username (`< 2` chars).
9. Oversized `unlockedItems` array (`> 30` elements) or non-string element `[123]`.
10. Client-forged timestamp (`createdAt` or `updatedAt` != `request.time`).
11. Immutable field mutation: `userA` updates `createdAt` or `uid`.
12. Collection list scraping: `userA` performs `list` on `/users`.

## 3. Rules Verification
See `firestore.rules.test.ts` and ESLint `@firebase/eslint-plugin-security-rules` checks.

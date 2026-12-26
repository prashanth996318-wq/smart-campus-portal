# SMART CAMPUS — FINAL EXACT-ID DATABASE CLEANUP PLAN (PHASE 21B)

> **Status:** DRY-RUN VERIFIED. **No production records have been deleted.**

## 1. Exact-ID Allowlist (`server/scripts/cleanupTestArtifacts.js`)
- **Departments (4):**
  - `6b2cf3cd042bb90647a0b701` (`Dept One p2tMY1F53LQ` / `D153LQ`)
  - `6b2cf3cd042bb90647a0b707` (`Dept Two p2tMY1F53LQ` / `D253LQ`)
  - `6b2cf5b6c4856d7fa66bdbfd` (`P15B Dept 1798108597179` / `QB7179`)
  - `6b2cf5d296554b073ef38983` (`P15B Dept 1798108626020` / `QB6020`)
- **Users (4):**
  - `6b2cf5b6c4856d7fa66bdbea` (`qa.15b.stub.1798108597179@smartcampus.edu`)
  - `6b2cf5d296554b073ef38979` (`qa.15b.stub.1798108626020@smartcampus.edu`)
  - `6b2cf5b6c4856d7fa66bdbeb` (`qa.15b.stuc.1798108597179@smartcampus.edu`)
  - `6b2cf5d296554b073ef3897a` (`qa.15b.stuc.1798108626020@smartcampus.edu`)
- **Dependent Courses (2):**
  - `6b2cf5b6c4856d7fa66bdc00` (`QC7179` — Real-Time Distributed Systems)
  - `6b2cf5d396554b073ef38989` (`QC6020` — Real-Time Distributed Systems)
- **Cross-Collection Reference Check:**
  - `studentProfiles: 0`, `attendances: 0`, `fees: 0`, `exams: 0`, `examResults: 0`, `issuedCerts: 0`, `certRequests: 0`, `digitalIds: 0`, `notifications: 0`, `complaints: 0`, `timetableSlots: 0`.
  - **`facultyProfiles: 2`** — Two `FacultyProfile` documents reference the `P15B Dept` IDs. The cleanup script safely sets `department: null` on those 2 profiles before deleting the departments so zero orphan references remain.

## 2. Execution Command (Only After Your Explicit Approval)
```powershell
cd server
node scripts/cleanupTestArtifacts.js --execute --confirm=YES_CLEAN_TEST_ARTIFACTS
```

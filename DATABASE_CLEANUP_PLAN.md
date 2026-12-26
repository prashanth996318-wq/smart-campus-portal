# SMART CAMPUS — DATABASE CLEANUP PLAN (PHASE 21)

> **Status:** DRY-RUN VERIFIED ONLY. **No production data has been modified or deleted.**

## 1. Proposed Cleanup Candidates (Confirmed by Dry-Run)
1. **Departments (4):**
   - `6b2cf3cd042bb90647a0b701` — `Dept One p2tMY1F53LQ` (`D153LQ`)
   - `6b2cf3cd042bb90647a0b707` — `Dept Two p2tMY1F53LQ` (`D253LQ`)
   - `6b2cf5b6c4856d7fa66bdbfd` — `P15B Dept 1798108597179` (`QB7179`)
   - `6b2cf5d296554b073ef38983` — `P15B Dept 1798108626020` (`QB6020`)
2. **Users (4):**
   - `6b2cf5b6c4856d7fa66bdbea` — `qa.15b.stub.1798108597179@smartcampus.edu`
   - `6b2cf5d296554b073ef38979` — `qa.15b.stub.1798108626020@smartcampus.edu`
   - `6b2cf5b6c4856d7fa66bdbeb` — `qa.15b.stuc.1798108597179@smartcampus.edu`
   - `6b2cf5d296554b073ef3897a` — `qa.15b.stuc.1798108626020@smartcampus.edu`
3. **Dependent Records:** `2` courses linked to the suspect departments; `0` studentprofiles, `0` attendances, `0` notifications.

## 2. Preserved Production Data
All legitimate departments, seeded Admin/Faculty/Student accounts, `issuedcertificates` (`SC-CERT-2026-8A1F12`), `feerecords`, `attendances`, `exams`, `notices`, `events`, and `complaints` are completely untouched.

## 3. Execution Procedure (Only After Explicit Approval)
1. Take a MongoDB Atlas snapshot / `mongodump` backup first (see [BACKUP_AND_RECOVERY_GUIDE.md](BACKUP_AND_RECOVERY_GUIDE.md)).
2. Verify dry-run output: `cd server && node scripts/cleanupTestArtifacts.js`
3. Execute only when approved:
   ```powershell
   cd server
   node scripts/cleanupTestArtifacts.js --execute --confirm=YES_CLEAN_TEST_ARTIFACTS
   ```
4. Re-run `phase21_db_audit` to verify zero orphan references remain.

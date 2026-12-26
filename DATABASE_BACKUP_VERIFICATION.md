# SMART CAMPUS — DATABASE BACKUP & RESTORATION VERIFICATION (PHASE 21B)

## 1. Local Candidate Backup Verification
- **Backup File (gitignored):** `server/backups/phase21b-cleanup-candidates-backup.json`
- **Verified Contents:**
  - `departments`: `4` documents
  - `users`: `4` documents (stored without password hashes)
  - `courses`: `2` documents (`QC7179`, `QC6020`)
- **Verification Result:** JSON parsed and re-read cleanly (`backupVerified: true`).

## 2. Full Cluster Backup & Restoration Commands (Before Cleanup)
Run locally before executing any cleanup:
```powershell
mongodump --uri="<YOUR_MONGODB_URI>" --out="./server/backups/full-$(Get-Date -Format yyyyMMdd)"
```
To restore if needed:
```powershell
mongorestore --uri="<YOUR_MONGODB_URI>" --drop "./server/backups/full-YYYYMMDD"
```
> **Note:** `backups/` and `server/backups/` are excluded in `.gitignore` and never committed.

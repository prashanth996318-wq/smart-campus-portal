# SMART CAMPUS — BACKUP & RECOVERY GUIDE (PHASE 21)

## 1. MongoDB Atlas Backup (Before Any Cleanup or Migration)
- **Atlas Snapshots:** Use MongoDB Atlas Backup / Snapshot (or `mongodump` on M0 free tier) before running any cleanup script:
  ```powershell
  mongodump --uri="<YOUR_MONGODB_URI>" --out="./backups/smart-campus-$(Get-Date -Format yyyyMMdd)"
  ```
- Never store backup archives inside the Git repository.

## 2. Restoration Procedure
```powershell
mongorestore --uri="<YOUR_MONGODB_URI>" --drop "./backups/smart-campus-YYYYMMDD"
```

## 3. Deployment Rollback (Render & Vercel)
- **Git Rollback:** `git revert <commit-hash>` and push to `main` (preferred over force-push).
- **Render:** Use **Manual Deploy → Rollback to previous deploy** in the Render Dashboard.
- **Vercel:** Use **Deployments → Instant Rollback** on the previous stable production deployment.
- **Service Worker Recovery:** Increment `CACHE_VERSION` in `client/public/sw.js` if a cached static asset needs immediate invalidation.

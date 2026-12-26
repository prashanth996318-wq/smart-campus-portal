# SMART CAMPUS — DATABASE AUDIT REPORT (PHASE 21)

## 1. Read-Only Collection Inventory (MongoDB Atlas `smart-campus`)
| Collection | Document Count | Notes |
| :--- | :---: | :--- |
| `users` | 19 | Includes 4 synthetic QA users (`qa.15b.*@smartcampus.edu`) |
| `departments` | 7 | Includes 4 synthetic test departments |
| `courses` | 8 | Includes 2 courses linked to synthetic test departments |
| `studentprofiles` | 6 | 0 orphan profiles |
| `facultyprofiles` | 5 | Healthy |
| `attendances` | 38 | Indexed on `{course, student, date}` (unique) |
| `attendancesessions` | 4 | 0 expired-yet-active QR sessions |
| `qrcheckins` | 2 | Unique on `{session, student}` and `{course, student, date}` |
| `timetableslots` | 7 | Healthy |
| `exams` | 3 | Healthy |
| `examresults` | 2 | Unique on `{exam, student}` |
| `feerecords` | 4 | Indexed on `{transactions.paidAt: -1}`, `{student, status, dueDate}` |
| `notices` | 3 | Healthy |
| `events` | 3 | Healthy |
| `complaints` | 3 | Healthy |
| `notifications` | 101 | Indexed on `{recipient, eventKey}` (unique) |
| `notificationoutboxes` | 0 | 0 stuck pending outbox records |
| `pushsubscriptions` | 4 | 1 active, 3 inactive (revoked/logged out) |
| `pushdeliveries` | 6 | 0 failed/permanent_failure pending |
| `digitalidentities` | 0 | Ready for issuance |
| `issuedcertificates` | 1 | Valid certificate preserved |
| `certificaterequests` | 1 | Healthy |
| `credentialauditlogs` | 3 | Healthy |
| `academicconfigs` | 1 | Default policy config |
| `chatconversations` | 4 | Healthy |

## 2. Integrity & Performance Findings
- **Orphan Records:** `0` orphan courses, `0` orphan student profiles.
- **Expired QR Sessions:** `0` stale `isActive: true` expired sessions.
- **Baseline Aggregation Latency:** Attendance aggregation `23.97 ms`; Fee aggregation `23.81 ms`.
- **Synthetic Test Artifacts Found:** 4 departments (`Dept One p2tMY1F53LQ`, `Dept Two p2tMY1F53LQ`, `P15B Dept 1798108597179`, `P15B Dept 1798108626020`), 4 QA users (`qa.15b.*@smartcampus.edu`), and 2 dependent courses. **No records were deleted during the audit.**

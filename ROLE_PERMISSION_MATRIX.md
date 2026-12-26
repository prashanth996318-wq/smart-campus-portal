# SMART CAMPUS — ROLE & PERMISSION MATRIX (PHASE 21)

| Module / Capability | Public (Unauth) | Student | Faculty | Admin |
| :--- | :---: | :---: | :---: | :---: |
| 3D Landing, Login, Student Register | Yes | Redirects | Redirects | Redirects |
| Public Credential QR Verification (`/verify/*`) | Minimal Status Only | Minimal Status Only | Minimal Status Only | Minimal Status Only |
| Dashboards (`/portal`) | 401 | Own Summary | Assigned Courses | Campus-Wide |
| Departments & Courses | 401 | Read | Read | Full CRUD |
| Student Management | 401 | Own Profile Only | Assigned Courses Only | Full CRUD |
| Faculty Management | 401 | Directory Read | Own/Directory | Full CRUD |
| Attendance (Manual / Bulk / QR) | 401 | View Own / QR Check-In | Assigned Courses Only | Full Access |
| Timetable | 401 | Own Schedule | Assigned Slots | Full CRUD + Conflict Check |
| Exams & Results | 401 | Published Own Only | Assigned Courses | Full CRUD + Publish |
| Academic Intelligence | 401 | Own + Calculator | Assigned Students + Notes | Campus-Wide + Policy Config |
| Fees & Payments | 401 | Own Fees Only | **403 Forbidden** | Full CRUD + Record Payment |
| Notices & Events | 401 | Published Only + RSVP | Published Only + RSVP | Full CRUD + Publish |
| Complaints | 401 | Submit + View Own | Submit + View Own | Full Triage + Status Update |
| Digital IDs & Certificates | 401 | Own ID + Request Cert | Recommend Eligible | Issue / Reissue / Revoke |
| Reports & PDF/CSV Exports | 401 | `my-progress` Only | Assigned Courses (`attendance`, `academics`, `faculty`) | All 7 Report Types |
| Users & Roles | 401 | **403 Forbidden** | **403 Forbidden** | Full CRUD (Last-Admin Guard) |
| Web Push & Devices | 401 | Own Devices Only | Own Devices Only | Own Devices Only |

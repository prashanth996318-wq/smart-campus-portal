# SMART CAMPUS — REPORTS & ANALYTICS VIVA GUIDE

## 1. Why MongoDB Aggregation Is Used
Instead of loading thousands of raw documents into Node.js memory and looping in JavaScript, MongoDB's aggregation pipeline (`$match`, `$group`, `$lookup`, `$facet`, `$dateTrunc`, `$sum`, `$avg`, `$min`, `$max`) executes filtering, grouping, and numerical summarization directly inside the database engine. This reduces network payload, prevents N+1 queries, and leverages database indexes.

## 2. How Filtering Works
1. **Frontend:** The filter panel collects `startDate`, `endDate`, `department`, `semester`, `course`, `exam`, `paymentStatus`, `search`, `page`, `limit`, `sortBy`, and `sortOrder`. It validates `startDate <= endDate` before dispatching.
2. **Backend Validation:** `reportValidators.js` uses Zod to validate all query parameters, rejecting malformed ObjectIds or inverted date ranges with HTTP `400`.
3. **Date Boundaries:** Timestamp fields use `Asia/Kolkata` (`+05:30`) day boundaries (`00:00:00.000+05:30` to `23:59:59.999+05:30`), while normalized calendar-date attendance records (`Attendance.date`) use UTC midnight boundaries.
4. **Consistency:** The exact same `reportService` query and filter pipeline powers on-screen JSON, PDF generation, and CSV export.

## 3. How Report Calculations Work
- **Attendance Percentage:** Uses `AcademicConfig` rules (`countLateAsAttended`, `countExcusedAsAttended`). Credited classes = `present + (late if credited) + (excused if credited)`. Percentage = `(sum(credited) / sum(total)) * 100`. Percentages are never averaged across groups; numerators and denominators are summed first.
- **QR vs Manual Non-Double-Counting:** `Attendance` has a unique index on `{ course, student, date }`. `QrCheckIn` is left-joined (`$lookup`) by `attendanceRecord` only to tag the source as `qr` or `manual`.
- **Normalized Exam Marks:** Each result is normalized per exam (`(marksObtained / exam.maxMarks) * 100`) before averaging across exams with different maximum marks.
- **Financial Totals:** `FeeRecord` sums (`totalAmount`, `paidAmount`, `remainingBalance`) are aggregated in a dedicated `$facet` branch without `$unwind`ing `transactions`, preventing duplicate billing totals when a fee has multiple partial payments.
- **Hypothetical Attendance Planner:** Uses `ceil((target * total - attended) / (1 - target))` and is explicitly labeled hypothetical.

## 4. How PDF Generation Works
`reportExportService.js` uses `PDFDocument` (`pdfkit`) with `bufferPages: true` to build A4 multi-page reports. It renders the SMART CAMPUS header, `Asia/Kolkata` generation timestamp, applied filters, summary statistics grid, and paginated data tables that automatically redraw table headers on page breaks and stamp `Page X of Y` footers across all buffered pages. Monetary values render as `INR X,XXX.XX` so standard PDF fonts never produce broken currency glyphs.

## 5. How CSV Generation Works
`generateReportCsvBuffer` prepends a UTF-8 BOM (`\uFEFF`) for Excel compatibility, exports the complete authorized filtered dataset (capped safely at 5,000 rows), escapes commas/quotes/newlines per RFC 4180, and neutralizes spreadsheet formula injection by prefixing any cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`).

## 6. How Authorization Protects Reports
- Every `/api/v1/reports/*` route requires `protect` (JWT verification) and `authorize(...)` role middleware.
- **Admin:** Accesses campus-wide overview, attendance, academics, fees, faculty, complaints, and credentials.
- **Faculty:** Restricted to `attendance`, `academics`, and `faculty` workload, scoped server-side to courses assigned to `req.user._id` via `Course.faculty` or `TimetableSlot.faculty`. Requests for unassigned courses or `/fees` return `403`.
- **Student:** Restricted strictly to `my-progress` (`student: req.user._id`) with unpublished exam results (`isPublished: false`) excluded. All responses include `Cache-Control: no-store`.

## 7. How Frontend and Backend Communicate
`reportService.ts` calls `/api/v1/reports/:type` via `apiClient` (Axios with JWT Bearer interceptor and 401 refresh handling) for JSON analytics, and `/api/v1/reports/:type/export/pdf` or `/csv` with `responseType: 'blob'` to trigger authenticated file downloads without exposing any public report URLs.

---

## 8. Twenty Important Viva Questions & Answers

1. **Why did you use `$facet` in MongoDB aggregations?**
   To compute summary totals, time-series trends, and group breakdowns in a single database pass instead of multiple round trips.
2. **How do you prevent double-counting when a student marks attendance via QR?**
   `Attendance` is the single source of truth with a unique `{ course, student, date }` index. `QrCheckIn` is only left-joined to classify source (`qr` vs `manual`).
3. **Why shouldn't you average percentages across courses or departments?**
   Averaging percentages weights small courses equally with large courses (Simpson's paradox). Instead, we sum total credited classes and divide by total classes.
4. **How do you prevent duplicate fee totals when a fee has multiple payments?**
   We aggregate `FeeRecord` totals in a separate pipeline from `$unwind: '$transactions'`.
5. **What is CSV formula injection and how did you stop it?**
   Malicious text starting with `=`, `+`, `-`, `@`, tab, or CR can execute formulas in Excel. `sanitizeCsvCell` prefixes those values with `'`.
6. **Why prepend `\uFEFF` (UTF-8 BOM) to CSV files?**
   Microsoft Excel on Windows otherwise misinterprets UTF-8 characters as ANSI.
7. **Why do you use `INR` instead of `₹` in PDFKit's built-in Helvetica?**
   Standard PDF Type-1 Helvetica uses WinAnsi encoding, which lacks the Indian Rupee symbol and renders a missing glyph box unless a custom TTF font is embedded. `INR` guarantees clean cross-platform rendering on Linux (Render) and Windows.
8. **How are unpublished exam results protected from students?**
   `getMyProgressReport` queries `ExamResult.find({ student: studentId, isPublished: true })`.
9. **How do you normalize exam marks when exams have different maximum marks?**
   Each result computes `(marksObtained / exam.maxMarks) * 100` before averaging.
10. **What happens if a faculty member tries to query `/api/v1/reports/fees` or another faculty's course?**
    The route middleware returns `403 Forbidden` for `/fees`, and `resolveAuthorizedCourseIds` throws `403 Forbidden` if `filters.course` is not assigned to the faculty member.
11. **How are empty datasets handled?**
    Zero records return `null` percentages (rendered as `N/A`) rather than dividing by zero or displaying fake `0%`.
12. **How do you handle multi-page PDF tables?**
    Before drawing each row, we check `y + rowHeight > bottomLimit`; if exceeded, we call `doc.addPage()` and redraw the dark table header.
13. **How are page numbers (`Page X of Y`) added in PDFKit?**
    `bufferPages: true` keeps pages in memory so a final loop switches to each page and writes `Page i+1 of count`.
14. **Why set `Cache-Control: no-store` on report endpoints?**
    To prevent browsers or shared proxies from caching private student/financial report responses.
15. **How do you validate date ranges?**
    Zod's `superRefine` rejects requests where `startDate > endDate`, and the frontend also validates before applying.
16. **How are timezones handled for financial and complaint reports?**
    `parseDateBounds` converts `YYYY-MM-DD` strings using `+05:30` (`Asia/Kolkata`) boundaries, and `$dateToString` uses `timezone: 'Asia/Kolkata'`.
17. **Why is the Attendance Planning Calculator labeled hypothetical?**
    Because it projects future consecutive attendance needed (`ceil((t*N - A)/(1 - t))`) assuming future classes are conducted and attended, which is not an official academic record.
18. **How are exports rate-limited?**
    `reportExportLimiter` limits PDF/CSV export endpoints to 40 requests per 15-minute window per IP.
19. **Why does CSV/PDF export return all filtered rows instead of just the current page?**
    Screen tables are paginated (`limit: 15`) for UI speed, while exports pass `{ forExport: true }` (bounded at 5,000 rows) so administrators get the full filtered dataset.
20. **How did you ensure automated tests don't pollute production data?**
    `phase19.test.js` sets `TEST_ISOLATE_BROADCASTS='1'`, creates timestamped test records, and deletes all created IDs in its `after()` hook.

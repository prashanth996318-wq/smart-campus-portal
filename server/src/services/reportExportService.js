const PDFDocument = require('pdfkit');

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

const formatIstTimestamp = (date = new Date()) => {
  try {
    return `${new Date(date).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })} IST`;
  } catch {
    return new Date(date).toISOString();
  }
};

const formatDateShort = (d) => {
  if (!d) return 'N/A';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(d).slice(0, 10);
  }
};

const formatCurrencyInr = (val) => {
  const num = Number(val || 0);
  return `INR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and
 * properly quotes/escapes commas, quotes, and newlines for UTF-8 CSV.
 */
const sanitizeCsvCell = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (value instanceof Date) {
    return value.toISOString();
  }

  let str = String(value);
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Builds tabular definition { title, summaryPairs, columns, rows } from a report payload.
 */
const buildExportDataset = (reportType, data) => {
  const summary = data.summary || {};

  switch (reportType) {
    case 'overview':
      return {
        title: 'Campus Overview Report',
        summaryPairs: [
          ['Total Students', String(summary.totalStudents ?? 0)],
          ['Total Faculty', String(summary.totalFaculty ?? 0)],
          ['Departments / Courses', `${summary.totalDepartments ?? 0} / ${summary.totalCourses ?? 0}`],
          [
            'Overall Attendance',
            summary.overallAttendancePercentage !== null
              ? `${summary.overallAttendancePercentage}%`
              : 'N/A',
          ],
          ['Billed Fees', formatCurrencyInr(summary.totalBilledFees)],
          ['Collected Fees', formatCurrencyInr(summary.totalCollectedFees)],
          ['Outstanding Fees', formatCurrencyInr(summary.outstandingFees)],
          ['Pending Complaints', String(summary.pendingComplaints ?? 0)],
          ['Active Digital IDs', String(summary.activeDigitalIds ?? 0)],
          ['Issued Certificates', String(summary.issuedCertificates ?? 0)],
        ],
        columns: [
          { key: 'metric', label: 'Metric', width: 260 },
          { key: 'value', label: 'Value', width: 240 },
        ],
        rows: [
          { metric: 'Total Active Students', value: summary.totalStudents ?? 0 },
          { metric: 'Total Active Faculty', value: summary.totalFaculty ?? 0 },
          { metric: 'Active Departments', value: summary.totalDepartments ?? 0 },
          { metric: 'Active Courses', value: summary.totalCourses ?? 0 },
          { metric: 'Attendance Records', value: summary.attendanceRecords ?? 0 },
          {
            metric: 'Overall Attendance %',
            value:
              summary.overallAttendancePercentage !== null
                ? `${summary.overallAttendancePercentage}%`
                : 'N/A',
          },
          { metric: 'Published Exam Results', value: summary.publishedExamResults ?? 0 },
          {
            metric: 'Average Exam %',
            value: summary.averageExamPercentage !== null ? `${summary.averageExamPercentage}%` : 'N/A',
          },
          {
            metric: 'Exam Pass Rate %',
            value: summary.examPassRate !== null ? `${summary.examPassRate}%` : 'N/A',
          },
          { metric: 'Total Billed Fees', value: formatCurrencyInr(summary.totalBilledFees) },
          { metric: 'Total Collected Fees', value: formatCurrencyInr(summary.totalCollectedFees) },
          { metric: 'Outstanding Fees', value: formatCurrencyInr(summary.outstandingFees) },
          { metric: 'Pending / In-Progress Complaints', value: summary.pendingComplaints ?? 0 },
          { metric: 'Total Complaints', value: summary.totalComplaints ?? 0 },
          { metric: 'Active Digital IDs', value: summary.activeDigitalIds ?? 0 },
          { metric: 'Issued Certificates', value: summary.issuedCertificates ?? 0 },
        ],
      };

    case 'attendance':
      return {
        title: 'Attendance Analytics & Register Report',
        summaryPairs: [
          ['Total Records', String(summary.totalRecords ?? 0)],
          [
            'Overall Attendance',
            summary.overallPercentage !== null ? `${summary.overallPercentage}%` : 'N/A',
          ],
          ['Present / Late / Excused', `${summary.present ?? 0} / ${summary.late ?? 0} / ${summary.excused ?? 0}`],
          ['Absent', String(summary.absent ?? 0)],
          ['Manual vs QR', `${summary.manualCount ?? 0} / ${summary.qrCount ?? 0}`],
          ['Below Minimum Students', String(summary.belowMinimumStudents ?? 0)],
        ],
        columns: [
          { key: 'rollNumber', label: 'Roll No', width: 78 },
          { key: 'studentName', label: 'Student Name', width: 125 },
          { key: 'departmentCode', label: 'Dept', width: 45 },
          { key: 'semester', label: 'Sem', width: 32 },
          { key: 'present', label: 'Pres', width: 36 },
          { key: 'absent', label: 'Abs', width: 34 },
          { key: 'late', label: 'Late', width: 34 },
          { key: 'excused', label: 'Exc', width: 34 },
          { key: 'total', label: 'Total', width: 38 },
          { key: 'percentage', label: 'Att %', width: 48 },
        ],
        rows: (data.items || []).map((r) => ({
          ...r,
          percentage: r.percentage !== null && r.percentage !== undefined ? `${r.percentage}%` : 'N/A',
        })),
      };

    case 'academics':
      return {
        title: 'Academic Performance & Examination Report',
        summaryPairs: [
          ['Total Results', String(summary.totalResults ?? 0)],
          ['Published / Unpublished', `${summary.publishedCount ?? 0} / ${summary.unpublishedCount ?? 0}`],
          ['Average Score', summary.averagePercentage !== null ? `${summary.averagePercentage}%` : 'N/A'],
          ['Pass Rate', summary.passRate !== null ? `${summary.passRate}%` : 'N/A'],
          ['Highest / Lowest', `${summary.highestPercentage ?? 'N/A'}% / ${summary.lowestPercentage ?? 'N/A'}%`],
        ],
        columns: [
          { key: 'rollNumber', label: 'Roll No', width: 72 },
          { key: 'studentName', label: 'Student', width: 105 },
          { key: 'courseCode', label: 'Course', width: 55 },
          { key: 'examTitle', label: 'Examination', width: 105 },
          { key: 'marksObtained', label: 'Marks', width: 45 },
          { key: 'maxMarks', label: 'Max', width: 38 },
          { key: 'percentage', label: 'Pct %', width: 45 },
          { key: 'grade', label: 'Grade', width: 38 },
        ],
        rows: (data.items || []).map((r) => ({
          ...r,
          percentage: `${r.percentage}%`,
        })),
      };

    case 'fees':
      return {
        title: 'Financial & Fee Collection Report',
        summaryPairs: [
          ['Fee Records', String(summary.totalRecords ?? 0)],
          ['Total Billed', formatCurrencyInr(summary.totalBilled)],
          ['Total Collected', formatCurrencyInr(summary.totalCollected)],
          ['Outstanding', formatCurrencyInr(summary.totalOutstanding)],
          ['Collection Rate', summary.collectionRate !== null ? `${summary.collectionRate}%` : 'N/A'],
          ['Overdue / Partial', `${summary.overdueCount ?? 0} / ${summary.partialCount ?? 0}`],
        ],
        columns: [
          { key: 'rollNumber', label: 'Roll No', width: 70 },
          { key: 'studentName', label: 'Student', width: 100 },
          { key: 'title', label: 'Fee Title', width: 105 },
          { key: 'totalAmount', label: 'Billed (INR)', width: 65 },
          { key: 'paidAmount', label: 'Paid (INR)', width: 65 },
          { key: 'remainingBalance', label: 'Due (INR)', width: 65 },
          { key: 'status', label: 'Status', width: 45 },
        ],
        rows: (data.items || []).map((r) => ({
          ...r,
          totalAmount: Number(r.totalAmount || 0).toFixed(2),
          paidAmount: Number(r.paidAmount || 0).toFixed(2),
          remainingBalance: Number(r.remainingBalance || 0).toFixed(2),
        })),
      };

    case 'faculty':
      return {
        title: 'Faculty Workload & Course Report',
        summaryPairs: [
          ['Faculty Count', String(summary.totalFaculty ?? 0)],
          ['Assigned Courses', String(summary.totalAssignedCourses ?? 0)],
          ['Weekly Teaching Hours', `${summary.totalWeeklyHours ?? 0} hrs`],
          ['Recorded Sessions', String(summary.totalRecordedSessions ?? 0)],
        ],
        columns: [
          { key: 'employeeId', label: 'Emp ID', width: 65 },
          { key: 'facultyName', label: 'Faculty Name', width: 115 },
          { key: 'departmentCode', label: 'Dept', width: 45 },
          { key: 'assignedCourses', label: 'Courses', width: 48 },
          { key: 'assignedStudents', label: 'Students', width: 52 },
          { key: 'weeklyTeachingHours', label: 'Hrs/Wk', width: 50 },
          { key: 'recordedSessions', label: 'Sessions', width: 55 },
          { key: 'avgCoursePerformance', label: 'Avg %', width: 55 },
        ],
        rows: (data.items || []).map((r) => ({
          ...r,
          avgCoursePerformance:
            r.avgCoursePerformance !== null && r.avgCoursePerformance !== undefined
              ? `${r.avgCoursePerformance}%`
              : 'N/A',
        })),
      };

    case 'complaints':
      return {
        title: 'Campus Complaints & Resolution Report',
        summaryPairs: [
          ['Total Complaints', String(summary.totalComplaints ?? 0)],
          ['Pending / In Progress', `${summary.pending ?? 0} / ${summary.inProgress ?? 0}`],
          ['Resolved / Rejected', `${summary.resolved ?? 0} / ${summary.rejected ?? 0}`],
          [
            'Avg Resolution',
            summary.avgResolutionHours !== null ? `${summary.avgResolutionHours} hrs` : 'N/A',
          ],
        ],
        columns: [
          { key: 'ticketNo', label: 'Ticket No', width: 85 },
          { key: 'subject', label: 'Subject', width: 155 },
          { key: 'category', label: 'Category', width: 68 },
          { key: 'priority', label: 'Priority', width: 52 },
          { key: 'status', label: 'Status', width: 68 },
          { key: 'createdAt', label: 'Submitted', width: 72 },
        ],
        rows: (data.items || []).map((r) => ({
          ...r,
          createdAt: formatDateShort(r.createdAt),
        })),
      };

    case 'credentials':
      return {
        title: 'Digital IDs & Certificates Report',
        summaryPairs: [
          ['Digital IDs (Active/Total)', `${summary.digitalIdsActive ?? 0} / ${summary.digitalIdsTotal ?? 0}`],
          ['Expired / Revoked IDs', `${summary.digitalIdsExpired ?? 0} / ${summary.digitalIdsRevoked ?? 0}`],
          ['Certificate Requests', String(summary.certificateRequestsTotal ?? 0)],
          [
            'Issued / Valid / Revoked Certs',
            `${summary.certificatesIssued ?? 0} / ${summary.certificatesValid ?? 0} / ${summary.certificatesRevoked ?? 0}`,
          ],
        ],
        columns: [
          { key: 'certificateNumber', label: 'Certificate No', width: 105 },
          { key: 'studentName', label: 'Student', width: 115 },
          { key: 'registrationNo', label: 'Reg No', width: 78 },
          { key: 'title', label: 'Title', width: 115 },
          { key: 'status', label: 'Status', width: 50 },
          { key: 'issuedAt', label: 'Issued', width: 62 },
        ],
        rows: (data.items || []).map((r) => ({
          ...r,
          studentName: r.studentName || r.recipientName || 'N/A',
          issuedAt: formatDateShort(r.issuedAt),
        })),
      };

    case 'my-progress':
      return {
        title: 'Student Semester Progress Statement',
        summaryPairs: [
          ['Student', `${data.student?.name || ''} (${data.student?.rollNumber || 'N/A'})`],
          ['Department / Sem', `${data.student?.departmentCode || 'N/A'} | Sem ${data.student?.semester || '-'}`],
          [
            'Attendance',
            summary.attendancePercentage !== null
              ? `${summary.attendancePercentage}% (${summary.creditedAttended}/${summary.totalClasses})`
              : 'N/A',
          ],
          [
            'Published Exam Avg',
            summary.averageExamPercentage !== null ? `${summary.averageExamPercentage}%` : 'N/A',
          ],
          ['Fees Paid / Outstanding', `${formatCurrencyInr(summary.totalPaidFees)} / ${formatCurrencyInr(summary.outstandingFees)}`],
          ['Issued Certificates', String(summary.certificatesCount ?? 0)],
        ],
        columns: [
          { key: 'courseCode', label: 'Course', width: 62 },
          { key: 'examTitle', label: 'Published Exam / Subject', width: 165 },
          { key: 'marksObtained', label: 'Marks', width: 50 },
          { key: 'maxMarks', label: 'Max', width: 42 },
          { key: 'percentage', label: 'Pct %', width: 50 },
          { key: 'grade', label: 'Grade', width: 45 },
          { key: 'status', label: 'Result', width: 60 },
        ],
        rows: (data.publishedResults || []).map((r) => ({
          courseCode: r.courseCode,
          examTitle: r.examTitle,
          marksObtained: r.marksObtained,
          maxMarks: r.maxMarks,
          percentage: `${r.percentage}%`,
          grade: r.grade,
          status: r.passed ? 'PASS' : 'FAIL',
        })),
      };

    default:
      return {
        title: 'Smart Campus Report',
        summaryPairs: [],
        columns: [],
        rows: [],
      };
  }
};

const generateReportCsvBuffer = (reportType, data) => {
  const dataset = buildExportDataset(reportType, data);
  const headerLine = dataset.columns.map((c) => sanitizeCsvCell(c.label)).join(',');
  const dataLines = dataset.rows.map((row) =>
    dataset.columns.map((c) => sanitizeCsvCell(row[c.key])).join(',')
  );
  // Prepend UTF-8 BOM so Excel preserves UTF-8 characters properly
  const csvContent = `\uFEFF${[headerLine, ...dataLines].join('\r\n')}\r\n`;
  return Buffer.from(csvContent, 'utf8');
};

const generateReportPdfBuffer = async (reportType, data, filters = {}, actor = {}) => {
  const dataset = buildExportDataset(reportType, data);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 40,
      bufferPages: true,
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const margin = 40;
    const contentWidth = pageWidth - margin * 2;
    const bottomLimit = pageHeight - 55;

    // Header Banner
    doc.rect(0, 0, pageWidth, 86).fill('#071127');
    doc.fillColor('#22d3ee').font('Helvetica-Bold').fontSize(16).text('SMART CAMPUS', margin, 22);
    doc
      .fillColor('#e2e8f0')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(dataset.title, margin, 44);
    doc
      .fillColor('#94a3b8')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Generated: ${formatIstTimestamp(data.generatedAt)}`, pageWidth - 260, 24, {
        width: 220,
        align: 'right',
      })
      .text(`Role: ${(actor.role || 'user').toUpperCase()} | ${actor.name || 'Authorized User'}`, pageWidth - 260, 38, {
        width: 220,
        align: 'right',
      });

    let y = 102;

    // Applied Filters Box
    const activeFilters = Object.entries(filters)
      .filter(([k, v]) => v !== undefined && v !== '' && !['page', 'limit', 'sortBy', 'sortOrder'].includes(k))
      .map(([k, v]) => `${k}: ${v}`);

    doc
      .fillColor('#475569')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('APPLIED FILTERS & SCOPE', margin, y);
    y += 12;
    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(8.5)
      .text(activeFilters.length ? activeFilters.join('  |  ') : 'All authorized records (no extra filters)', margin, y, {
        width: contentWidth,
      });
    y = doc.y + 12;

    // Summary Grid
    if (dataset.summaryPairs.length > 0) {
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text('Summary Statistics', margin, y);
      y += 15;
      const colW = contentWidth / 2;
      for (let i = 0; i < dataset.summaryPairs.length; i += 2) {
        const left = dataset.summaryPairs[i];
        const right = dataset.summaryPairs[i + 1];
        doc.rect(margin, y, contentWidth, 20).fill(i % 4 === 0 ? '#f1f5f9' : '#f8fafc');
        doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8.5).text(`${left[0]}:`, margin + 8, y + 6, { width: 110 });
        doc.fillColor('#0f172a').font('Helvetica').fontSize(8.5).text(left[1], margin + 120, y + 6, { width: colW - 125 });
        if (right) {
          doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8.5).text(`${right[0]}:`, margin + colW + 8, y + 6, { width: 110 });
          doc.fillColor('#0f172a').font('Helvetica').fontSize(8.5).text(right[1], margin + colW + 120, y + 6, { width: colW - 125 });
        }
        y += 22;
      }
      y += 12;
    }

    // Table Header Renderer (called initially and on every page break)
    const totalColWidth = dataset.columns.reduce((s, c) => s + c.width, 0) || contentWidth;
    const scale = contentWidth / totalColWidth;
    const scaledCols = dataset.columns.map((c) => ({ ...c, w: c.width * scale }));

    const drawTableHeader = (startY) => {
      doc.rect(margin, startY, contentWidth, 22).fill('#0f172a');
      let x = margin + 4;
      doc.fillColor('#22d3ee').font('Helvetica-Bold').fontSize(8);
      scaledCols.forEach((col) => {
        doc.text(col.label, x, startY + 7, { width: Math.max(18, col.w - 6), ellipsis: true });
        x += col.w;
      });
      return startY + 24;
    };

    if (scaledCols.length > 0) {
      if (y + 50 > bottomLimit) {
        doc.addPage();
        y = margin;
      }
      y = drawTableHeader(y);

      if (dataset.rows.length === 0) {
        doc.fillColor('#64748b').font('Helvetica').fontSize(9).text('No records matched the selected criteria.', margin + 8, y + 10);
      } else {
        dataset.rows.forEach((row, idx) => {
          const rowHeight = 20;
          if (y + rowHeight > bottomLimit) {
            doc.addPage();
            y = drawTableHeader(margin);
          }
          if (idx % 2 === 1) {
            doc.rect(margin, y, contentWidth, rowHeight).fill('#f8fafc');
          }
          let x = margin + 4;
          doc.fillColor('#1e293b').font('Helvetica').fontSize(7.8);
          scaledCols.forEach((col) => {
            const val = row[col.key] !== undefined && row[col.key] !== null ? String(row[col.key]) : '—';
            doc.text(val, x, y + 6, { width: Math.max(18, col.w - 6), height: 12, ellipsis: true });
            x += col.w;
          });
          y += rowHeight;
        });
      }
    }

    // Stamp page numbers and footers across all buffered pages
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .moveTo(margin, pageHeight - 40)
        .lineTo(pageWidth - margin, pageHeight - 40)
        .lineWidth(0.5)
        .stroke('#cbd5e1');
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(8)
        .text('SMART CAMPUS — Confidential Authorized Report', margin, pageHeight - 32, {
          width: 300,
        })
        .text(`Page ${i + 1} of ${range.count}`, pageWidth - 140, pageHeight - 32, {
          width: 100,
          align: 'right',
        });
    }

    doc.end();
  });
};

module.exports = {
  sanitizeCsvCell,
  buildExportDataset,
  generateReportCsvBuffer,
  generateReportPdfBuffer,
};

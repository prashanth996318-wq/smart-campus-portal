const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const reportService = require('../services/reportService');
const {
  generateReportCsvBuffer,
  generateReportPdfBuffer,
} = require('../services/reportExportService');

const setNoStoreHeaders = (res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
};

const REPORT_FETCHERS = {
  overview: (user, query, opts) => reportService.getOverviewReport(user, query, opts),
  attendance: (user, query, opts) => reportService.getAttendanceReport(user, query, opts),
  academics: (user, query, opts) => reportService.getAcademicsReport(user, query, opts),
  fees: (user, query, opts) => reportService.getFeesReport(user, query, opts),
  faculty: (user, query, opts) => reportService.getFacultyReport(user, query, opts),
  complaints: (user, query, opts) => reportService.getComplaintsReport(user, query, opts),
  credentials: (user, query, opts) => reportService.getCredentialsReport(user, query, opts),
  'my-progress': (user, query, opts) => reportService.getMyProgressReport(user, query, opts),
};

const getFilterOptions = asyncHandler(async (req, res) => {
  setNoStoreHeaders(res);
  const options = await reportService.getReportFilterOptions(req.user);
  res.status(200).json({ success: true, data: options });
});

const makeReportHandler = (type) =>
  asyncHandler(async (req, res) => {
    setNoStoreHeaders(res);
    const data = await REPORT_FETCHERS[type](req.user, req.query, { forExport: false });
    res.status(200).json({ success: true, data });
  });

const exportReportPdf = asyncHandler(async (req, res) => {
  setNoStoreHeaders(res);
  const { type } = req.params;
  const fetcher = REPORT_FETCHERS[type];
  if (!fetcher) throw ApiError.notFound('Unsupported report type.');

  const data = await fetcher(req.user, req.query, { forExport: true });
  const buffer = await generateReportPdfBuffer(type, data, req.query, req.user);
  const stamp = new Date().toISOString().slice(0, 10);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="smart-campus-${type}-report-${stamp}.pdf"`
  );
  res.status(200).send(buffer);
});

const exportReportCsv = asyncHandler(async (req, res) => {
  setNoStoreHeaders(res);
  const { type } = req.params;
  const fetcher = REPORT_FETCHERS[type];
  if (!fetcher) throw ApiError.notFound('Unsupported report type.');

  const data = await fetcher(req.user, req.query, { forExport: true });
  const buffer = generateReportCsvBuffer(type, data);
  const stamp = new Date().toISOString().slice(0, 10);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="smart-campus-${type}-report-${stamp}.csv"`
  );
  res.status(200).send(buffer);
});

module.exports = {
  getFilterOptions,
  getOverview: makeReportHandler('overview'),
  getAttendance: makeReportHandler('attendance'),
  getAcademics: makeReportHandler('academics'),
  getFees: makeReportHandler('fees'),
  getFaculty: makeReportHandler('faculty'),
  getComplaints: makeReportHandler('complaints'),
  getCredentials: makeReportHandler('credentials'),
  getMyProgress: makeReportHandler('my-progress'),
  exportReportPdf,
  exportReportCsv,
};

import { ReportAnalyticsService } from '../services/reportAnalytics.service.js';
import { PdfReportService } from '../services/pdfReport.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const sendPdf = (res, filename, buffer) => res
  .status(200)
  .set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': buffer.length,
    'Cache-Control': 'private, no-store',
  })
  .send(buffer);

export const getCampaignReportPdf = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user._id;
  const report = await ReportAnalyticsService.getCampaignReport(req.params.campaignId, userId, req.user.role);
  const pdf = await PdfReportService.campaign(report);
  return sendPdf(res, `promopilot-campaign-${String(req.params.campaignId).replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`, pdf);
});

export const getPlatformReportPdf = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user._id;
  const report = await ReportAnalyticsService.getPlatformReport(userId, req.user.role);
  const pdf = await PdfReportService.platform(report);
  return sendPdf(res, 'promopilot-platform-analytics.pdf', pdf);
});

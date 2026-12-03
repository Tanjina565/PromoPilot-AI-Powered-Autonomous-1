import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';

const FONT_PATH = fileURLToPath(new URL('../../node_modules/@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff', import.meta.url));
const COLOR = { navy: '#172554', indigo: '#4f46e5', slate: '#475569', light: '#eef2ff', line: '#cbd5e1', muted: '#64748b' };
const money = (value) => value === null || value === undefined ? 'Not tracked' : `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })} BDT`;
const percent = (value) => value === null || value === undefined || !Number.isFinite(Number(value)) ? 'Not tracked' : `${Number(value).toFixed(2)}%`;
const date = (value) => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded';
const safe = (value) => value === null || value === undefined || value === '' ? 'Not specified' : String(value);

function buildPdf(title, subtitle, renderBody) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 54, bottom: 54, left: 48, right: 48 }, bufferPages: true, info: { Title: title, Author: 'PromoPilot' } });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.registerFont('Report', FONT_PATH);
    doc.font('Report');
    doc.fillColor(COLOR.navy).fontSize(21).text('PromoPilot', { continued: true });
    doc.fillColor(COLOR.indigo).fontSize(9).text('  ANALYTICS REPORT');
    doc.moveDown(0.35);
    doc.strokeColor(COLOR.line).lineWidth(1).moveTo(48, doc.y).lineTo(547, doc.y).stroke();
    doc.moveDown(0.8);
    doc.fillColor(COLOR.navy).fontSize(18).text(title);
    doc.fillColor(COLOR.muted).fontSize(9).text(subtitle);
    doc.moveDown(1);
    renderBody(doc);

    const range = doc.bufferedPageRange();
    for (let page = range.start; page < range.start + range.count; page += 1) {
      doc.switchToPage(page);
      const y = doc.page.height - 36;
      doc.strokeColor(COLOR.line).lineWidth(0.6).moveTo(48, y - 8).lineTo(547, y - 8).stroke();
      doc.fillColor(COLOR.muted).fontSize(8).text(`Generated ${date(new Date())}`, 48, y, { width: 360, lineBreak: false });
      doc.text(`Page ${page + 1} of ${range.count}`, 450, y, { width: 97, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}

function section(doc, title) {
  if (doc.y > 700) doc.addPage();
  doc.moveDown(0.35);
  doc.fillColor(COLOR.indigo).fontSize(12).text(title.toUpperCase());
  doc.moveDown(0.25);
  doc.strokeColor(COLOR.light).lineWidth(1.5).moveTo(48, doc.y).lineTo(547, doc.y).stroke();
  doc.moveDown(0.45);
}

function keyValue(doc, label, value, x, y, width = 240) {
  doc.fillColor(COLOR.muted).fontSize(8).text(label.toUpperCase(), x, y, { width });
  doc.fillColor(COLOR.slate).fontSize(10).text(safe(value), x, y + 12, { width, height: 38 });
}

function kpis(doc, data) {
  const entries = [
    ['Impressions', Number(data.impressions || 0).toLocaleString()],
    ['Clicks', data.clicks === null ? 'Not tracked' : Number(data.clicks).toLocaleString()],
    ['Engagement rate', percent(data.engagementRate)],
    ['Conversions', data.conversions === null ? 'Not tracked' : Number(data.conversions).toLocaleString()],
    ['Spend', money(data.spend)],
    ['ROI', percent(data.roi)],
  ];
  const colWidth = 166;
  entries.forEach(([label, value], index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = 48 + col * (colWidth + 8);
    const y = doc.y + row * 43;
    doc.roundedRect(x, y, colWidth, 37, 5).fill(COLOR.light);
    doc.fillColor(COLOR.muted).fontSize(7).text(label.toUpperCase(), x + 9, y + 6, { width: colWidth - 16 });
    doc.fillColor(COLOR.navy).fontSize(11).text(value, x + 9, y + 19, { width: colWidth - 16 });
  });
  doc.y += 92;
  doc.fillColor(COLOR.slate).fontSize(8).text(`Revenue: ${money(data.revenue)}  ·  Posts tracked: ${data.trackedPosts || 0}`);
}

function campaignBody(doc, report) {
  const c = report.campaign;
  section(doc, 'Campaign details');
  const y = doc.y;
  keyValue(doc, 'Campaign name', c.name, 48, y);
  keyValue(doc, 'Objective', c.objective, 300, y);
  keyValue(doc, 'Status', c.status, 48, y + 52);
  keyValue(doc, 'Date range', `${date(c.start)} — ${date(c.end)}`, 300, y + 52);
  keyValue(doc, 'Target audience', c.targetAudience, 48, y + 104, 490);
  keyValue(doc, 'Platforms', c.platforms.join(', ') || 'None recorded', 48, y + 156, 490);
  doc.y = y + 206;

  section(doc, 'Performance metrics');
  kpis(doc, report.metrics);

  section(doc, 'Published and scheduled content');
  if (!report.posts.length) doc.fillColor(COLOR.muted).fontSize(9).text('No posts are available for this campaign.');
  report.posts.forEach((post, index) => {
    if (doc.y > 660) doc.addPage();
    const start = doc.y;
    doc.fillColor(COLOR.navy).fontSize(9).text(`${index + 1}. ${post.platform} · ${post.status}`);
    doc.fillColor(COLOR.muted).fontSize(8).text(`Scheduled: ${date(post.scheduledAt)}   Published: ${date(post.publishedAt)}`);
    doc.fillColor(COLOR.slate).fontSize(8.5).text(post.caption || 'No caption', { width: 499, lineGap: 1 });
    doc.fillColor(COLOR.muted).fontSize(7.5).text(`Impressions ${Number(post.metrics.impressions || 0).toLocaleString()} · Engagement ${percent(post.metrics.engagementRate)} · Clicks ${post.metrics.clicks ?? 'Not tracked'} · Conversions ${post.metrics.conversions ?? 'Not tracked'}`);
    doc.y = Math.max(doc.y, start + 45) + 8;
    doc.strokeColor(COLOR.line).lineWidth(0.4).moveTo(48, doc.y).lineTo(547, doc.y).stroke();
  });

  section(doc, 'ML engagement forecasts');
  doc.fillColor(COLOR.muted).fontSize(8).text('Hourly probabilities come from the connected ML engagement classifier; these are forecasts, not guaranteed outcomes. Conversion forecasting is not available in the current model.');
  report.predictions.forEach((prediction) => {
    const topHours = [...prediction.hourlyTrend].sort((a, b) => b.highEngagementProbability - a.highEngagementProbability).slice(0, 3);
    doc.moveDown(0.5).fillColor(COLOR.navy).fontSize(9).text(`${prediction.platform}: ${prediction.predictedEngagement} engagement · ${Math.round((prediction.confidence || 0) * 100)}% confidence · best ${prediction.bestTimeSlot || 'time unavailable'}`);
    doc.fillColor(COLOR.slate).fontSize(8).text(`Forecast source: ${prediction.predictionSource}. Strongest hours: ${topHours.map((item) => `${item.hour} (${Math.round(item.highEngagementProbability * 100)}%)`).join(', ') || 'Unavailable'}`);
  });

  section(doc, 'AI recommendations');
  doc.fillColor(COLOR.muted).fontSize(8).text(report.recommendationSummary);
  report.recommendations.forEach((recommendation, index) => {
    if (doc.y > 700) doc.addPage();
    doc.moveDown(0.4).fillColor(COLOR.navy).fontSize(9).text(`${index + 1}. ${recommendation.title || recommendation.type}`);
    doc.fillColor(COLOR.slate).fontSize(8).text(recommendation.insight || '');
    doc.fillColor(COLOR.indigo).fontSize(8).text(`Recommended action: ${recommendation.action || 'Review campaign performance.'}`);
  });
}

function platformBody(doc, report) {
  section(doc, 'Platform overview');
  kpis(doc, report.overview);
  doc.fillColor(COLOR.slate).fontSize(9).text(`Businesses: ${report.overview.businesses} · Generated content: ${report.overview.generatedContent} · Scheduled posts: ${report.overview.scheduledPosts}`);

  section(doc, 'Cross-user campaign metrics');
  report.businesses.forEach((business) => {
    if (doc.y > 700) doc.addPage();
    doc.fillColor(COLOR.navy).fontSize(9).text(`${business.name} (${business.category})`);
    doc.fillColor(COLOR.slate).fontSize(8).text(`${business.posts} posts · ${Number(business.impressions || 0).toLocaleString()} impressions · ${percent(business.engagementRate)} engagement · clicks ${business.clicks ?? 'not tracked'} · conversions ${business.conversions ?? 'not tracked'} · spend ${money(business.spend)} · ROI ${percent(business.roi)}`);
    doc.fillColor(COLOR.muted).fontSize(7.5).text(`Date range: ${date(business.dateRange.start)} — ${date(business.dateRange.end)}`);
    doc.moveDown(0.6);
  });

  section(doc, 'Platform performance');
  report.platformMetrics.forEach((item) => {
    doc.fillColor(COLOR.navy).fontSize(9).text(`${item.platform}: ${percent(item.engagementRate)} engagement`);
    doc.fillColor(COLOR.slate).fontSize(8).text(`${Number(item.impressions || 0).toLocaleString()} impressions · ${item.clicks ?? 'not tracked'} clicks · ${item.conversions ?? 'not tracked'} conversions · spend ${money(item.spend)} · ROI ${percent(item.roi)}`);
  });

  section(doc, 'Top-performing content');
  if (!report.topContent.length) doc.fillColor(COLOR.muted).fontSize(9).text('No content has tracked performance metrics yet.');
  report.topContent.forEach((item, index) => {
    if (doc.y > 680) doc.addPage();
    doc.fillColor(COLOR.navy).fontSize(9).text(`${index + 1}. ${item.platform} · ${item.business} · ${percent(item.engagementRate)} engagement`);
    doc.fillColor(COLOR.slate).fontSize(8).text(item.caption || 'No caption', { width: 499 });
    doc.fillColor(COLOR.muted).fontSize(7.5).text(`${Number(item.impressions || 0).toLocaleString()} impressions`);
    doc.moveDown(0.5);
  });

  section(doc, 'ML platform forecasts');
  doc.fillColor(COLOR.muted).fontSize(8).text('Forecasts use the connected engagement classifier. Conversion predictions are unavailable because the current ML model is not trained on conversion outcomes.');
  report.predictions.forEach((prediction) => {
    const peak = [...prediction.hourlyTrend].sort((a, b) => b.highEngagementProbability - a.highEngagementProbability).slice(0, 3);
    doc.moveDown(0.4).fillColor(COLOR.navy).fontSize(9).text(`${prediction.platform}: ${prediction.predictedEngagement} engagement · best ${prediction.bestTimeSlot || 'time unavailable'}`);
    doc.fillColor(COLOR.slate).fontSize(8).text(`Source: ${prediction.predictionSource} · Peak forecast hours: ${peak.map((item) => `${item.hour} (${Math.round(item.highEngagementProbability * 100)}%)`).join(', ')}`);
  });

  section(doc, 'Platform-level AI insights');
  report.insights.forEach((insight, index) => {
    doc.moveDown(0.35).fillColor(COLOR.navy).fontSize(9).text(`${index + 1}. ${insight}`, { width: 499 });
  });
}

export const PdfReportService = {
  campaign: (report) => buildPdf('Campaign Performance Report', `${report.campaign.name} · Generated ${date(report.generatedAt)}`, (doc) => campaignBody(doc, report)),
  platform: (report) => buildPdf('Platform-Wide Analytics Report', `System-wide cross-user summary · Generated ${date(report.generatedAt)}`, (doc) => platformBody(doc, report)),
};

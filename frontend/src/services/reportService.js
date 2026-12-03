import api from './api';

const download = async (path, filename) => {
  const blob = await api.get(path, { responseType: 'blob' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

export const reportService = {
  downloadCampaign: (campaignId) => download(`/reports/campaign/${encodeURIComponent(campaignId)}/pdf`, `promopilot-campaign-${campaignId}.pdf`),
  downloadPlatform: () => download('/reports/platform/pdf', 'promopilot-platform-analytics.pdf'),
};

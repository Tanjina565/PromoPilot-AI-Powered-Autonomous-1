import mongoose from 'mongoose';
import { Business } from '../models/business.model.js';
import { Content } from '../models/content.model.js';
import { BusinessService } from './business.service.js';
import { ContentService } from './content.service.js';
import { RecommendationService } from './recommendation.service.js';
import { ScheduleService } from './schedule.service.js';
import { MLProxyService } from './mlProxy.service.js';
import { ApiError } from '../utils/ApiError.js';

const asId = (value) => String(value?._id || value?.id || value || '');
const clean = (value) => value?.toObject ? value.toObject() : value;
const unique = (values) => [...new Set(values.filter(Boolean))];
const numberOrNull = (values) => values.some((value) => value !== null && value !== undefined && Number.isFinite(Number(value)))
  ? values.reduce((sum, value) => sum + (Number(value) || 0), 0)
  : null;

function summarizeMetrics(records) {
  const impressions = records.reduce((sum, row) => sum + (Number(row.impressions) || 0), 0);
  const interactions = records.reduce((sum, row) => sum + (Number(row.likes) || 0) + (Number(row.comments) || 0) + (Number(row.shares) || 0), 0);
  const rates = records.map((row) => Number(row.engagementRate)).filter(Number.isFinite);
  const clicks = numberOrNull(records.map((row) => row.clicks));
  const conversions = numberOrNull(records.map((row) => row.conversions));
  const spend = numberOrNull(records.map((row) => row.spend));
  const revenue = numberOrNull(records.map((row) => row.revenue));
  return {
    impressions,
    clicks,
    engagementRate: impressions > 0 ? interactions / impressions * 100 : (rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null),
    conversions,
    spend,
    revenue,
    roi: spend > 0 && revenue !== null ? (revenue - spend) / spend * 100 : null,
    trackedPosts: records.length,
  };
}

function metricMap(records) {
  const map = new Map();
  for (const record of records) {
    const key = asId(record.contentId);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(record);
  }
  return map;
}

async function predictForPlatforms(platforms, contents, business) {
  return Promise.all(platforms.map(async (platform) => {
    const sample = contents.find((content) => content.platform === platform) || {};
    const prediction = await MLProxyService.predict({
      platform,
      category: business?.category || 'Other',
      day_of_week: 'Wednesday',
      hour_of_day: 19,
      caption_length: sample.generatedCaption?.length || 120,
      hashtag_count: sample.hashtags?.length || 0,
      has_cta: sample.callToAction ? 1 : 0,
      media_type: 'Text',
    });
    return {
      platform,
      predictedEngagement: prediction.predicted_engagement,
      confidence: prediction.confidence,
      probabilities: prediction.probabilities,
      bestPostingHour: prediction.best_posting_hour,
      bestTimeSlot: prediction.best_time_slot,
      predictionSource: prediction.prediction_source,
      hourlyTrend: (prediction.hourly_engagement_scores || []).map((score, hour) => ({ hour: `${String(hour).padStart(2, '0')}:00`, highEngagementProbability: score })),
      conversionTrend: null,
      conversionTrendNote: 'The connected ML model forecasts engagement only; it does not train on conversion data.',
    };
  }));
}

function dateRange(contents, schedules, analytics) {
  const dates = [
    ...contents.map((row) => row.createdAt),
    ...schedules.flatMap((row) => [row.scheduledAt, row.publishedAt]),
    ...analytics.map((row) => row.createdAt),
  ].filter(Boolean).map((date) => new Date(date)).filter((date) => !Number.isNaN(date.getTime()));
  if (!dates.length) return { start: null, end: null };
  return { start: new Date(Math.min(...dates)), end: new Date(Math.max(...dates)) };
}

function statusFor(contents, schedules) {
  if (schedules.some((row) => row.status === 'scheduled' || row.status === 'publishing')) return 'In progress';
  if (schedules.length && schedules.every((row) => row.status === 'published')) return 'Completed';
  return contents.some((row) => row.status === 'Published') ? 'Active' : 'Draft';
}

function postRows(contents, schedules, metricsByContent) {
  const rows = [];
  const scheduledContent = new Set();
  for (const schedule of schedules) {
    const content = clean(schedule.contentId) && typeof schedule.contentId === 'object'
      ? clean(schedule.contentId)
      : contents.find((item) => asId(item) === asId(schedule.contentId));
    if (content) scheduledContent.add(asId(content));
    rows.push({
      caption: content?.generatedCaption || '[Content not available]',
      platform: schedule.platform || content?.platform || 'Unknown',
      status: schedule.status,
      scheduledAt: schedule.scheduledAt,
      publishedAt: schedule.publishedAt,
      metrics: content ? summarizeMetrics(metricsByContent.get(asId(content)) || []) : summarizeMetrics([]),
    });
  }
  for (const content of contents) {
    if (scheduledContent.has(asId(content))) continue;
    rows.push({
      caption: content.generatedCaption || '', platform: content.platform,
      status: content.status || 'Generated', scheduledAt: null,
      publishedAt: content.status === 'Published' ? content.updatedAt : null,
      metrics: summarizeMetrics(metricsByContent.get(asId(content)) || []),
    });
  }
  return rows.sort((a, b) => new Date(b.publishedAt || b.scheduledAt || 0) - new Date(a.publishedAt || a.scheduledAt || 0));
}

export class ReportAnalyticsService {
  static async getCampaignReport(campaignId, userId, role) {
    const business = await BusinessService.getBusinessById(campaignId, userId, role);
    const [contents, analytics] = await Promise.all([
      this.loadContents({ businessId: campaignId }),
      RecommendationService.getAnalyticsRecords(campaignId),
    ]);
    const schedules = (await ScheduleService.list(userId, role, { businessId: campaignId })).map(clean);
    const goals = unique(contents.map((item) => item.marketingGoal));
    const platforms = unique([
      ...contents.map((item) => item.platform),
      ...schedules.map((item) => item.platform),
      ...(business.socialMediaPages || []).filter((page) => page.connected).map((page) => page.platform),
    ]);
    const recommendations = await RecommendationService.getBusinessRecommendations(campaignId);
    const predictions = await predictForPlatforms(platforms.length ? platforms : ['Instagram'], contents, business);
    const metricsByContent = metricMap(analytics);
    return {
      generatedAt: new Date(),
      campaign: {
        id: asId(business), name: `${business.businessName} Campaign`, businessName: business.businessName,
        objective: goals.length ? goals.join(', ') : 'Not specified', status: statusFor(contents, schedules),
        ...dateRange(contents, schedules, analytics), targetAudience: business.targetAudience || 'Not specified',
        platforms, category: business.category,
      },
      metrics: summarizeMetrics(analytics),
      posts: postRows(contents, schedules, metricsByContent),
      predictions,
      recommendations: recommendations.recommendations || [],
      recommendationSummary: recommendations.summary || 'No recommendations available.',
    };
  }

  static async getPlatformReport(userId, role) {
    if (role !== 'Admin') throw new ApiError(403, 'Platform-wide reports require Admin access');
    let businesses;
    if (mongoose.connection.readyState === 1) {
      try { businesses = await Business.find({}).sort({ createdAt: -1 }); }
      catch { businesses = await BusinessService.getBusinesses(userId, role); }
    } else businesses = await BusinessService.getBusinesses(userId, role);
    const [contents, analytics] = await Promise.all([
      this.loadContents(),
      RecommendationService.getAnalyticsRecords(),
    ]);
    const schedules = (await ScheduleService.list(userId, role)).map(clean);
    const businessMap = new Map(businesses.map((business) => [asId(business), clean(business)]));
    const contentMap = new Map(contents.map((content) => [asId(content), content]));
    const metricsByContent = metricMap(analytics);
    const perBusiness = businesses.map((business) => {
      const id = asId(business);
      const businessContent = contents.filter((item) => asId(item.businessId) === id);
      const businessSchedules = schedules.filter((item) => asId(item.businessId) === id);
      const businessAnalytics = analytics.filter((item) => asId(item.businessId) === id);
      return {
        name: business.businessName,
        category: business.category,
        posts: businessContent.length,
        ...summarizeMetrics(businessAnalytics),
        dateRange: dateRange(businessContent, businessSchedules, businessAnalytics),
      };
    });
    const overall = summarizeMetrics(analytics);
    const platforms = unique([
      ...analytics.map((row) => row.platform), ...contents.map((row) => row.platform),
      ...schedules.map((row) => row.platform),
    ]);
    const predictionBusiness = businesses[0] || {};
    const predictions = await predictForPlatforms(platforms.length ? platforms : ['Instagram', 'Facebook', 'LinkedIn', 'Twitter'], contents, predictionBusiness);
    const platformMetrics = platforms.map((platform) => {
      const rows = analytics.filter((item) => item.platform === platform);
      return { platform, ...summarizeMetrics(rows) };
    }).sort((a, b) => (b.engagementRate || 0) - (a.engagementRate || 0));
    const topContent = [...metricsByContent.entries()].map(([contentId, records]) => {
      const content = contentMap.get(contentId);
      const metrics = summarizeMetrics(records);
      const leadRecord = [...records].sort((a, b) => (Number(b.engagementRate) || 0) - (Number(a.engagementRate) || 0))[0];
      return { content, leadRecord, metrics };
    }).filter((item) => item.content).sort((a, b) => (b.metrics.engagementRate || 0) - (a.metrics.engagementRate || 0)).slice(0, 10).map(({ content, leadRecord, metrics }) => ({
      caption: content.generatedCaption, platform: leadRecord?.platform || content.platform,
      business: businessMap.get(asId(content.businessId))?.businessName || 'Business',
      impressions: metrics.impressions,
      engagementRate: metrics.engagementRate || 0,
      metrics,
    }));
    const bestPlatform = platformMetrics[0];
    const bestHour = analytics.reduce((best, row) => !best || Number(row.engagementRate) > Number(best.engagementRate) ? row : best, null);
    const topFormat = [...analytics].sort((a, b) => (Number(b.engagementRate) || 0) - (Number(a.engagementRate) || 0))[0]?.contentType;
    const insights = [
      bestPlatform ? `Prioritize ${bestPlatform.platform}: it leads recorded channels with ${bestPlatform.engagementRate?.toFixed(2) ?? 'n/a'}% average engagement.` : 'Collect more platform performance data to identify the highest-return channel.',
      bestHour ? `Test publishing around ${String(bestHour.postedHour ?? 19).padStart(2, '0')}:00; the strongest recorded post reached ${Number(bestHour.engagementRate).toFixed(2)}% engagement.` : 'Use the ML hourly engagement forecast to guide publishing time while historical data grows.',
      topFormat ? `${topFormat} is the leading recorded content format; expand tests while monitoring impressions and engagement.` : 'Compare content formats using tracked impressions and engagement before reallocating spend.',
    ];
    return {
      generatedAt: new Date(),
      overview: { businesses: businesses.length, generatedContent: contents.length, scheduledPosts: schedules.length, ...overall },
      businesses: perBusiness,
      platformMetrics,
      topContent,
      predictions,
      insights,
    };
  }

  static async loadContents(filter = {}) {
    if (mongoose.connection.readyState === 1) {
      try { return await Content.find(filter).sort({ createdAt: -1 }).limit(10000); }
      catch { /* Use the in-memory demo history when the database is unavailable. */ }
    }
    const result = await ContentService.getContentHistory({ ...filter, page: 1, limit: 10000 });
    return result.items || [];
  }
}

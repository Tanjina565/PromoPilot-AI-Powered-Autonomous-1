import mongoose from 'mongoose';
import { Schedule } from '../models/schedule.model.js';
import { BusinessService } from './business.service.js';
import { ContentService } from './content.service.js';
import { ApiError } from '../utils/ApiError.js';

const memorySchedules = new Map();
const idOf = (value) => String(value?._id || value?.id || value);
const PLATFORMS = ['Facebook', 'Instagram', 'LinkedIn', 'Twitter'];

export class ScheduleService {
  static async create(userId, role, data) {
    const { businessId, contentId, platform, scheduledAt } = data;
    const publishMode = data.publishMode || 'manual_approval';
    if (!businessId || !contentId || !platform || !scheduledAt || Number.isNaN(new Date(scheduledAt).getTime())) throw new ApiError(400, 'Business, content, platform, and a valid scheduled time are required');
    if (!PLATFORMS.includes(platform)) throw new ApiError(400, 'Unsupported social platform');
    if (!['manual_approval', 'auto_publish'].includes(publishMode)) throw new ApiError(400, 'Invalid publishMode');
    const business = await BusinessService.getBusinessById(businessId, userId, role);
    if (!(business.socialMediaPages || []).some((page) => page.platform === platform && page.connected)) throw new ApiError(400, `No connected ${platform} page is available for this business`);
    const content = await ContentService.getById(contentId);
    if (!content) throw new ApiError(404, 'Content item not found');
    if (idOf(content.businessId) !== idOf(businessId) || content.platform !== platform) throw new ApiError(400, 'Content must belong to the selected business and platform');
    if (role !== 'Admin' && idOf(content.creatorId) !== idOf(userId)) throw new ApiError(403, 'You do not own this content');
    const doc = { userId, businessId, contentId, platform, publishMode, approvalStatus: publishMode === 'auto_publish' ? 'approved' : 'pending_approval', scheduledAt: new Date(scheduledAt), status: 'scheduled', retryCount: 0, maxRetries: 3, errorLog: [], lastError: null, publishedAt: null, externalPostId: null };
    if (mongoose.connection.readyState === 1) return Schedule.create(doc);
    const id = `schedule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const saved = { ...doc, _id: id, userId: idOf(userId), businessId: idOf(businessId), contentId: idOf(contentId), createdAt: new Date(), updatedAt: new Date() };
    memorySchedules.set(id, saved);
    return saved;
  }

  static async list(userId, role, filters = {}) {
    if (mongoose.connection.readyState === 1) {
      const query = role === 'Admin' ? {} : { userId };
      for (const key of ['status', 'businessId', 'approvalStatus']) if (filters[key]) query[key] = filters[key];
      return Schedule.find(query).sort({ scheduledAt: 1 }).populate('businessId', 'businessName').populate('contentId', 'generatedCaption hashtags platform');
    }
    return [...memorySchedules.values()].filter((item) => (role === 'Admin' || item.userId === idOf(userId)) && (!filters.status || item.status === filters.status) && (!filters.businessId || item.businessId === idOf(filters.businessId)) && (!filters.approvalStatus || item.approvalStatus === filters.approvalStatus)).sort((a,b) => new Date(a.scheduledAt)-new Date(b.scheduledAt));
  }

  static async owned(id, userId, role) {
    let item;
    if (mongoose.connection.readyState === 1) { try { item = await Schedule.findById(id); } catch {} }
    else item = memorySchedules.get(id);
    if (!item) throw new ApiError(404, 'Scheduled post not found');
    if (role !== 'Admin' && idOf(item.userId) !== idOf(userId)) throw new ApiError(403, 'You do not own this scheduled post');
    return item;
  }

  static async save(item, patch) {
    Object.assign(item, patch);
    if (item.save) return item.save();
    item.updatedAt = new Date(); memorySchedules.set(item._id, item); return item;
  }

  static async approve(id, userId, role) {
    const item = await this.owned(id, userId, role);
    if (item.publishMode !== 'manual_approval' || item.approvalStatus !== 'pending_approval') throw new ApiError(400, 'This post is not awaiting manual approval');
    return this.save(item, { approvalStatus: 'approved' });
  }

  static async update(id, userId, role, changes) {
    const item = await this.owned(id, userId, role);
    if (!['scheduled', 'failed'].includes(item.status)) throw new ApiError(400, 'Only scheduled or failed posts can be updated');
    const patch = {};
    if (changes.scheduledAt !== undefined) { const date = new Date(changes.scheduledAt); if (Number.isNaN(date.getTime())) throw new ApiError(400, 'Invalid scheduledAt'); patch.scheduledAt = date; patch.nextRetryAt = null; patch.status = 'scheduled'; patch.retryCount = 0; patch.lastError = null; }
    if (changes.publishMode !== undefined) { if (!['manual_approval','auto_publish'].includes(changes.publishMode)) throw new ApiError(400, 'Invalid publishMode'); patch.publishMode = changes.publishMode; patch.approvalStatus = changes.publishMode === 'auto_publish' ? 'approved' : 'pending_approval'; }
    return this.save(item, patch);
  }

  static async retry(id, userId, role) {
    const item = await this.owned(id, userId, role);
    if (item.status !== 'failed') throw new ApiError(400, 'Only failed posts can be retried');
    await this.save(item, { status: 'scheduled', scheduledAt: new Date(), nextRetryAt: null, approvalStatus: 'approved', lastError: null });
    return item;
  }

  static async remove(id, userId, role) {
    const item = await this.owned(id, userId, role);
    if (item.status === 'publishing' || item.status === 'published') throw new ApiError(400, 'Publishing or published posts cannot be deleted');
    if (item.deleteOne) await item.deleteOne(); else memorySchedules.delete(id);
    return { id, deleted: true };
  }

  static async due(now = new Date()) {
    if (mongoose.connection.readyState === 1) return Schedule.find({ status: 'scheduled', approvalStatus: 'approved', scheduledAt: { $lte: now }, $or: [{ nextRetryAt: null }, { nextRetryAt: { $lte: now } }] }).limit(25);
    return [...memorySchedules.values()].filter((p) => p.status === 'scheduled' && p.approvalStatus === 'approved' && new Date(p.scheduledAt) <= now && (!p.nextRetryAt || new Date(p.nextRetryAt) <= now)).slice(0,25);
  }
}

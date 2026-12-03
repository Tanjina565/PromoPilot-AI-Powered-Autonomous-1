import mongoose from 'mongoose';
import { Schedule } from '../models/schedule.model.js';
import { ScheduleService } from '../services/schedule.service.js';
import { BusinessService } from '../services/business.service.js';
import { ContentService } from '../services/content.service.js';

let timer;
let running = false;

export async function processScheduledPosts() {
  if (running) return;
  running = true;
  try {
    const due = await ScheduleService.due();
    for (const candidate of due) {
      let post = candidate;
      if (mongoose.connection.readyState === 1) {
        post = await Schedule.findOneAndUpdate({ _id: candidate._id, status: 'scheduled', approvalStatus: 'approved' }, { $set: { status: 'publishing' } }, { new: true });
        if (!post) continue;
      } else {
        await ScheduleService.save(post, { status: 'publishing' });
      }
      try {
        const business = await BusinessService.getBusinessById(post.businessId, post.userId, 'Admin');
        const page = (business.socialMediaPages || []).find((item) => item.platform === post.platform && item.connected);
        if (!page) throw new Error(`No connected ${post.platform} page is available`);
        const content = await ContentService.getById(post.contentId);
        if (!content) throw new Error('Scheduled content could not be found');
        // Social APIs are not integrated yet; record a successful simulated publication.
        const publishedAt = new Date();
        await ScheduleService.save(post, { status: 'published', publishedAt, externalPostId: `sim_${post._id}_${publishedAt.getTime()}`, nextRetryAt: null, lastError: null });
      } catch (error) {
        const message = error.message || 'Publishing failed';
        const retryCount = (post.retryCount || 0) + 1;
        const maxRetries = post.maxRetries ?? 3;
        const errorLog = [...(post.errorLog || []), { attempt: retryCount, message, timestamp: new Date() }];
        await ScheduleService.save(post, { retryCount, errorLog, lastError: message, status: retryCount >= maxRetries ? 'failed' : 'scheduled', nextRetryAt: retryCount >= maxRetries ? null : new Date(Date.now() + 2 * 60 * 1000) });
      }
    }
  } finally { running = false; }
}

export function startSchedulerWorker(intervalMs = 45000) {
  if (timer) return timer;
  timer = setInterval(() => processScheduledPosts().catch((error) => console.error('[Scheduler] Worker error:', error)), intervalMs);
  timer.unref?.();
  return timer;
}

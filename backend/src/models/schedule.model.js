import mongoose from 'mongoose';

const scheduleSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  contentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Content', required: true },
  platform: { type: String, enum: ['Facebook', 'Instagram', 'LinkedIn', 'Twitter'], required: true },
  publishMode: { type: String, enum: ['manual_approval', 'auto_publish'], default: 'manual_approval' },
  approvalStatus: { type: String, enum: ['pending_approval', 'approved', 'rejected'], default: 'pending_approval' },
  scheduledAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ['scheduled', 'publishing', 'published', 'failed'], default: 'scheduled', index: true },
  retryCount: { type: Number, default: 0 },
  maxRetries: { type: Number, default: 3 },
  nextRetryAt: { type: Date, default: null },
  errorLog: [{ attempt: Number, message: String, timestamp: { type: Date, default: Date.now } }],
  lastError: { type: String, default: null },
  publishedAt: { type: Date, default: null },
  externalPostId: { type: String, default: null },
}, { timestamps: true });

scheduleSchema.index({ status: 1, approvalStatus: 1, scheduledAt: 1, nextRetryAt: 1 });
export const Schedule = mongoose.model('Schedule', scheduleSchema);

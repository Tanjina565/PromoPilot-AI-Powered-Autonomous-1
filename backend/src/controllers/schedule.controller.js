import { ScheduleService } from '../services/schedule.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const user = (req) => req.user.id || req.user._id;
export const createSchedule = asyncHandler(async (req, res) => res.status(201).json(new ApiResponse(201, await ScheduleService.create(user(req), req.user.role, req.body), 'Post scheduled successfully')));
export const listSchedules = asyncHandler(async (req, res) => res.status(200).json(new ApiResponse(200, await ScheduleService.list(user(req), req.user.role, req.query), 'Scheduled posts retrieved successfully')));
export const approveSchedule = asyncHandler(async (req, res) => res.status(200).json(new ApiResponse(200, await ScheduleService.approve(req.params.id, user(req), req.user.role), 'Post approved')));
export const updateSchedule = asyncHandler(async (req, res) => res.status(200).json(new ApiResponse(200, await ScheduleService.update(req.params.id, user(req), req.user.role, req.body), 'Scheduled post updated')));
export const retrySchedule = asyncHandler(async (req, res) => res.status(200).json(new ApiResponse(200, await ScheduleService.retry(req.params.id, user(req), req.user.role), 'Post queued for immediate retry')));
export const deleteSchedule = asyncHandler(async (req, res) => res.status(200).json(new ApiResponse(200, await ScheduleService.remove(req.params.id, user(req), req.user.role), 'Scheduled post deleted')));

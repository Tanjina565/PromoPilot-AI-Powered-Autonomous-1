import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { getCampaignReportPdf, getPlatformReportPdf } from '../controllers/report.controller.js';

const router = Router();
router.use(authenticate);
router.get('/campaign/:campaignId/pdf', getCampaignReportPdf);
router.get('/platform/pdf', authorizeRoles('Admin'), getPlatformReportPdf);
export default router;

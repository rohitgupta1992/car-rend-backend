const express = require('express');
const router = express.Router();

const {
  getEarningsSummary,
  getTripEarnings,
} = require('../../controllers/adminEarningsController');

const { protect, authorize } = require('../../middleware/auth');

// GET /api/admin/earnings/summary?type=daily|weekly|monthly
router.get('/summary', protect, authorize('admin'), getEarningsSummary);

// GET /api/admin/earnings/trips
router.get('/trips', protect, authorize('admin'), getTripEarnings);

module.exports = router;

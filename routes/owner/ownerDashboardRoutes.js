// routes/ownerDashboardRoutes.js
const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../../middleware/auth');
const { getOwnerDashboard } = require('../../controllers/owner/ownerDashboardController');

router.use(protect);

// owner & admin can see this dashboard
router.get('/overview', authorize('car_owner', 'admin'), getOwnerDashboard);

module.exports = router;

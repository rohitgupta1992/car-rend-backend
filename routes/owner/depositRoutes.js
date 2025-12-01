// const express = require('express');
// const router = express.Router();
// const {
//   getCompletedDeposits,
//   getPendingDeposits,
//   getRefundRequests,
// } = require('../../controllers/depositController');
// const { protect, admin } = require('../../middleware/auth'); // if you use these

// router.get('/completed', protect, admin, getCompletedDeposits);
// router.get('/pending', protect, admin, getPendingDeposits);
// router.get('/refund-requests', protect, admin, getRefundRequests);

// module.exports = router;
const express = require('express');
const router = express.Router();   // <-- ONLY THIS, NOT "router" PACKAGE

const {
  getCompletedDeposits,
  getPendingDeposits,
  getRefundRequests,
} = require('../../controllers/depositController');

const { protect, authorize } = require('../../middleware/auth');

// 👇 DEBUG — check functions exist
console.log("depositRoutes loaded");
console.log("getCompletedDeposits:", typeof getCompletedDeposits);
console.log("getPendingDeposits:", typeof getPendingDeposits);
console.log("getRefundRequests:", typeof getRefundRequests);

// Admin-only routes
router.get('/completed', protect, authorize('admin'), getCompletedDeposits);
router.get('/pending', protect, authorize('admin'), getPendingDeposits);
router.get('/refund-requests', protect, authorize('admin'), getRefundRequests);

module.exports = router;
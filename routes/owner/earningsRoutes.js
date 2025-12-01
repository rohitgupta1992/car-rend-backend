const express = require('express');
const router = express.Router();
const { protect } = require('../../middleware/auth');
const {
  getOwnerCarsForEarnings,
  getOwnerEarnings,
   getOwnerCompletedEarnings,
} = require('../../controllers/owner/earningsController');

// owner must be logged in
router.get('/owner/cars-for-earnings', protect, getOwnerCarsForEarnings);
router.get('/owner/earnings', protect, getOwnerEarnings);
// NEW: completed earning table data
router.get('/owner/completed-earnings', protect, getOwnerCompletedEarnings);

module.exports = router;

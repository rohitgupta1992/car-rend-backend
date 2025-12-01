const express = require('express');
const router = express.Router();
const {
  getCarAvailability,
  blockDates,
  unblockDates,
  updateCarStatus
} = require('../../controllers/owner/carAvailabilityController');
const { protect } = require('../../middleware/auth'); // assumes you already have this

// owner / admin only – we already check ownership in controller
router.get('/:id/availability', protect, getCarAvailability);
router.post('/:id/block-dates', protect, blockDates);
router.post('/:id/unblock-dates', protect, unblockDates);
router.patch('/:id/status', protect, updateCarStatus);

module.exports = router;
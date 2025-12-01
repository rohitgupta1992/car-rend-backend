const express = require('express');
const { submitOwnerRequest , approveOwnerRequest,
  rejectOwnerRequest} = require('../../controllers/owner/ownerRequestController');
  const { protect, authorize } = require('../../middleware/auth');
const router = express.Router();
router.post('/submit', submitOwnerRequest);
// Admin actions
router.put('/:requestId/approve', protect, authorize('admin'), approveOwnerRequest);
router.put('/:requestId/reject',protect, authorize('admin'), rejectOwnerRequest);

module.exports = router;
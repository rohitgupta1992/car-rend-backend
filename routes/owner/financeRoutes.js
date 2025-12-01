const express = require('express');
const router = express.Router();
const {
  getOwnerSettlements,
  getGSTInvoices,
} = require('../../controllers/owner/financeController');

const { protect, authorize } = require('../../middleware/auth'); // if you use auth

// Settlement history for car owners
router.get('/settlements', protect, authorize('admin'), getOwnerSettlements);

// GST invoices for trips
router.get('/gst-invoices', protect, authorize('admin'), getGSTInvoices);

module.exports = router;

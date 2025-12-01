const Booking = require('../models/Booking');

// Completed – security deposit refunded
exports.getCompletedDeposits = async (req, res) => {
  try {
    const bookings = await Booking.find({
      'securitySettlement.status': 'refunded',
    })
      .populate('user', 'name phone')
      .sort({ updatedAt: -1 });

    res.json({ success: true, data: bookings });
  } catch (err) {
    console.error('getCompletedDeposits error:', err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// Pending – calculated but refund not sent yet
exports.getPendingDeposits = async (req, res) => {
  try {
    const bookings = await Booking.find({
      'securitySettlement.status': 'calculated',
    })
      .populate('user', 'name phone')
      .sort({ updatedAt: -1 });

    res.json({ success: true, data: bookings });
  } catch (err) {
    console.error('getPendingDeposits error:', err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// Refund Requests – admin still has to calculate deduction/refund
exports.getRefundRequests = async (req, res) => {
  try {
    const bookings = await Booking.find({
      'securitySettlement.status': 'pending',
    })
      .populate('user', 'name phone')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: bookings });
  } catch (err) {
    console.error('getRefundRequests error:', err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
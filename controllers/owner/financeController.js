// controllers/financeController.js
const Booking = require('../../models/Booking');

/**
 * Admin – Settlement History (Car Owner Payments)
 * One row per completed booking that should be paid to car owner
 */
exports.getOwnerSettlements = async (req, res) => {
  try {
    // completed + paid trips
    const bookings = await Booking.find({
      status: 'completed',
      paymentStatus: 'paid',
    })
      .populate({
        path: 'car',
        select: 'owner',
        populate: {
          path: 'owner',
          model: 'User',
          select: 'name',
        },
      })
      .sort({ updatedAt: -1 });

    const COMMISSION_RATE = 0.2; // 20% platform commission – adjust as you like

    const settlements = bookings.map((b) => {
      const commission = Math.round(b.totalAmount * COMMISSION_RATE);
      const finalPayable = b.totalAmount - commission;

      return {
        settlementId: b._id,
        carOwnerName: b.car?.owner?.name || '—',
        totalPayout: b.totalAmount,
        deductions: commission,
        finalPayable,
        paymentMode: 'Bank Transfer', // or from some payout field
        settlementDate: b.updatedAt,
      };
    });

    res.json({ success: true, data: settlements });
  } catch (err) {
    console.error('getOwnerSettlements error:', err);
    res
      .status(500)
      .json({ success: false, message: 'Server Error', error: err.message });
  }
};

/**
 * Admin – GST Invoice list (per trip)
 */
exports.getGSTInvoices = async (req, res) => {
  try {
    const bookings = await Booking.find({
      status: 'completed',
      paymentStatus: 'paid',
    })
      .populate('user', 'name')
      .sort({ createdAt: -1 });

    const GST_PERCENT = 18; // change as per your config

    const invoices = bookings.map((b) => {
      const gstAmount = Math.round((b.totalAmount * GST_PERCENT) / 100);
      const totalWithGst = b.totalAmount + gstAmount;

      return {
        invoiceId: `INV-${String(b._id).slice(-6).toUpperCase()}`,
        userName: b.user?.name || '—',
        tripId: b._id,
        fareAmount: b.totalAmount,
        gstPercent: GST_PERCENT,
        gstAmount,
        totalAmount: totalWithGst,
        invoiceDate: b.createdAt,
      };
    });

    res.json({ success: true, data: invoices });
  } catch (err) {
    console.error('getGSTInvoices error:', err);
    res
      .status(500)
      .json({ success: false, message: 'Server Error', error: err.message });
  }
};

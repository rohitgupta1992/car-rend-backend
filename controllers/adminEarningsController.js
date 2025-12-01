// controllers/adminEarningsController.js
const Booking = require('../models/Booking');

const COMMISSION_RATE = 0.1; // 10% – jo bhi tum rakho

// helper: label banaane ke liye
function formatLabel(type, groupId) {
  if (type === 'daily') {
    const { year, month, day } = groupId;
    return `${day.toString().padStart(2, '0')}/${month
      .toString()
      .padStart(2, '0')}/${year}`;
  }
  if (type === 'weekly') {
    return `Week ${groupId.week}, ${groupId.year}`;
  }
  if (type === 'monthly') {
    const monthNames = [
      'Jan','Feb','Mar','Apr','May','Jun',
      'Jul','Aug','Sep','Oct','Nov','Dec',
    ];
    return `${monthNames[groupId.month - 1]} ${groupId.year}`;
  }
  return '';
}

/**
 * GET /api/admin/earnings/summary?type=daily|weekly|monthly
 * Sirf completed bookings ko count karega
 */
exports.getEarningsSummary = async (req, res) => {
  try {
    const type = req.query.type || 'daily';

    let groupId;
    let sortStage;

    if (type === 'daily') {
      groupId = {
        year: { $year: '$startDate' },
        month: { $month: '$startDate' },
        day: { $dayOfMonth: '$startDate' },
      };
      sortStage = { '_id.year': 1, '_id.month': 1, '_id.day': 1 };
    } else if (type === 'weekly') {
      groupId = {
        year: { $isoWeekYear: '$startDate' },
        week: { $isoWeek: '$startDate' },
      };
      sortStage = { '_id.year': 1, '_id.week': 1 };
    } else {
      // monthly
      groupId = {
        year: { $year: '$startDate' },
        month: { $month: '$startDate' },
      };
      sortStage = { '_id.year': 1, '_id.month': 1 };
    }

    const pipeline = [
      {
        $match: {
          status: 'completed', // sirf completed trips
        },
      },
      {
        $group: {
          _id: groupId,
          totalTrips: { $sum: 1 },
          totalEarning: { $sum: '$totalAmount' },
        },
      },
      { $sort: sortStage },
    ];

    const raw = await Booking.aggregate(pipeline);

    const data = raw.map((row) => ({
      label: formatLabel(type, row._id),
      totalTrips: row.totalTrips,
      totalEarning: row.totalEarning,
      commission: row.totalEarning * COMMISSION_RATE,
    }));

    return res.json({ success: true, type, data });
  } catch (err) {
    console.error('getEarningsSummary error', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load earnings summary',
      error: err.message,
    });
  }
};

/**
 * GET /api/admin/earnings/trips
 * Detailed trip-wise list
 */
exports.getTripEarnings = async (req, res) => {
  try {
    const bookings = await Booking.find({ status: 'completed' })
      .populate('user', 'name')
      .populate('car', 'brand model vehicleNumber')
      .sort({ startDate: -1 });

    const data = bookings.map((b) => {
      const breakdown = b.fareBreakdown || {};

      return {
        id: b._id,
        tripId: b._id.toString().slice(-6),
        userName: b.user?.name || '-',
        carName: `${b.car?.brand || ''} ${b.car?.model || ''}`.trim(),
        carNumber: b.car?.vehicleNumber || '-',
        tripDate: b.startDate,
        totalDistanceKm: breakdown.totalDistanceKm || b.totalDistanceKm || 0,
        totalHours: breakdown.totalHours || b.totalHours || 0,

        baseFare: breakdown.baseFare || 0,
        distanceFare: breakdown.distanceFare || 0,
        timeFare: breakdown.timeFare || 0,
        extraKmFare: breakdown.extraKmFare || 0,
        taxes: breakdown.taxes || 0,
        discount: breakdown.discount || 0,
        finalFare: breakdown.finalFare || b.totalAmount || 0,

        commission: (b.totalAmount || 0) * COMMISSION_RATE,
      };
    });

    return res.json({ success: true, data });
  } catch (err) {
    console.error('getTripEarnings error', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load trip earnings',
      error: err.message,
    });
  }
};

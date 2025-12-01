// admin controller 
const User = require('../models/User');
const Car = require('../models/Car');
const Booking = require('../models/Booking');
// const User = require('../models/User');
// const Car = require('../models/Car');
// const Booking = require('../models/Booking');

exports.getDashboardStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalCars = await Car.countDocuments();
    const totalBookings = await Booking.countDocuments();
    const pendingKYCs = await User.countDocuments({ kycStatus: 'pending' });

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalCars,
        totalBookings,
        pendingKYCs
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message
    });
  }
};
exports.getAdminDashboardStats = async (req, res) => {
  try {
    const now = new Date();

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const in30Days = new Date();
    in30Days.setDate(in30Days.getDate() + 30);

    // ---- BASIC COUNTS ----
    const [totalUsers, totalCars, availableCars] = await Promise.all([
      User.countDocuments({}),
      Car.countDocuments({}),
      Car.countDocuments({ availability: true }),
    ]);

    // Cars currently on trip – distinct cars from active/confirmed bookings overlapping now
    const activeAgg = await Booking.aggregate([
      {
        $match: {
          status: { $in: ['confirmed', 'active'] },
          startDate: { $lte: now },
          endDate: { $gte: now },
        },
      },
      { $group: { _id: '$car' } },
      { $count: 'count' },
    ]);
    const onTripCars = activeAgg[0]?.count || 0;

    const maintenanceCars = Math.max(
      totalCars - availableCars - onTripCars,
      0
    );

    // ---- BOOKINGS COUNT ----
    const [bookingsToday, bookingsThisMonth, totalBookings] = await Promise.all([
      Booking.countDocuments({ createdAt: { $gte: todayStart, $lte: todayEnd } }),
      Booking.countDocuments({ createdAt: { $gte: monthStart } }),
      Booking.countDocuments({}),
    ]);

    // ---- REVENUE ----
    const paidMatchBase = {
      paymentStatus: 'paid',
      status: { $nin: ['cancelled', 'rejected'] },
    };

    const [todayRevenueAgg, monthRevenueAgg, pendingRevenueAgg] =
      await Promise.all([
        Booking.aggregate([
          { $match: { ...paidMatchBase, createdAt: { $gte: todayStart, $lte: todayEnd } } },
          { $group: { _id: null, total: { $sum: '$totalAmount' } } },
        ]),
        Booking.aggregate([
          { $match: { ...paidMatchBase, createdAt: { $gte: monthStart } } },
          { $group: { _id: null, total: { $sum: '$totalAmount' } } },
        ]),
        Booking.aggregate([
          {
            $match: {
              paymentStatus: 'pending',
              status: { $in: ['pending', 'confirmed'] },
            },
          },
          { $group: { _id: null, total: { $sum: '$totalAmount' } } },
        ]),
      ]);

    const revenueToday = todayRevenueAgg[0]?.total || 0;
    const revenueMTD = monthRevenueAgg[0]?.total || 0;
    const pendingRevenue = pendingRevenueAgg[0]?.total || 0;

    // Example: 10% commission
    const commissionMTD = Math.round(revenueMTD * 0.1);

    // ---- WEEKLY BOOKINGS (last 7 days) ----
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const weeklyAgg = await Booking.aggregate([
      {
        $match: {
          createdAt: { $gte: sevenDaysAgo, $lte: todayEnd },
        },
      },
      {
        $project: {
          dayOfWeek: { $dayOfWeek: '$createdAt' }, // 1=Sunday
        },
      },
      {
        $group: {
          _id: '$dayOfWeek',
          count: { $sum: 1 },
        },
      },
    ]);

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weeklyBookings = dayNames.map((d, i) => {
      const mongoDow = i === 6 ? 7 : i + 1; // JS 0–6, Mongo 1–7
      const found = weeklyAgg.find((x) => x._id === mongoDow);
      return { day: d, count: found ? found.count : 0 };
    });

    // ---- MONTHLY REVENUE (current year) ----
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const monthlyRevenueAgg = await Booking.aggregate([
      {
        $match: {
          ...paidMatchBase,
          createdAt: { $gte: yearStart },
        },
      },
      {
        $group: {
          _id: { $month: '$createdAt' },
          total: { $sum: '$totalAmount' },
        },
      },
      { $sort: { '_id': 1 } },
    ]);

    const monthLabels = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const monthlyRevenue = monthLabels.map((label, index) => {
      const month = index + 1;
      const found = monthlyRevenueAgg.find((x) => x._id === month);
      return { month: label, amount: found ? found.total : 0 };
    });

    // ---- CAR CATEGORY DISTRIBUTION ----
    const carCatAgg = await Car.aggregate([
      {
        $group: {
          _id: '$carType',
          count: { $sum: 1 },
        },
      },
    ]);

    const carCategoryDistribution = carCatAgg.map((c) => ({
      type: c._id,
      count: c.count,
    }));

    // ---- ALERTS ----
    const [pendingKycUsers, damageYesterdayAgg, insuranceExpiringAgg] =
      await Promise.all([
        User.countDocuments({ kycStatus: 'pending' }),

        // damage = bookings where damageCharge > 0 yesterday
        Booking.aggregate([
          {
            $match: {
              'securitySettlement.damageCharge': { $gt: 0 },
            },
          },
          {
            $match: {
              updatedAt: {
                $gte: (() => {
                  const d = new Date();
                  d.setDate(d.getDate() - 1);
                  d.setHours(0, 0, 0, 0);
                  return d;
                })(),
                $lte: (() => {
                  const d = new Date();
                  d.setDate(d.getDate() - 1);
                  d.setHours(23, 59, 59, 999);
                  return d;
                })(),
              },
            },
          },
          { $count: 'count' },
        ]),

        // NOTE: ye tab kaam karega jab tum Car.documents.insuranceExpiry field add karoge
        Car.aggregate([
          {
            $match: {
              'documents.insuranceExpiry': {
                $gte: todayStart,
                $lte: in30Days,
              },
            },
          },
          { $count: 'count' },
        ]),
      ]);

    const carsWithInsuranceExpiring = insuranceExpiringAgg[0]?.count || 0;
    const carsWithDamageYesterday = damageYesterdayAgg[0]?.count || 0;

    // ---- UPCOMING BOOKINGS (table bottom left) ----
    const upcomingBookings = await Booking.find({
      startDate: { $gte: now },
      status: { $in: ['confirmed', 'active', 'pending'] },
    })
      .populate('user', 'name')
      .populate('car', 'brand model')
      .sort({ startDate: 1 })
      .limit(5)
      .lean();

    // ---- PENDING SETTLEMENTS (finance summary) ----
    const pendingSettleAgg = await Booking.aggregate([
      {
        $match: {
          'securitySettlement.status': 'calculated',
          'securitySettlement.refundAmount': { $gt: 0 },
        },
      },
      {
        $group: {
          _id: null,
          totalRefunds: { $sum: '$securitySettlement.refundAmount' },
          count: { $sum: 1 },
        },
      },
    ]);

    const pendingSettlementsAmount = pendingSettleAgg[0]?.totalRefunds || 0;
    const pendingSettlementsCount = pendingSettleAgg[0]?.count || 0;

    // Final payload
    res.json({
      success: true,
      data: {
        cards: {
          totalUsers,
          totalCars,
          availableCars,
          onTripCars,
          maintenanceCars,
          totalBookings,
          bookingsToday,
          bookingsThisMonth,
          revenueToday,
          revenueMTD,
          pendingRevenue,
        },
        weeklyBookings,
        monthlyRevenue,
        carCategoryDistribution,
        alerts: {
          insuranceExpiringSoon: carsWithInsuranceExpiring,
          damageReportedYesterday: carsWithDamageYesterday,
          pendingKycUsers,
        },
        upcomingBookings: upcomingBookings.map((b) => ({
          id: b._id,
          bookingCode: `BKG-${String(b._id).slice(-4).toUpperCase()}`,
          userName: b.user?.name,
          carName: `${b.car?.brand || ''} ${b.car?.model || ''}`.trim(),
          pickup: b.startDate,
          drop: b.endDate,
          status: b.status,
        })),
        financeSummary: {
          commissionMTD,
          pendingSettlementsAmount,
          pendingSettlementsCount,
        },
      },
    });
  } catch (err) {
    console.error('getAdminDashboardStats error:', err);
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: err.message,
    });
  }
};
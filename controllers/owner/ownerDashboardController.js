// controllers/ownerDashboardController.js
const Booking = require('../../models/Booking');
const Car = require('../../models/Car');

const PLATFORM_COMMISSION = 0.1; // 10% admin commission

exports.getOwnerDashboard = async (req, res) => {
  try {
    const ownerId = req.user._id;

    // 1) owner ke sare cars
    const cars = await Car.find({ owner: ownerId }).select('_id brand model rating');
    const carIds = cars.map(c => c._id);

    // agar owner ke pass koi car hi nahi:
    if (!carIds.length) {
      return res.json({
        success: true,
        stats: {
          totalCars: 0,
          activeBookings: 0,
          totalEarnings: 0,
          pendingPayouts: 0,
        },
        recentBookings: [],
        charts: {
          monthlyRevenue: [],
          dailyEarnings: [],
        },
        carPerformance: [],
      });
    }

    // helper date boundaries
    const now = new Date();
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5); // last 6 months

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6); // last 7 days

    // ------ BASIC STATS ------
    const [totalCars, activeBookingsCount, totalEarningsAgg, pendingPayoutsAgg] =
      await Promise.all([
        Car.countDocuments({ owner: ownerId }),

        Booking.countDocuments({
          car: { $in: carIds },
          status: { $in: ['pending', 'confirmed', 'active'] },
        }),

        Booking.aggregate([
          {
            $match: {
              car: { $in: carIds },
              status: 'completed',
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: '$totalAmount' },
            },
          },
        ]),

        // pending payouts: completed but ownerPayoutStatus != 'paid'
        Booking.aggregate([
          {
            $match: {
              car: { $in: carIds },
              status: 'completed',
              ownerPayoutStatus: { $ne: 'paid' }, // field optional, fine if missing
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: '$totalAmount' },
            },
          },
        ]),
      ]);

    const totalEarningsRaw = totalEarningsAgg[0]?.total || 0;
    const totalEarningsOwner = totalEarningsRaw * (1 - PLATFORM_COMMISSION);

    const pendingPayoutsRaw = pendingPayoutsAgg[0]?.total || 0;
    const pendingPayoutsOwner = pendingPayoutsRaw * (1 - PLATFORM_COMMISSION);

    // ------ RECENT BOOKINGS TABLE ------
    const recentBookingsDocs = await Booking.find({
      car: { $in: carIds },
    })
      .populate('car', 'brand model')
      .populate('user', 'name')
      .sort({ createdAt: -1 })
      .limit(5);

    const recentBookings = recentBookingsDocs.map((b) => ({
      id: b._id,
      bookingCode: `#BKG${String(b._id).slice(-4).toUpperCase()}`,
      carName: b.car ? `${b.car.brand} ${b.car.model}` : '-',
      userName: b.user ? b.user.name : '-',
      date: b.startDate || b.createdAt,
      amount: b.totalAmount || 0,
      status: b.status,
    }));

    // ------ MONTHLY REVENUE (last 6 months) ------
    const monthlyAgg = await Booking.aggregate([
      {
        $match: {
          car: { $in: carIds },
          status: 'completed',
          startDate: { $gte: sixMonthsAgo },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$startDate' },
            month: { $month: '$startDate' },
          },
          total: { $sum: '$totalAmount' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

    const monthlyRevenue = monthlyAgg.map((row) => ({
      label: `${monthNames[row._id.month - 1]} ${row._id.year}`,
      total: row.total * (1 - PLATFORM_COMMISSION), // owner share
    }));

    // ------ DAILY EARNINGS (last 7 days) ------
    const dailyAgg = await Booking.aggregate([
      {
        $match: {
          car: { $in: carIds },
          status: 'completed',
          startDate: { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$startDate' },
            month: { $month: '$startDate' },
            day: { $dayOfMonth: '$startDate' },
          },
          total: { $sum: '$totalAmount' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
    ]);

    const dailyEarnings = dailyAgg.map((row) => ({
      dateLabel: `${row._id.day.toString().padStart(2, '0')}/${row._id.month
        .toString()
        .padStart(2, '0')}`,
      total: row.total * (1 - PLATFORM_COMMISSION),
    }));

    // ------ CAR PERFORMANCE TABLE ------
    const carPerfAgg = await Booking.aggregate([
      {
        $match: {
          car: { $in: carIds },
          status: 'completed',
        },
      },
      {
        $group: {
          _id: '$car',
          trips: { $sum: 1 },
          earnings: { $sum: '$totalAmount' },
        },
      },
    ]);

    const carMap = new Map();
    cars.forEach((c) => {
      carMap.set(String(c._id), c);
    });

    const carPerformance = carPerfAgg.map((row) => {
      const car = carMap.get(String(row._id));
      return {
        carId: row._id,
        carName: car ? `${car.brand} ${car.model}` : 'Unknown',
        trips: row.trips,
        earnings: row.earnings * (1 - PLATFORM_COMMISSION),
        rating: car?.rating?.average || 0,
      };
    });

    return res.json({
      success: true,
      stats: {
        totalCars,
        activeBookings: activeBookingsCount,
        totalEarnings: totalEarningsOwner,
        pendingPayouts: pendingPayoutsOwner,
      },
      recentBookings,
      charts: {
        monthlyRevenue,
        dailyEarnings,
      },
      carPerformance,
    });
  } catch (err) {
    console.error('getOwnerDashboard error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load owner dashboard',
      error: err.message,
    });
  }
};

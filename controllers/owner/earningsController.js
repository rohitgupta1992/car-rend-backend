const Ride = require('../../models/Ride');
const Car = require('../../models/Car');


// GET /api/owner/cars-for-earnings
exports.getOwnerCarsForEarnings = async (req, res) => {
  try {
    const ownerId = req.user.id;

    const cars = await Car.find({ owner: ownerId })
      .select('_id brand model vehicleNumber')
      .sort({ brand: 1, model: 1 });

    res.json({ success: true, data: cars });
  } catch (err) {
    console.error('getOwnerCarsForEarnings error', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/owner/earnings?carId=...&from=YYYY-MM-DD&to=YYYY-MM-DD
exports.getOwnerEarnings = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const { carId, from, to } = req.query;

    const filter = { owner: ownerId };

    if (carId && carId !== 'all') {
      filter.car = carId;
    }

    if (from || to) {
      filter.date = {};
      if (from) {
        filter.date.$gte = new Date(from);
      }
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const rides = await Ride.find(filter)
      .populate('car', 'brand model')
      .sort({ date: -1 });

    const rideRows = rides.map((r, idx) => ({
      rideId: `RIDE-${String(idx + 1).padStart(3, '0')}`,
      carName: `${r.car?.brand || ''} ${r.car?.model || ''}`.trim(),
      date: r.date,
      fare: r.fare,
      commission: r.commission,
      net: r.net ?? r.fare - r.commission,
    }));

    const totals = rideRows.reduce(
      (acc, r) => {
        acc.fare += r.fare;
        acc.commission += r.commission;
        acc.net += r.net;
        return acc;
      },
      { fare: 0, commission: 0, net: 0 }
    );

    res.json({
      success: true,
      data: {
        rides: rideRows,
        totals,
      },
    });
  } catch (err) {
    console.error('getOwnerEarnings error', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
// GET /api/owner/completed-earnings?carId=...&from=YYYY-MM-DD&to=YYYY-MM-DD
exports.getOwnerCompletedEarnings = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const { carId, from, to } = req.query;

    const filter = { owner: ownerId };

    // optional: filter by car
    if (carId && carId !== 'all') {
      filter.car = carId;
    }

    // optional: filter by date range
    if (from || to) {
      filter.date = {};
      if (from) filter.date.$gte = new Date(from);
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    // we consider all rides in this collection "completed"
    // status sirf payout status dikhaane ke liye hai
    const rides = await Ride.find(filter)
      .populate('car', 'brand model')
      .sort({ date: -1 });

    const rows = rides.map((r, idx) => ({
      rideId: `RIDE-${String(idx + 1).padStart(3, '0')}`,
      date: r.date,
      carName: `${r.car?.brand || ''} ${r.car?.model || ''}`.trim(),
      rideType: r.rideType || 'Local',
      fare: r.fare,
      commission: r.commission,
      net: r.net ?? r.fare - r.commission,
      status: r.status || 'Pending',
    }));

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('getOwnerCompletedEarnings error', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
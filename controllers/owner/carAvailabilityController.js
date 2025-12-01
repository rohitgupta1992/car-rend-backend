// controllers/carAvailabilityController.js
const Car = require('../../models/Car');
const mongoose = require('mongoose');

// helper: normalize date to midnight (so comparison is easy)
const normalizeDate = (d) => {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  return date;
};

const sameDay = (d1, d2) => {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
};

// ✅ Get current availability + blocked dates for one car
exports.getCarAvailability = async (req, res) => {
  try {
    const { id } = req.params;

    const car = await Car.findById(id)
      .select('availability blockedDates owner');

    if (!car) {
      return res.status(404).json({ success: false, message: 'Car not found' });
    }

    // only owner or admin
    if (car.owner.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    res.json({
      success: true,
      data: {
        availability: car.availability,
        blockedDates: car.blockedDates
      }
    });
  } catch (err) {
    console.error('getCarAvailability error', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// ✅ Block new dates
exports.blockDates = async (req, res) => {
  try {
    const { id } = req.params;
    let { dates } = req.body; // array of ISO strings or yyyy-mm-dd

    if (!Array.isArray(dates) || dates.length === 0) {
      return res.status(400).json({ success: false, message: 'No dates provided' });
    }

    dates = dates.map(normalizeDate);

    const car = await Car.findById(id);

    if (!car) {
      return res.status(404).json({ success: false, message: 'Car not found' });
    }
    if (car.owner.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const current = (car.blockedDates || []).map(normalizeDate);

    // merge without duplicates
    dates.forEach((d) => {
      const exists = current.some((cd) => sameDay(cd, d));
      if (!exists) current.push(d);
    });

    car.blockedDates = current;
    await car.save();

    res.json({
      success: true,
      message: 'Dates blocked successfully',
      data: { blockedDates: car.blockedDates }
    });
  } catch (err) {
    console.error('blockDates error', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// ✅ Unblock dates
exports.unblockDates = async (req, res) => {
  try {
    const { id } = req.params;
    let { dates } = req.body;

    if (!Array.isArray(dates) || dates.length === 0) {
      return res.status(400).json({ success: false, message: 'No dates provided' });
    }

    dates = dates.map(normalizeDate);

    const car = await Car.findById(id);

    if (!car) {
      return res.status(404).json({ success: false, message: 'Car not found' });
    }
    if (car.owner.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const remaining = (car.blockedDates || []).filter((d) => {
      const nd = normalizeDate(d);
      const toRemove = dates.some((rd) => sameDay(rd, nd));
      return !toRemove;
    });

    car.blockedDates = remaining;
    await car.save();

    res.json({
      success: true,
      message: 'Dates unblocked successfully',
      data: { blockedDates: car.blockedDates }
    });
  } catch (err) {
    console.error('unblockDates error', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// ✅ Update car active / inactive
exports.updateCarStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { availability } = req.body;

    if (typeof availability !== 'boolean') {
      return res.status(400).json({ success: false, message: 'availability must be boolean' });
    }

    const car = await Car.findById(id);
    if (!car) {
      return res.status(404).json({ success: false, message: 'Car not found' });
    }
    if (car.owner.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    car.availability = availability;
    await car.save();

    res.json({
      success: true,
      message: 'Car status updated',
      data: { availability: car.availability }
    });
  } catch (err) {
    console.error('updateCarStatus error', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

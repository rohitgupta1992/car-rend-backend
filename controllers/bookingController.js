// // booking controller 
const Booking = require('../models/Booking');
const Car = require("../models/Car");
// const { calculateFare } = require('../utils/pricing');
const razorpay = require('../config/razorpay');
const crypto = require('crypto');
const Notification = require('../models/NotificationOwner');

const calculateFare = (pricing, start, end) => {
  // TODO: apna real logic use karo
  const diffMs = Math.abs(end - start);
  const hours = Math.ceil(diffMs / (1000 * 60 * 60));
  const amount = hours * pricing.hourly;
  return { hours, amount };
};

exports.getBookings = async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate('user', 'name email phone')
      .populate('car', 'brand model images pricing');
    
    res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings
    });
  } catch (error) {
    res.status(500).json({
      // success: false,
      message: 'Server Error',
      error: error.message
    });
  }
};

// exports.createBooking = async (req, res) => {
//   try {
//     const booking = await Booking.create(req.body);
    
//     res.status(201).json({
//       success: true,
//       message: 'Booking created successfully',
//       data: booking
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: 'Server Error',
//       error: error.message
//     });
//   }
// }

// exports.createBooking = async (req, res) => {
//   try {
//     const userId = req.user.id;
//     const {
//       carId,
//       startDate,
//       endDate,
//       pickupLocation,
//       dropLocation,
//       paymentMethod = 'card', // default
//     } = req.body;

//     const car = await Car.findById(carId);
//     if (!car) {
//       return res.status(404).json({ success: false, message: 'Car not found' });
//     }

//     const start = new Date(startDate);
//     const end = new Date(endDate);

//     // check overlapping booking (tumhara pura logic yaha daal diya)
//     const overlapping = await Booking.findOne({
//       car: carId,
//       status: { $in: ['pending', 'confirmed', 'active'] },
//       $or: [
//         { startDate: { $lte: end, $gte: start } },
//         { endDate: { $gte: start, $lte: end } },
//         { startDate: { $lte: start }, endDate: { $gte: end } },
//       ],
//     });

//     if (overlapping) {
//       return res
//         .status(400)
//         .json({ success: false, message: 'Car not available in this time range' });
//     }

//     // fare calculate (hour/day logic tum apne hisaab se change kar sakte ho)
//     const fareInfo = calculateFare(car.pricing, start, end);

//     // final amount (rent + security deposit) – INR to paise
//     // const totalPayable = fareInfo.amount + car.securityDeposit;
//     // const amountInPaise = totalPayable * 100;
//     const totalPayable = fareInfo.amount + car.securityDeposit;
// const amountInPaise = totalPayable * 100;

// // Yahan short receipt banao
// const receipt = `bk_${Date.now()}`; 

//     // Razorpay order create
//     const options = {
//       amount: amountInPaise,
//       currency: 'INR',
//       receipt: receipt,
//       notes: {
//         userId,
//         carId,
//         startDate,
//         endDate,
//       },
//     };

//     const order = await razorpay.orders.create(options);

//     // DB me pending booking bana do (status pending, payment pending)
//     const booking = await Booking.create({
//       user: userId,
//       car: carId,
//       startDate: start,
//       endDate: end,
//       pickupLocation,
//       dropLocation,
//       totalAmount: totalPayable,
//       securityDeposit: car.securityDeposit,
//       paymentMethod,
//       status: 'pending',
//       paymentStatus: 'pending',
//       transactionId: order.id,   // order id store
//       razorpayOrderId: order.id, // agar field add kiya ho
//     });

//     return res.status(201).json({
//       success: true,
//       message: 'Order created, complete payment to confirm booking',
//       orderId: order.id,
//       amount: options.amount,
//       currency: options.currency,
//       key: process.env.RAZORPAY_KEY_ID,
//       bookingId: booking._id,
//       fareInfo,
//       pricing: car.pricing,
//     });
//   } catch (error) {
//     console.error('createBookingOrder error:', error);
//     return res.status(500).json({
//       success: false,
//       message: 'Server error',
//       error: error.message,
//     });
//   }
// };
exports.createBooking = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      carId,
      startDate,
      endDate,
      pickupLocation,
      dropLocation,
      paymentMethod = 'card',
    } = req.body;

    const car = await Car.findById(carId);
    if (!car) {
      return res.status(404).json({ success: false, message: 'Car not found' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    // overlap check...

    const fareInfo = calculateFare(car.pricing, start, end); // fareInfo.amount = trip rent only

    // ✅ yaha clearly break kar do
    const baseFare = fareInfo.amount;              // sirf trip rent
    const securityDeposit = car.securityDeposit;   // deposit
    const totalPayable = baseFare + securityDeposit; // trip + deposit

    const amountInPaise = totalPayable * 100;
    const receipt = `bk_${Date.now()}`;

    const options = {
      amount: amountInPaise,
      currency: 'INR',
      receipt,
      notes: {
        userId,
        carId,
        startDate,
        endDate,
        paymentMethod,
      },
    };

    const order = await razorpay.orders.create(options);

    const booking = await Booking.create({
      user: userId,
      car: carId,
      startDate: start,
      endDate: end,
      pickupLocation,
      dropLocation,
      totalAmount: totalPayable,        // ✅ DB me bhi total (trip + deposit)
      securityDeposit: securityDeposit, // ✅ already hai, but explicit
      paymentMethod,
      status: 'pending',
      paymentStatus: 'pending',
      transactionId: order.id,
      razorpayOrderId: order.id,
    });

    return res.status(201).json({
      success: true,
      message: 'Order created, complete payment to confirm booking',
      bookingId: booking._id,
      orderId: order.id,
      amount: options.amount,         // paise (trip + deposit)
      currency: options.currency,
      key: process.env.RAZORPAY_KEY_ID,

      // extra info UI ke liye:
      baseFare,                       // sirf trip
      securityDeposit,
      totalPayable,
      fareInfo,
      pricing: car.pricing,
    });
  } catch (error) {
    console.error('createBookingOrder error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};

/**
 * STEP 2: Verify Razorpay signature & confirm booking
 * route: POST /api/bookings/verify-payment
 * body: { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId }
 */
exports.verifyBookingPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId } =
      req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res
        .status(400)
        .json({ success: false, message: 'Payment details missing' });
    }

    // Signature verify
    const hmac = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET);
    hmac.update(razorpay_order_id + '|' + razorpay_payment_id);
    const generatedSignature = hmac.digest('hex');

    if (generatedSignature !== razorpay_signature) {
      // payment fake ya tampered
      if (bookingId) {
        await Booking.findByIdAndUpdate(bookingId, {
          paymentStatus: 'failed',
          status: 'cancelled',
        });
      }
      return res.status(400).json({ success: false, message: 'Invalid signature' });
    }

    // Signature sahi hai -> booking confirm karo
    const booking = await Booking.findOneAndUpdate(
      { _id: bookingId, transactionId: razorpay_order_id },
      {
        paymentStatus: 'paid',
        status: 'pending',
        transactionId: razorpay_payment_id,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
      },
      { new: true }
    ).populate('car user');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found for this payment',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Payment verified & booking confirmed',
      booking,
    });
  } catch (error) {
    console.error('verifyBookingPayment error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};

// GET /api/bookings/owner
// Only car_owner & admin
exports.getOwnerBookings = async (req, res) => {
  try {
    let bookings;

    if (req.user.role === "car_owner") {
      // owner ke saare cars find karo
      const ownerCars = await Car.find({ owner: req.user._id }).select("_id");
      const carIds = ownerCars.map((c) => c._id);

      bookings = await Booking.find({ car: { $in: carIds } })
        .populate("car", "brand model vehicleNumber")
        .populate("user", "name")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "admin") {
      bookings = await Booking.find({})
        .populate("car", "brand model vehicleNumber")
        .populate("user", "name")
        .sort({ createdAt: -1 });
    } else {
      return res
        .status(403)
        .json({ message: "Only car owner or admin can view bookings" });
    }

    res.json({ success: true, bookings });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/bookings/:id/status
// body: { status, cancellationReason? }
exports.updateBookingStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, cancellationReason } = req.body;

    const allowedStatuses = [
      "pending",
      "confirmed",
      "active",
      "completed",
      "cancelled",
      "rejected",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    let booking = await Booking.findById(id);

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    // 🔐 Authorization
    const isOwner =
      req.user.role === "car_owner" &&
      String(booking.car?.owner) === String(req.user._id);
    const isAdmin = req.user.role === "admin";
    const isSameUser = String(booking.user) === String(req.user._id);

    // sirf admin / car_owner / khud user hi status change kar sake
    if (!isOwner && !isAdmin && !isSameUser) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this booking",
      });
    }

    booking.status = status;
    if (cancellationReason) {
      booking.cancellationReason = cancellationReason;
    }

    await booking.save();

    // ✅ dobara find + populate (no chaining on Promise)
    booking = await Booking.findById(id)
      .populate("car", "brand model vehicleNumber")
      .populate("user", "name");

    return res.json({ success: true, booking });
  } catch (err) {
    console.error("updateBookingStatus error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// helper: ensure owner/admin + owner owns booking car
async function canModifyBooking(req, bookingId) {
  const booking = await Booking.findById(bookingId).populate("car", "owner");
  if (!booking) return { ok: false, reason: "Booking not found" };

  if (req.user.role === "car_owner") {
    if (String(booking.car.owner) !== String(req.user._id)) {
      return { ok: false, reason: "Not authorized for this booking" };
    }
  }
  // admin allowed
  return { ok: true, booking };
}

// PATCH /api/bookings/:id/handover
// exports.completeHandover = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { odometerReading } = req.body;

//     const { ok, reason, booking } = await canModifyBooking(req, id);
//     if (!ok) return res.status(403).json({ message: reason });

//     const photos = (req.files || []).map((f) => ({
//       filename: f.filename,
//       path: f.path,
//     }));

//     booking.handover = {
//       odometerReading: odometerReading ? Number(odometerReading) : undefined,
//       photos,
//       completedAt: new Date(),
//     };

//     // status: confirmed -> active (ongoing)
//     if (booking.status === "confirmed" || booking.status === "pending") {
//       booking.status = "active";
//     }

//     await booking.save();
//     await booking.populate("user", "name").populate("car", "brand model vehicleNumber");

//     res.json({ success: true, booking });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: "Server error in handover" });
//   }
// };
exports.completeHandover = async (req, res) => {
  try {
    const { id } = req.params;
    const { odometerReading } = req.body;

    const booking = await Booking.findById(id)
      .populate("car", "owner brand model vehicleNumber")
      .populate("user", "name");

    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    // car_owner can update only their own car's bookings
    if (
      req.user.role === "car_owner" &&
      String(booking.car.owner) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: "Not authorized for this booking" });
    }

    const photos = (req.files || []).map((f) => ({
      filename: f.filename,
      path: f.path,
    }));

    booking.handover = {
      odometerReading: odometerReading ? Number(odometerReading) : undefined,
      photos,
      completedAt: new Date(),
    };

    // Move status to active (ongoing) if it was pending/confirmed
    if (["pending", "confirmed"].includes(booking.status)) {
      booking.status = "active";
    }

    await booking.save();

    res.json({ success: true, booking });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error in handover" });
  }
};

// PATCH /api/bookings/:id/return
exports.completeReturn = async (req, res) => {
  try {
    const { id } = req.params;
    const { finalOdometerReading } = req.body;

    const { ok, reason, booking } = await canModifyBooking(req, id);
    if (!ok) return res.status(403).json({ message: reason });

    const photos = (req.files || []).map((f) => ({
      filename: f.filename,
      path: f.path,
    }));

    booking.returnDetails = {
      finalOdometerReading: finalOdometerReading
        ? Number(finalOdometerReading)
        : undefined,
      photos,
      completedAt: new Date(),
    };

    // status: active -> completed
    if (booking.status === "active") {
      booking.status = "completed";
    }

    await booking.save();
    await booking.populate("user", "name").populate("car", "brand model vehicleNumber");

    res.json({ success: true, booking });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error in return" });
  }
};


// retur car 

// helper: check booking + owner
async function getAuthorizedBooking(req, id) {
  const booking = await Booking.findById(id)
    .populate("car", "owner brand model vehicleNumber")
    .populate("user", "name");

  if (!booking) return { ok: false, message: "Booking not found" };

  if (
    req.user.role === "car_owner" &&
    String(booking.car.owner) !== String(req.user._id)
  ) {
    return { ok: false, message: "Not authorized for this booking" };
  }

  return { ok: true, booking };
}

// PATCH /api/bookings/:id/return
exports.completeReturn = async (req, res) => {
  try {
    const { id } = req.params;
    const { finalOdometerReading } = req.body;

    const { ok, message, booking } = await getAuthorizedBooking(req, id);
    if (!ok) return res.status(403).json({ message });

    const photos = (req.files || []).map((f) => ({
      filename: f.filename,
      path: f.path,
    }));

    booking.returnDetails = {
      finalOdometerReading: finalOdometerReading
        ? Number(finalOdometerReading)
        : undefined,
      photos,
      completedAt: new Date(),
    };

    // active → completed
    if (booking.status === "active") booking.status = "completed";

    await booking.save();

    res.json({ success: true, booking });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error in return" });
  }
};

// controllers/bookingController.js (add)
exports.trackBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;

    const booking = await Booking.findById(bookingId)
      .populate('car', 'location brand model vehicleNumber')
      .populate('user', 'name');

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    // Optional: auth check (user can see only their booking)
    // if (String(booking.user._id) !== req.user.id && req.user.role !== 'admin') ...

    res.json({
      bookingId: booking._id,
      status: booking.status,
      car: {
        id: booking.car._id,
        brand: booking.car.brand,
        model: booking.car.model,
        vehicleNumber: booking.car.vehicleNumber,
        location: booking.car.location, // current location
      },
      lastUpdatedAt: booking.car.updatedAt,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

exports.returnCarAndCalculateSettlement = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const {
      finalOdometerReading,
      fuelLevel,
      remarks,
      damageCharge = 0,
      fuelCharge = 0,
      lateReturnCharge = 0,
      extraKmCharge = 0,
      otherCharge = 0,
    } = req.body;

    // (optional) photos from multer: req.files['returnPhotos']
    const photos = (req.files || []).map((file) => ({
      filename: file.filename,
      path: file.path,
    }));

    const booking = await Booking.findById(bookingId).populate('car');
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // Only admin OR car owner of this car can settle
    if (
      req.user.role !== 'admin' &&
      !(req.user.role === 'car_owner' && booking.car.owner.toString() === req.user.id)
    ) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    if (booking.status !== 'active' && booking.status !== 'confirmed') {
      return res.status(400).json({
        success: false,
        message: 'Only active/confirmed bookings can be returned',
      });
    }

    const totalDeductions =
      Number(damageCharge) +
      Number(fuelCharge) +
      Number(lateReturnCharge) +
      Number(extraKmCharge) +
      Number(otherCharge);

    let refundAmount = booking.securityDeposit - totalDeductions;
    if (refundAmount < 0) refundAmount = 0;

    booking.returnDetails = {
      finalOdometerReading,
      fuelLevel,
      remarks,
      photos,
      completedAt: new Date(),
    };

    booking.securitySettlement = {
      totalDeductions,
      damageCharge,
      fuelCharge,
      lateReturnCharge,
      extraKmCharge,
      otherCharge,
      refundAmount,
      status: refundAmount === 0 ? 'forfeited' : 'calculated',
      notes: remarks,
    };

    booking.status = 'completed';

    // Make car available again
    booking.car.availability = true;
    await booking.car.save();
    await booking.save();

    res.json({
      success: true,
      message: 'Return details saved, settlement calculated',
      data: booking,
    });
  } catch (err) {
    console.error('returnCar error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

// POST /api/bookings/:id/refund-security
// Only admin/car_owner can trigger actual Razorpay refund
exports.refundSecurityDeposit = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (
      req.user.role !== 'admin' &&
      req.user.role !== 'car_owner'
    ) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    if (!booking.razorpayPaymentId) {
      return res.status(400).json({
        success: false,
        message: 'No Razorpay payment found for this booking',
      });
    }

    if (!booking.securitySettlement || booking.securitySettlement.status === 'refunded') {
      return res.status(400).json({
        success: false,
        message: 'Security deposit already refunded or not calculated',
      });
    }

    const refundAmount = booking.securitySettlement.refundAmount;
    if (refundAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'No refundable amount. All deposit used in deductions.',
      });
    }

    // Create refund in Razorpay (amount in paise)
    const refund = await razorpay.payments.refund(booking.razorpayPaymentId, {
      amount: Math.round(refundAmount * 100),
      notes: {
        bookingId: booking._id.toString(),
        type: 'Security Deposit Refund',
      },
    });

    booking.securitySettlement.status = 'refunded';
    booking.securitySettlement.refundedAt = new Date();
    // Optionally you can set paymentStatus = 'refunded' only for deposit logic
    await booking.save();

    res.json({
      success: true,
      message: 'Security deposit refunded successfully',
      refund,
      data: booking,
    });
  } catch (err) {
    console.error('refundSecurityDeposit error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

exports.getBookingById = async (req, res) => {
  try {
    const bookingId = req.params.id;

    const booking = await Booking.findById({_id: bookingId})
      .populate('car')
      .populate('user');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // Optional: sirf wahi user ya admin / owner dekh sake
    // if (req.user.role !== 'admin' && booking.user._id.toString() !== req.user.id) {
    //   return res.status(403).json({ success: false, message: 'Not authorized' });
    // }

    return res.status(200).json({
      success: true,
      data: booking,
    });
  } catch (error) {
    console.error('getBookingById error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};

exports.getAllBookingsByUser = async (req, res) => {
  try {
    const userId = req.user.id; // coming from auth middleware
    const { status } = req.query; // optional filter

    let filter = { user: userId };

    if (status) {
      filter.status = status;
    }

    const bookings = await Booking.find(filter)
      .populate("car", "brand model vehicleNumber pricing images")  // car details
      .populate("user", "name email phone")                        // user details
      .sort({ createdAt: -1 }); // latest first

    return res.status(200).json({
      success: true,
      count: bookings.length,
      bookings
    });

  } catch (err) {
    console.error("Error fetching bookings:", err);
    return res.status(500).json({
      success: false,
      message: "Server Error"
    });
  }
};


// CANCEL BOOKING + REFUND (if paid)
// POST /api/bookings/:id/cancel
exports.cancelBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const { reason } = req.body; // optional message from user / owner

    let booking = await Booking.findById(bookingId).populate('car');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // 🔐 AUTH:
    // - user -> sirf apni booking cancel
    // - car_owner -> sirf apne car ki booking cancel
    // - admin -> sab cancel kar sakta hai
    const isUser = req.user.role === 'user' && String(booking.user) === String(req.user.id);
    const isOwner =
      req.user.role === 'car_owner' &&
      booking.car &&
      String(booking.car.owner) === String(req.user.id);
    const isAdmin = req.user.role === 'admin';

    if (!isUser && !isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this booking',
      });
    }

    // ✅ Sirf pending / confirmed cancel honge
    if (!['pending', 'confirmed'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: 'Only pending/confirmed bookings can be cancelled',
      });
    }

    // --------- REFUND LOGIC ----------
    let refund = null;
    let refundAmount = 0;
    let cancellationFee = 0;

    // Example: agar startDate se 24h se kam time bacha hai -> 10% fee
    const now = new Date();
    const diffMs = booking.startDate - now;
    const diffHours = diffMs / (1000 * 60 * 60);

    if (diffHours <= 24 && diffHours > 0) {
      // 10% cancellation fee (tum apna rule laga sakte ho)
      cancellationFee = Math.round(booking.totalAmount * 0.1);
    }

    // Agar payment ho chuka hai -> Razorpay refund
    if (booking.paymentStatus === 'paid' && booking.razorpayPaymentId) {
      refundAmount = booking.totalAmount - cancellationFee;
      if (refundAmount < 0) refundAmount = 0;

      if (refundAmount > 0) {
        refund = await razorpay.payments.refund(booking.razorpayPaymentId, {
          amount: Math.round(refundAmount * 100), // paise
          notes: {
            bookingId: booking._id.toString(),
            type: 'Booking Cancellation Refund',
          },
        });

        booking.paymentStatus = 'refunded';
      }
    }

    // --------- UPDATE BOOKING + CAR ----------
    booking.status = 'cancelled';
    booking.cancellationReason = reason || 'Cancelled by user/owner/admin';

    // optional: store settlement info on cancel bhi
    booking.securitySettlement = {
      totalDeductions: cancellationFee,
      damageCharge: 0,
      fuelCharge: 0,
      lateReturnCharge: 0,
      extraKmCharge: 0,
      otherCharge: cancellationFee,
      refundAmount: refundAmount,
      status: refundAmount === 0 ? 'forfeited' : 'refunded',
      notes: reason || 'Booking cancelled before trip start',
      refundedAt: refundAmount > 0 ? new Date() : undefined,
    };

    // Car ko wapas available karo
    if (booking.car) {
      booking.car.availability = true;
      await booking.car.save();
    }

    await booking.save();

    return res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully',
      data: booking,
      refund, // Razorpay ka refund object (agar hua ho toh)
    });
  } catch (err) {
    console.error('cancelBooking error', err);
    return res.status(500).json({
      success: false,
      message: 'Server error while cancelling booking',
      error: err.message,
    });
  }
};


// exports.refundSecurityDeposit = async (req, res) => {
//   // ...
//   const refundAmount = booking.securitySettlement.refundAmount;
//   if (refundAmount <= 0) {
//     return res.status(400).json({
//       success: false,
//       message: 'No refundable amount. All deposit used in deductions.',
//     });
//   }

//   const refund = await razorpay.payments.refund(booking.razorpayPaymentId, {
//     amount: Math.round(refundAmount * 100),
//     notes: {
//       bookingId: booking._id.toString(),
//       type: 'Security Deposit Refund',
//     },
//   });

//   booking.securitySettlement.status = 'refunded';
//   booking.securitySettlement.refundedAt = new Date();
//   await booking.save();
// };
// PATCH /api/bookings/:id/admin-confirm
// Only admin: pending -> confirmed, notify car owner
exports.adminConfirmBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;

    // 🔐 Only admin allowed
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admin can confirm bookings',
      });
    }

    // Booking with car & owner populate
    let booking = await Booking.findById(bookingId)
      .populate('car', 'owner brand model vehicleNumber')
      .populate('user', 'name email');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // Sirf pending wale confirm honge
    if (booking.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Only pending bookings can be confirmed. Current status: ${booking.status}`,
      });
    }

    // Status update
    booking.status = 'confirmed';
    await booking.save();

    // Car owner ko notification bhejo (agar owner set hai)
    if (booking.car && booking.car.owner) {
      const ownerId = booking.car.owner;

      const notifTitle = 'New Booking Confirmed';
      const notifMessage = `A booking for ${booking.car.brand} ${booking.car.model} (${booking.car.vehicleNumber}) has been confirmed.`;

      const notification = await Notification.create({
        recipient: ownerId,
        title: notifTitle,
        message: notifMessage,
        type: 'booking_confirmed',
        data: {
          bookingId: booking._id,
          userId: booking.user._id,
          userName: booking.user.name,
          carId: booking.car._id,
        },
      });

      // Socket realtime event (agar owner connected hai)
      if (userSockets && io) {
        const sockId = userSockets.get(String(ownerId));
        if (sockId) {
          io.to(sockId).emit('new_notification', {
            notificationId: notification._id,
            title: notification.title,
            message: notification.message,
            data: notification.data,
            createdAt: notification.createdAt,
          });
        }
      }
    }

    // Response
    booking = await Booking.findById(bookingId)
      .populate('car', 'brand model vehicleNumber owner')
      .populate('user', 'name email');

    return res.status(200).json({
      success: true,
      message: 'Booking confirmed successfully',
      booking,
    });
  } catch (err) {
    console.error('adminConfirmBooking error', err);
    return res.status(500).json({
      success: false,
      message: 'Server error while confirming booking',
      error: err.message,
    });
  }
};

exports.adminRejectBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const { reason } = req.body; // optional reason

    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admin can reject bookings',
      });
    }

    let booking = await Booking.findById(bookingId)
      .populate('car', 'owner brand model vehicleNumber')
      .populate('user', 'name email');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // sirf pending / confirmed ko reject karna (tum chaaho to sirf pending bhi rakh sakte ho)
    if (!['pending', 'confirmed'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: `Only pending/confirmed bookings can be rejected. Current status: ${booking.status}`,
      });
    }

    booking.status = 'rejected';
    booking.cancellationReason = reason || 'Booking rejected by admin';

    // optional: agar payment tha to tum yahan refund logic add kar sakte ho

    await booking.save();

    // notification car_owner ko (agar chaho to user ko bhi)
    if (booking.car && booking.car.owner) {
      const ownerId = booking.car.owner;

      const notifTitle = 'Booking Rejected';
      const notifMessage = `A booking for ${booking.car.brand} ${booking.car.model} (${booking.car.vehicleNumber}) has been rejected by admin.`;

      const notification = await Notification.create({
        recipient: ownerId,
        title: notifTitle,
        message: notifMessage,
        type: 'booking_rejected',
        data: {
          bookingId: booking._id,
          userId: booking.user._id,
          userName: booking.user.name,
          carId: booking.car._id,
        },
      });

      if (userSockets && io) {
        const sockId = userSockets.get(String(ownerId));
        if (sockId) {
          io.to(sockId).emit('new_notification', {
            notificationId: notification._id,
            title: notification.title,
            message: notification.message,
            data: notification.data,
            createdAt: notification.createdAt,
          });
        }
      }
    }

    booking = await Booking.findById(bookingId)
      .populate('car', 'brand model vehicleNumber owner')
      .populate('user', 'name email');

    return res.status(200).json({
      success: true,
      message: 'Booking rejected successfully',
      booking,
    });
  } catch (err) {
    console.error('adminRejectBooking error', err);
    return res.status(500).json({
      success: false,
      message: 'Server error while rejecting booking',
      error: err.message,
    });
  }
};
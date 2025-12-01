// bookings routes 
const express = require('express');
const { getBookings, createBooking ,getOwnerBookings,
  updateBookingStatus,completeHandover,
  completeReturn,

  trackBooking,verifyBookingPayment,getBookingById,getAllBookingsByUser,
  returnCarAndCalculateSettlement,
  refundSecurityDeposit,adminConfirmBooking} = require('../controllers/bookingController');
const { protect,authorize } = require('../middleware/auth');
const upload = require('../middleware/uploadnew');
const router = express.Router();


router.use(protect);

router.route('/')
  .get(authorize("admin"),getBookings)
  .post(createBooking);
// const { protect, authorize } = require("../middleware/auth");

// sabse pehle token check
// router.use(protect);

// only car_owner/admin
router.get("/owner", authorize("car_owner", "admin"), getOwnerBookings);
router.patch("/:id/status", authorize("car_owner", "admin"), updateBookingStatus);
// only car_owner or admin
router.patch(
  "/:id/handover",
  authorize("car_owner", "admin"),
  upload.array("photos", 10),
  completeHandover
);

router.patch(
  "/:id/return",
  authorize("car_owner", "admin"),
  upload.array("photos", 10),
  completeReturn
);
// only car_owner / admin
router.patch(
  "/:id/return",
  protect,
  authorize("car_owner", "admin"),
  upload.array("photos", 10),
  completeReturn
);

// GET /api/bookings/:id/track
router.get('/:id/track', protect, trackBooking);
// payment verification
router.post('/verify-payment', protect, verifyBookingPayment);
router.get("/user", protect, getAllBookingsByUser);
router.get('/:id/track', protect, trackBooking);
router.patch('/:id/handover', protect, completeHandover);
router.patch('/:id/return-settlement', protect, returnCarAndCalculateSettlement);
router.post('/:id/refund-security', protect, refundSecurityDeposit);
router.patch('/:id/status', protect, updateBookingStatus);
router.get("/:id", protect, getBookingById);
router.patch(
  '/:id/admin-confirm',
  protect,authorize("admin"), // ye req.user set karega
  adminConfirmBooking
);




module.exports = router;
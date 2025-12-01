// admin routes 
const express = require('express');
const { getDashboardStats ,getAdminDashboardStats} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');
const { verifyCar } = require('../controllers/carController');
// const { getNotifications, markNotificationRead } = require('../controllers/owner/adminNotifController');
const {  getNotifications,
  getNotification,
  markAsRead,
  markAllRead,
  getOwnerRequestById } = require('../controllers/owner/adminNotifController');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/dashboard', getDashboardStats);
router.get('/admin-dashboard', getAdminDashboardStats);
router.put('/:id/verify', verifyCar);
router.get('/notifications', protect, authorize('admin'), getNotifications);
router.get('/notifications/:id', protect, authorize('admin'), getNotification);
// router.put('/notifications/:id/read', protect, authorize('admin'), markNotificationRead);
router.put('/notifications/:id/read', protect, authorize('admin'), markAsRead);
router.get('/', protect, authorize('admin'), getNotifications);
// router.get('/:id', protect, authorize('admin'), getNotification);
router.put('/:id/mark-read', protect, authorize('admin'), markAsRead);
router.put('/mark-all-read', protect, authorize('admin'), markAllRead);

// fetch owner request detail (used by frontend)
router.get('/owner-request/:requestId', protect, authorize('admin'), getOwnerRequestById);
module.exports = router;
// const Notification = require('../../models/Notification');
// const OwnerRequest = require('../../models/OwnerRequest');

// exports.getNotifications = async (req, res) => {
//   try {
//     const notifications = await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 });
//     res.json(notifications);
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// exports.markNotificationRead = async (req, res) => {
//   try {
//     const notif = await Notification.findOneAndUpdate(
//       { _id: req.params.id, recipient: req.user._id },
//       { isRead: true },
//       { new: true }
//     );
//     if (!notif) return res.status(404).json({ message: 'Notification not found' });
//     res.json({ success: true, notif });
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };
// controllers/notificationController.js
const Notification = require('../../models/Notification');
const OwnerRequest = require('../../models/OwnerRequest');
// get notifications for current user (admin)
// const getNotifications = async (req, res) => {
//   try {
//     const userId = req.user._id; // assumes protect middleware sets req.user
//     const notifications = await Notification.find({ recipient: userId })
//       .sort({ createdAt: -1 })
//       .limit(100); // add pagination later if needed
//     return res.json({ success: true, notifications });
//   } catch (err) {
//     console.error('getNotifications error:', err);
//     return res.status(500).json({ success: false, message: 'Server error' });
//   }
// };
const getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 });
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// optional single notification fetch
const getNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const n = await Notification.findById(id);
    if (!n) return res.status(404).json({ success: false, message: 'Notification not found' });
    return res.json({ success: true, notification: n });
  } catch (err) {
    console.error('getNotification error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// mark notification read
const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    await Notification.findByIdAndUpdate(id, { read: true });
    return res.json({ success: true });
  } catch (err) {
    console.error('markAsRead error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const markAllRead = async (req, res) => {
  try {
    const userId = req.user._id;
    await Notification.updateMany({ recipient: userId, read: false }, { read: true });
    return res.json({ success: true });
  } catch (err) {
    console.error('markAllRead', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// fetch owner request detail (used by front-end view request page)
const getOwnerRequestById = async (req, res) => {
  try {
    const { requestId } = req.params;
    const request = await OwnerRequest.findById(requestId);
    if (!request) return res.status(404).json({ success: false, message: 'Owner request not found' });
    return res.json({ success: true, request });
  } catch (err) {
    console.error('getOwnerRequestById', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getNotifications,
  getNotification,
  markAsRead,
  markAllRead,
  getOwnerRequestById
};

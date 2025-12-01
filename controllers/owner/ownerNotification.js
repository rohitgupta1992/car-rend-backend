

const Notification = require('../../models/NotificationOwner');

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

module.exports = {
  getNotifications,
  getNotification,
  markAsRead,
  markAllRead,
};

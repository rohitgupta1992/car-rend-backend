const mongoose = require('mongoose');

const notificationSchemaOwner = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // admin userId
  title: { type: String, required: true },
  message: { type: String, required: true },
  data: { type: Object, default: {} }, // optional payload (e.g. requestId, url)
  isRead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('NotificationOwner', notificationSchemaOwner);
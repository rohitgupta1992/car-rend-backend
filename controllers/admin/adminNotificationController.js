const NotificationTemplate = require('../models/NotificationTemplate');
const Notification = require('../models/Notification'); // tumhara existing model
const User = require('../models/User');
// const transporter = require('../utils/sendEmail') ... (agar already hai)

exports.createTemplate = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admin allowed' });
    }

    const payload = {
      ...req.body,
      createdBy: req.user._id,
    };

    const template = await NotificationTemplate.create(payload);

    res.status(201).json({
      success: true,
      message: 'Template created',
      data: template,
    });
  } catch (err) {
    console.error('createTemplate error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

exports.updateTemplate = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admin allowed' });
    }

    const template = await NotificationTemplate.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found' });
    }

    res.json({ success: true, message: 'Template updated', data: template });
  } catch (err) {
    console.error('updateTemplate error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

exports.getTemplates = async (req, res) => {
  try {
    const { type } = req.query;

    const filter = {};
    if (type) filter.type = type;

    const templates = await NotificationTemplate.find(filter).sort({ createdAt: -1 });

    res.json({ success: true, data: templates });
  } catch (err) {
    console.error('getTemplates error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

exports.getTemplateById = async (req, res) => {
  try {
    const template = await NotificationTemplate.findById(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found' });
    }
    res.json({ success: true, data: template });
  } catch (err) {
    console.error('getTemplateById error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

// Test notification/email to single device/email
exports.sendTestNotification = async (req, res) => {
  try {
    const { testEmail, testUserId } = req.body;
    const template = await NotificationTemplate.findById(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found' });
    }

    // Yahan tum apna actual FCM / email provider use karo.
    // Abhi ke liye sirf Notification document create kar rahe hain.

    const recipientId = testUserId || req.user._id;

    await Notification.create({
      recipient: recipientId,
      title: template.type === 'email' ? template.subject : template.title,
      message: template.type === 'email' ? template.bodyHtml : template.message,
      data: { test: true, templateId: template._id },
    });

    // agar email bhejna ho:
    // if (testEmail && template.type === 'email') {
    //   await transporter.sendMail({...});
    // }

    res.json({ success: true, message: 'Test notification queued' });
  } catch (err) {
    console.error('sendTestNotification error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

// Actual campaign send (bulk)
exports.sendCampaign = async (req, res) => {
  try {
    const { audience } = req.body; // optional override
    const template = await NotificationTemplate.findById(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found' });
    }

    const targetAudience = audience || template.targetAudience;

    let userFilter = {};
    if (targetAudience === 'subscribers') {
      userFilter.role = 'user';
    } else if (targetAudience === 'car_owners') {
      userFilter.role = 'car_owner';
    }
    // all_users = empty filter

    const users = await User.find(userFilter).select('_id email name');
    const notificationsToCreate = users.map((u) => ({
      recipient: u._id,
      title: template.type === 'email' ? template.subject : template.title,
      message: template.type === 'email' ? template.bodyHtml : template.message,
      data: { templateId: template._id },
    }));

    if (notificationsToCreate.length) {
      await Notification.insertMany(notificationsToCreate);
    }

    // NOTE: yahan tum parallel me actual push/email provider call karoge

    res.json({
      success: true,
      message: `Campaign queued for ${users.length} users`,
      count: users.length,
    });
  } catch (err) {
    console.error('sendCampaign error', err);
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

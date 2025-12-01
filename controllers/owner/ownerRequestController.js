const OwnerRequest = require('../../models/OwnerRequest');
const User = require('../../models/User');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const Notification = require('../../models/Notification');
const sendEmail = require('../../utils/ownerApproveMail.js');

// import io & userSockets (adjust path to your server export)
const { io, userSockets } = require('../../server.js'); // or wherever you export it


const submitOwnerRequest = async (req, res) => {
  try {
    const { name, email, phone, city, queries } = req.body;

    const existingRequest = await OwnerRequest.findOne({ email });
    if (existingRequest) {
      return res.status(400).json({ message: 'An owner request with this email already exists.' });
    }
    const newRequest = new OwnerRequest({
      name,
      email,
      phone,
      city,
      queries ,
      status: 'pending'
    });
    await newRequest.save();
    // -------- Create DB Notifications for all admins --------
    const admins = await User.find({ role: 'admin' }).select('_id email name');

    const notifTitle = 'New Partner/Owner Request';
    const notifMessage = `${name} (${email}) submitted a Partner/Owner request for ${city}.`;

    const createdNotifications = [];

    for (const admin of admins) {
      const notif = await Notification.create({
        recipient: admin._id,
        title: notifTitle,
        message: notifMessage,
        data: { requestId: newRequest._id, type: 'owner_request', requesterName: name, requesterEmail: email }
      });
      createdNotifications.push(notif);

      // Emit realtime event to admin if socket connected
      const sockId = userSockets.get(String(admin._id));
      if (sockId && io.to) {
        io.to(sockId).emit('new_notification', {
          notificationId: notif._id,
          title: notifTitle,
          message: notifMessage,
          data: { requestId: newRequest._id }
        });
      }
    }
    
    res.status(201).json({ message: 'Owner request submitted successfully.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error. Please try again later.' });
  }
};
// approve owner request
const approveOwnerRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const request = await OwnerRequest.findById(requestId);
    if (!request) {
      return res.status(404).json({ message: 'Owner request not found.' });
    }

    // Prevent duplicate user by email or phone
    const existingByEmail = await User.findOne({ email: request.email });
    const existingByPhone = await User.findOne({ phone: request.phone });

    if (existingByEmail || existingByPhone) {
      // Optionally delete request or mark rejected — here we return error
      return res.status(400).json({ message: 'A user with this email or phone already exists.' });
    }

    // Generate a secure random password (8 chars - hex + base64 mixed)
    const generatedPassword = crypto.randomBytes(6).toString('base64').replace(/\W/g, 'A').slice(0, 10);
    // Create new Owner user (userSchema pre-save will hash password)
    const newOwner = new User({
      name: request.name,
      email: request.email,
      phone: request.phone,
      role: 'car_owner',
      isVerified: true,
      password: generatedPassword,
      kycStatus: 'verified'
    });

    await newOwner.save();

    // Send email to newly created owner with portal link & password
    try {
      const portalUrl = process.env.OWNER_PORTAL_URL || process.env.FRONTEND_OWNER_PORTAL_URL || 'http://localhost:3000/owner/login';
      const html = `
        <p>Hi ${request.name},</p>
        <p>Your owner account has been approved. You can login to the Owner Portal using the following credentials:</p>
        <ul>
          <li><b>Email:</b> ${request.email}</li>
          <li><b>Password:</b> ${generatedPassword}</li>
        </ul>
        <p>Please change your password after logging in.</p>
        <p><a href="${portalUrl}">Open Owner Portal</a></p>
        <p>Regards,<br/>Admin Team</p>
      `;
      // await sendEmail({
      //   to: request.email,
      //   subject: 'Your Owner Account Has Been Approved',
      //   html
      // });
       const info = await sendEmail({
    to: request.email,
    subject: 'Your Owner Account Has Been Approved',
    html
  });
      console.log('Owner approval email info:', info && info.messageId ? info.messageId : info);
    } catch (mailErr) {
      console.error('Owner approval email send error:', mailErr);
      // Not failing the whole flow for email errors
    }

    // Notify all admins about approval (optional)
    // const admins = await User.find({ role: 'admin' }).select('_id email name');
    // const notifTitle = 'Owner Request Approved';
    // const notifMessage = `${request.name} (${request.email}) has been approved as a car owner.`;

    // for (const admin of admins) {
    //   const notif = await Notification.create({
    //     recipient: admin._id,
    //     title: notifTitle,
    //     message: notifMessage,
    //     data: { userId: newOwner._id, type: 'owner_approved' }
    //   });
    //   emitToUser(admin._id, 'new_notification', {
    //     notificationId: notif._id,
    //     title: notifTitle,
    //     message: notifMessage,
    //     data: { userId: newOwner._id }
    //   });
    // }

    // // Optionally, create notification for the new owner
    // const ownerNotif = await Notification.create({
    //   recipient: newOwner._id,
    //   title: 'Welcome to Owner Portal',
    //   message: 'Your account was approved. You can login to the owner portal now.',
    //   data: { type: 'welcome_owner' }
    // });
    // emitToUser(newOwner._id, 'new_notification', {
    //   notificationId: ownerNotif._id,
    //   title: ownerNotif.title,
    //   message: ownerNotif.message,
    //   data: ownerNotif.data
    // });

    // Delete the owner request record
    await OwnerRequest.findByIdAndDelete(requestId);
    await deleteRequestNotifications(requestId);

    res.status(200).json({ message: 'Owner request approved and owner account created.' });
  } catch (error) {
    console.error('approveOwnerRequest error:', error);
    res.status(500).json({ message: 'Server error. Please try again later.' });
  }
};
// reject owner request
const rejectOwnerRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const request = await OwnerRequest.findById(requestId);
    if (!request) {
      return res.status(404).json({ message: 'Owner request not found.' });
    }

    // Send rejection email
    try {
      const html = `
        <p>Hi ${request.name},</p>
        <p>We regret to inform you that your Partner/Owner request has been rejected.</p>
        <p>If you have questions or want to reapply, please contact support.</p>
        <p>Regards,<br/>Admin Team</p>
      `;
      await sendEmail({
        to: request.email,
        subject: 'Owner Request - Rejected',
        html
      });
    } catch (mailErr) {
      console.error('Owner rejection email send error:', mailErr);
      // continue
    }

    // Notify admins about rejection
    const admins = await User.find({ role: 'admin' }).select('_id email name');
    const notifTitle = 'Owner Request Rejected';
    const notifMessage = `${request.name} (${request.email}) request was rejected.`;

    for (const admin of admins) {
      const notif = await Notification.create({
        recipient: admin._id,
        title: notifTitle,
        message: notifMessage,
        data: { requestId: request._id, type: 'owner_rejected' }
      });
      emitToUser(admin._id, 'new_notification', {
        notificationId: notif._id,
        title: notifTitle,
        message: notifMessage,
        data: { requestId: request._id }
      });
    }

    // Delete the owner request record
    await OwnerRequest.findByIdAndDelete(requestId);
    await deleteRequestNotifications(requestId);


    res.status(200).json({ message: 'Owner request rejected and removed.' });
  } catch (error) {
    console.error('rejectOwnerRequest error:', error);
    res.status(500).json({ message: 'Server error. Please try again later.' });
  }
};

const deleteRequestNotifications = async (requestId) => {
  await Notification.deleteMany({
    "data.requestId": requestId
  });
};
module.exports = { submitOwnerRequest, approveOwnerRequest, rejectOwnerRequest };
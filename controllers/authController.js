// auth controller 
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const { addToBlacklist } = require('../middleware/auth');
const cloudinary = require('../config/cloudinary');
const DocumentVerifier = require('../middleware/documentVerification');
const sendEmail = require("../utils/ownerApproveMail.js")
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const sendTokenResponse = (user, statusCode, res) => {
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE,
  });

  res.status(statusCode).json({
    success: true,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      kycStatus: user.kycStatus
    }
  });
};

exports.register = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { name, email, phone, password, role } = req.body;

    const existingUser = await User.findOne({
      $or: [{ email }, { phone }]
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User with this email or phone already exists'
      });
    }

    const user = await User.create({
      name,
      email,
      phone,
      password,
      role: role || 'user'
    });

    sendTokenResponse(user, 201, res);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message
    });
  }
};

exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password');

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account has been deactivated'
      });
    }

    sendTokenResponse(user, 200, res);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message
    });
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message
    });
  }
};

// exports.updateProfile = async (req, res) => {
//   try {
//     const fieldsToUpdate = {
//       name: req.body.firstName + " " + req.body.lastName,
//       email: req.body.email,
//       phone: req.body.phone,
//       dateOfBirth: req.body.dateOfBirth,
//       preferredLocations: req.body.preferredLocations
//     };

//     const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
//       new: true,
//       runValidators: true
//     });

//     res.status(200).json({
//       success: true,
//       data: user
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: 'Server Error',
//       error: error.message
//     });
//   }
// };

// exports.uploadKYC = async (req, res) => {
//   try {
//     const { drivingLicense, aadhaarCard } = req.body;
    
//     const kycData = {};
    
//     if (drivingLicense) {
//       kycData.drivingLicense = {
//         ...drivingLicense,
//         verified: false
//       };
//     }
    
//     if (aadhaarCard) {
//       kycData.aadhaarCard = {
//         ...aadhaarCard,
//         verified: false
//       };
//     }
    
//     kycData.kycStatus = 'pending';

//     const user = await User.findByIdAndUpdate(
//       req.user.id, 
//       kycData, 
//       { new: true, runValidators: true }
//     );

//     res.status(200).json({
//       success: true,
//       message: 'KYC documents uploaded successfully',
//       data: user
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: 'Server Error',
//       error: error.message
//     });
//   }
// };

//upload avatar
// exports.uploadKYC = async (req, res) => {
//   try {
//     const { drivingLicense, aadhaarCard, selfie } = req.body;

//     const user = await User.findById(req.user.id);
//     if (!user) {
//       return res.status(404).json({
//         success: false,
//         message: 'User not found'
//       });
//     }

//     const updateData = { kycStatus: 'pending' };

//     // Handle driving license - merge with existing data if partial update
//     if (drivingLicense) {
//       updateData.drivingLicense = {
//         number: drivingLicense.number || user.drivingLicense?.number || '',
//         frontImage: drivingLicense.frontImage || user.drivingLicense?.frontImage || { public_id: '', url: '' },
//         backImage: drivingLicense.backImage || user.drivingLicense?.backImage || { public_id: '', url: '' },
//         verified: false
//       };
//     }

//     // Handle Aadhaar card - merge with existing data if partial update
//     if (aadhaarCard) {
//       updateData.aadhaarCard = {
//         number: aadhaarCard.number || user.aadhaarCard?.number || '',
//         frontImage: aadhaarCard.frontImage || user.aadhaarCard?.frontImage || { public_id: '', url: '' },
//         backImage: aadhaarCard.backImage || user.aadhaarCard?.backImage || { public_id: '', url: '' },
//         verified: false
//       };
//     }

//     // Handle selfie - replace completely
//     if (selfie) {
//       updateData.selfie = {
//         public_id: selfie.public_id || '',
//         url: selfie.url || ''
//       };
//     }

//     const updatedUser = await User.findByIdAndUpdate(
//       req.user.id,
//       { $set: updateData },
//       { new: true, runValidators: true }
//     );

//     res.status(200).json({
//       success: true,
//       message: 'KYC documents updated successfully',
//       data: updatedUser
//     });

//   } catch (error) {
//     console.error('KYC upload error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Server Error',
//       error: error.message
//     });
//   }
// };
// authController.js

// authController.js
exports.updateProfile = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      dateOfBirth,
      gender,
      state,
      pincode,
      address,
      preferredLocations
    } = req.body;

    const fieldsToUpdate = {
      name,
      email,
      phone,
      dateOfBirth,
      gender,
      state,
      pincode,
      address,
      preferredLocations
    };

    // remove undefined fields
    Object.keys(fieldsToUpdate).forEach(
      (key) => fieldsToUpdate[key] === undefined && delete fieldsToUpdate[key]
    );

    const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
      new: true,
      runValidators: true
    });

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: user,
    });
  } catch (error) {
    console.error('updateProfile error:', error);
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message
    });
  }
};

// upload selfie
exports.uploadAvatar = async (req, res) => {
  console.log(req.body, "inside upload avatar");
  try {
    const { avatarUrl, publicId } = req.body;

    if (!avatarUrl) {
      return res.status(400).json({
        success: false,
        message: 'Avatar URL is required'
      });
    }

    const user = await User.findById(req.user.id);

    if (user.avatar && user.avatar.public_id) {
      try {
        await cloudinary.uploader.destroy(user.avatar.public_id);
        console.log('Old avatar deleted from Cloudinary');
      } catch (deleteError) {
        console.log('Error deleting old avatar:', deleteError.message);
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        avatar: {
          public_id: publicId || `avatar-${req.user.id}-${Date.now()}`,
          url: avatarUrl
        }
      },
      { new: true }
    );

    res.status(200).json({
      success: true,
      message: 'Avatar updated successfully',
      data: { avatar: updatedUser.avatar }
    });

  } catch (error) {
    console.error('Error in uploadAvatar:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating avatar',
      error: error.message
    });
  }
};

// upload kyc documents
exports.uploadKycDocument = async (req, res) => {
  console.log(req.body, "inside upload kyc");
  try {
    const {
      docType,     // 'aadhaar' | 'drivingLicense' | 'pan' | 'selfie'
      side,        // 'front' | 'back' (aadhaar & dl ke liye)
      imageUrl,
      publicId,
      number       // aadhaar/dl/pan number
    } = req.body;

    if (!docType || !imageUrl) {
      return res.status(400).json({
        success: false,
        message: 'docType and imageUrl are required'
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const updateObj = {};
    let oldPublicId;

    // === Aadhaar ===
    if (docType === 'aadhaar') {
      if (side === 'front') {
        oldPublicId = user.aadhaarCard?.frontImage?.public_id;
        updateObj['aadhaarCard.frontImage'] = {
          public_id: publicId || `aadhaar-front-${req.user.id}-${Date.now()}`,
          url: imageUrl,
        };
      } else if (side === 'back') {
        oldPublicId = user.aadhaarCard?.backImage?.public_id;
        updateObj['aadhaarCard.backImage'] = {
          public_id: publicId || `aadhaar-back-${req.user.id}-${Date.now()}`,
          url: imageUrl,
        };
      }

      if (number) {
        updateObj['aadhaarCard.number'] = number;
      }
      updateObj['aadhaarCard.verified'] = false;
      updateObj['kycStatus'] = 'pending';
    }

    // === Driving License ===
    else if (docType === 'drivingLicense') {
      if (side === 'front') {
        oldPublicId = user.drivingLicense?.frontImage?.public_id;
        updateObj['drivingLicense.frontImage'] = {
          public_id: publicId || `dl-front-${req.user.id}-${Date.now()}`,
          url: imageUrl,
        };
      } else if (side === 'back') {
        oldPublicId = user.drivingLicense?.backImage?.public_id;
        updateObj['drivingLicense.backImage'] = {
          public_id: publicId || `dl-back-${req.user.id}-${Date.now()}`,
          url: imageUrl,
        };
      }

      if (number) {
        updateObj['drivingLicense.number'] = number;
      }
      updateObj['drivingLicense.verified'] = false;
      updateObj['kycStatus'] = 'pending';
    }

    // === PAN Card ===
    else if (docType === 'pan') {
      oldPublicId = user.panCard?.image?.public_id;
      updateObj['panCard.image'] = {
        public_id: publicId || `pan-${req.user.id}-${Date.now()}`,
        url: imageUrl,
      };
      if (number) {
        updateObj['panCard.number'] = number;
      }
      updateObj['panCard.verified'] = false;
      updateObj['kycStatus'] = 'pending';
    }

    // === Selfie ===
    else if (docType === 'selfie') {
      oldPublicId = user.selfie?.public_id;
      updateObj['selfie'] = {
        public_id: publicId || `selfie-${req.user.id}-${Date.now()}`,
        url: imageUrl,
      };
      updateObj['kycStatus'] = 'pending';
    }

    else {
      return res.status(400).json({
        success: false,
        message: 'Invalid docType'
      });
    }

    // delete old Cloudinary image if any
    if (oldPublicId) {
      try {
        await cloudinary.uploader.destroy(oldPublicId);
        console.log('Old KYC image deleted from Cloudinary');
      } catch (err) {
        console.log('Error deleting old KYC image:', err.message);
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updateObj },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      message: 'KYC document updated successfully',
      data: updatedUser,
    });

  } catch (error) {
    console.error('Error in uploadKycDocument:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating KYC document',
      error: error.message
    });
  }
};



exports.logout = async (req, res) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    console.log('Logout attempt for token:', token ? 'token exists' : 'no token');

    // Add token to blacklist if it exists
    if (token) {
      addToBlacklist(token);
      console.log('Token added to blacklist');
    }

    // Clear cookie if using cookies (optional - remove if not using cookies)
    res.cookie('token', 'none', {
      expires: new Date(Date.now() + 10 * 1000),
      httpOnly: true,
    });

    res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message // Add this for debugging
    });
  }
};

// ✅ Forgot Password
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Please provide email" });
    }

    const user = await User.findOne({ email });

    // Security: don't reveal if user exists or not, but you can show generic message
    if (!user) {
      return res
        .status(200)
        .json({ message: "If user exists, reset link sent to email" });
    }

    // Create reset token
    const resetToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpire = Date.now() + 15 * 60 * 1000; // 15 mins
    await user.save({ validateBeforeSave: false });

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
    const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;

    const html = `
      <p>You requested a password reset for your Car Rental account.</p>
      <p>Click the link below to set a new password (valid for 15 minutes):</p>
      <a href="${resetUrl}" target="_blank">${resetUrl}</a>
      <p>If you did not request this, please ignore this email.</p>
    `;

    await sendEmail({
      to: user.email,
      subject: "Password Reset - Car Rental",
      html,
    });

    res.json({ message: "Reset password link sent to your email" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Email could not be sent" });
  }
};

// ✅ Reset Password
exports.resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password, confirmPassword } = req.body;

    if (!password || !confirmPassword) {
      return res
        .status(400)
        .json({ message: "Please provide password and confirm password" });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    const hashedToken = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    }).select("+password");

    if (!user) {
      return res.status(400).json({ message: "Token is invalid or expired" });
    }

    // Set new password
    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save(); // pre('save') hook will re-hash password

    res.json({ message: "Password reset successful, please login" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
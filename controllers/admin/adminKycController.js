// controllers/adminKycController.js
const User = require("../../models/User");

exports.getKycUsers = async (req, res) => {
  try {
    const users = await User.find().select(
      "name phone email kycStatus aadhaarCard panCard drivingLicense selfie"
    );

    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateKycStatus = async (req, res) => {
  try {
    const { status } = req.body; // pending | verified | rejected
    const { userId } = req.params;

    const allowed = ["pending", "verified", "rejected"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: "Invalid KYC status" });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { kycStatus: status },
      { new: true }
    );

    if (!user) return res.status(404).json({ message: "User not found" });

    res.json({ success: true, message: "KYC updated", user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

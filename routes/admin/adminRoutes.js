const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middleware/auth");
const { getKycUsers, updateKycStatus } = require("../controllers/adminKycController");

router.get("/kyc/users", protect, authorize("admin"), getKycUsers);
router.patch("/kyc/update-status/:userId", protect, authorize("admin"), updateKycStatus);

module.exports = router;
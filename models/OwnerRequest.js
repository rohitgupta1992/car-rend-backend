const mongoose = require('mongoose');

const OwnerRequestSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true
    },

    phone: {
      type: String,
      required: true
    },

    city: {
      type: String,
      required: true
    },
     status: {
      type: String,
      enum: ["none", "pending", "approved", "rejected"],
      default: "none"
    },

    queries: {
      type: String,
      default: ""
    }})

module.exports = mongoose.model('OwnerRequest', OwnerRequestSchema);
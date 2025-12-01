// const mongoose = require('mongoose');

// const rideSchema = new mongoose.Schema(
//   {
//     car: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Car',
//       required: true,
//     },
//     owner: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'User',
//       required: true,
//     },
//     date: {
//       // ride completion date
//       type: Date,
//       required: true,
//     },
//     fare: {
//       type: Number,
//       required: true,
//       min: 0,
//     },
//     commission: {
//       type: Number,
//       required: true,
//       min: 0,
//     },
//     net: {
//       type: Number,
//       min: 0,
//     },
//   },
//   { timestamps: true }
// );

// // Always keep net = fare - commission
// rideSchema.pre('save', function (next) {
//   if (this.isModified('fare') || this.isModified('commission') || this.net == null) {
//     this.net = this.fare - this.commission;
//   }
//   next();
// });

// module.exports = mongoose.model('Ride', rideSchema);


const mongoose = require('mongoose');

const rideSchema = new mongoose.Schema(
       
    // commission: {
    //   type: Number,
    //   required: true,
    //   min: 0,
    // },
    // net: {
    //   type: Number,
    //   min: 0,
    // },
  
  {
    car: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Car',
      required: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },

    // NEW: ride type – Local / Outstation etc.
    rideType: {
      type: String,
      enum: ['Local', 'Outstation', 'Airport'],
      default: 'Local',
    },

    fare: {
      type: Number,
      required: true,
      min: 0,
    },
    commission: {
      type: Number,
      required: true,
      min: 0,
    },
    net: {
      type: Number,
      min: 0,
    },

    // NEW: payout status – for Completed earning table
    status: {
      type: String,
      enum: ['Settled', 'Pending', 'Cancelled'],
      default: 'Pending',
    },
  },
  { timestamps: true }
);

// Always keep net = fare - commission
rideSchema.pre('save', function (next) {
  if (this.isModified('fare') || this.isModified('commission') || this.net == null) {
    this.net = this.fare - this.commission;
  }
  next();
});

module.exports = mongoose.model('Ride', rideSchema);


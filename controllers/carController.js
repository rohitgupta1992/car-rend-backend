// car controller
const Car = require("../models/Car");
const { validationResult } = require("express-validator");
const { uploadToCloudinary } = require("../utils/cloudinaryUpload");
const cloudinary = require("cloudinary").v2;
const { calculateFare } = require('../utils/pricing');
const Booking = require("../models/Booking");


exports.getCars = async (req, res) => {
  try {
    const {
      city,
      carType,
      fuelType,
      transmission,
      minPrice,
      maxPrice,
      seats,
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    let filter = { availability: true, isVerified: true };

    if (city) filter["location.city"] = new RegExp(city, "i");
    if (carType) filter.carType = carType;
    if (fuelType) filter.fuelType = fuelType;
    if (transmission) filter.transmission = transmission;
    if (seats) filter.seats = { $gte: parseInt(seats) };

    let priceFilter = {};
    if (minPrice) priceFilter.$gte = parseInt(minPrice);
    if (maxPrice) priceFilter.$lte = parseInt(maxPrice);

    if (Object.keys(priceFilter).length > 0) {
      filter["pricing.daily"] = priceFilter;
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === "desc" ? -1 : 1;

    const cars = await Car.find(filter)
      .populate("owner", "name phone rating")
      .sort(sortOptions)
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Car.countDocuments(filter);

    res.status(200).json({
      success: true,
      count: cars.length,
      total,
      pagination: {
        page: parseInt(page),
        pages: Math.ceil(total / limit),
      },
      data: cars,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};

exports.getCar = async (req, res) => {
  try {
    const car = await Car.findById(req.params.id).populate(
      "owner",
      "name phone rating joinedAt"
    );

    if (!car) {
      return res.status(404).json({
        success: false,
        message: "Car not found",
      });
    }

    res.status(200).json({
      success: true,
      data: [car],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};

// exports.createCar = async (req, res) => {
//   try {
//     console.log("Request Body:", req.body , req); // Debugging line
//     const errors = validationResult(req);
//     if (!errors.isEmpty()) {
//       return res.status(400).json({
//         success: false,
//         errors: errors.array(),
//       });
//     }

//     req.body.owner = req.user.id;
//     const car = await Car.create(req.body);

//     res.status(201).json({
//       success: true,
//       message: "Car created successfully",
//       data: car,
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };
exports.createCar = async (req, res) => {
  try {
    console.log("🔵 FORM DATA FIELDS:", req.body);
    console.log("🟣 FILES:", req.files);

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array(),
      });
    }

    // parse nested fields
    // let pricing = {
    //   hourly: Number(req.body["pricing[hourly]"]),
    //   daily: Number(req.body["pricing[daily]"]),
    //   weekly: Number(req.body["pricing[weekly]"]),
    //   monthly: Number(req.body["pricing[monthly]"]),
    // };
    const pricing = {
      hourly: parseFloat(req.body["pricing[hourly]"] || req.body.pricing?.hourly || 0),
      daily: parseFloat(req.body["pricing[daily]"] || req.body.pricing?.daily || 0),
      weekly: parseFloat(req.body["pricing[weekly]"] || req.body.pricing?.weekly || 0),
      monthly: parseFloat(req.body["pricing[monthly]"] || req.body.pricing?.monthly || 0),
    };

const location = {
  address: req.body["location[address]"] || req.body?.location?.address,
  city: req.body["location[city]"] || req.body?.location?.city,
  state: req.body["location[state]"] || req.body?.location?.state,
  pincode: req.body["location[pincode]"] || req.body?.location?.pincode,
};

// 👉 try to read lat/lng from different possible keys
    const lat = parseFloat(
      req.body["location[lat]"] ||
      req.body["location[latitude]"] ||
      req.body?.location?.lat ||
      req.body?.location?.latitude ||
      req.body.lat ||
      req.body.latitude
    );

    const lng = parseFloat(
      req.body["location[lng]"] ||
      req.body["location[longitude]"] ||
      req.body?.location?.lng ||
      req.body?.location?.longitude ||
      req.body.lng ||
      req.body.longitude
    );

    // Only set coordinates if both are valid numbers
    if (!isNaN(lat) && !isNaN(lng)) {
      location.coordinates = {
        type: 'Point',
        coordinates: [lng, lat], // ⚠️ GeoJSON: [lng, lat]
      };
    }

    const carData = {
      brand: req.body.brand,
      model: req.body.model,
      variant: req.body.variant,
      vehicleNumber: req.body.vehicleNumber,
      carType: req.body.carType,
      fuelType: req.body.fuelType,
      year: req.body.year,
      color: req.body.color,
      transmission: req.body.transmission,
      seats: req.body.seats,
      // features: req.body.features ? JSON.parse(req.body.features) : [],
      features: req.body.features,
      pricing,
      securityDeposit: req.body.securityDeposit,
      location,
      description: req.body.description,
      owner: req.user.id
    };

// -----------------------------
    // 📌 UPLOAD DOCUMENTS -> rcBook, insurance, pollutionCertificate
    // -----------------------------
    carData.documents = {};

    if (req.files?.documents) {
      const docFiles = req.files.documents;

      if (docFiles[0])
        carData.documents.rcBook = await uploadFile(docFiles[0], "documents");

      if (docFiles[1])
        carData.documents.pollutionCertificate = await uploadFile(
          docFiles[1],
          "documents"
        );

      if (docFiles[2])
        carData.documents.insurance = await uploadFile(
          docFiles[2],
          "documents"
        );
    }

    // -----------------------------
    // 📌 UPLOAD ALL IMAGES TO images[]
    // -----------------------------
    carData.images = [];

    if (req.files?.exteriorImages) {
      for (const img of req.files.exteriorImages) {
        const uploaded = await uploadToCloudinary(img.buffer, "car/images");
        carData.images.push({
          public_id: uploaded.public_id,
          url: uploaded.secure_url,
        });
      }
    }

    if (req.files?.interiorImages) {
      for (const img of req.files.interiorImages) {
        const uploaded = await uploadToCloudinary(img.buffer, "car/images");
        carData.images.push({
          public_id: uploaded.public_id,
          url: uploaded.secure_url,
        });
      }
    }

    const car = await Car.create(carData);

    return res.status(201).json({
      success: true,
      message: "Car created successfully",
      data: car,
    });

  } catch (err) {
    console.log(err);
    return res.status(500).json({
      success: false,
      message: "Server Error",
      error: err.message,
    });
  }
};
async function uploadFile(file, folder) {
  const result = await uploadToCloudinary(file.buffer, `car-rental/${folder}`);
  return { public_id: result.public_id, url: result.secure_url };
}

// exports.updateCar = async (req, res) => {
//   try {
//     let car = await Car.findById(req.params.id);

//     if (!car) {
//       return res.status(404).json({
//         success: false,
//         message: "Car not found",
//       });
//     }

//     if (car.owner.toString() !== req.user.id && req.user.role !== "admin") {
//       return res.status(403).json({
//         success: false,
//         message: "Not authorized to update this car",
//       });
//     }

//     car = await Car.findByIdAndUpdate(req.params.id, req.body, {
//       new: true,
//       runValidators: true,
//     });

//     res.status(200).json({
//       success: true,
//       message: "Car updated successfully",
//       data: car,
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };

// new update car with file upload handling

// exports.updateCar = async (req, res) => {
//   try {
//     const carId = req.params.id;

//     let car = await Car.findById(carId);
//     if (!car) {
//       return res.status(404).json({
//         success: false,
//         message: "Car not found",
//       });
//     }

//     // Authorization check
//     if (car.owner.toString() !== req.user.id && req.user.role !== "admin") {
//       return res.status(403).json({
//         success: false,
//         message: "Not authorized to update this car",
//       });
//     }

//     // (Optional) express-validator
//     const errors = validationResult(req);
//     if (!errors.isEmpty()) {
//       return res.status(400).json({
//         success: false,
//         errors: errors.array(),
//       });
//     }

//     // -----------------------------
//     // 📌 Parse nested fields (same as createCar)
//     // -----------------------------
//     const pricing = {
//       hourly: parseFloat(
//         req.body["pricing[hourly]"] || req.body.pricing?.hourly || car.pricing.hourly || 0
//       ),
//       daily: parseFloat(
//         req.body["pricing[daily]"] || req.body.pricing?.daily || car.pricing.daily || 0
//       ),
//       weekly: parseFloat(
//         req.body["pricing[weekly]"] || req.body.pricing?.weekly || car.pricing.weekly || 0
//       ),
//       monthly: parseFloat(
//         req.body["pricing[monthly]"] || req.body.pricing?.monthly || car.pricing.monthly || 0
//       ),
//     };

//     const location = {
//       address:
//         req.body["location[address]"] ||
//         req.body?.location?.address ||
//         car.location.address,
//       city:
//         req.body["location[city]"] ||
//         req.body?.location?.city ||
//         car.location.city,
//       state:
//         req.body["location[state]"] ||
//         req.body?.location?.state ||
//         car.location.state,
//       pincode:
//         req.body["location[pincode]"] ||
//         req.body?.location?.pincode ||
//         car.location.pincode,
//     };

//     // FEATURES normalize
//     let features = car.features || [];
//     if (req.body.features) {
//       if (Array.isArray(req.body.features)) {
//         features = req.body.features;
//       } else if (typeof req.body.features === "string") {
//         try {
//           // agar JSON string bheja ho (["AC","GPS"])
//           const parsed = JSON.parse(req.body.features);
//           features = Array.isArray(parsed) ? parsed : [req.body.features];
//         } catch {
//           // normal comma separated string / single string
//           features = req.body.features.split(",").map((f) => f.trim());
//         }
//       }
//     }

//     // -----------------------------
//     // 📌 Prepare update object (without files)
//     // -----------------------------
//     const updateData = {
//       brand: req.body.brand || car.brand,
//       model: req.body.model || car.model,
//       variant: req.body.variant || car.variant,
//       vehicleNumber: req.body.vehicleNumber || car.vehicleNumber,
//       carType: req.body.carType || car.carType,
//       fuelType: req.body.fuelType || car.fuelType,
//       year: req.body.year || car.year,
//       color: req.body.color || car.color,
//       transmission: req.body.transmission || car.transmission,
//       seats: req.body.seats || car.seats,
//       features,
//       pricing,
//       securityDeposit:
//         req.body.securityDeposit || car.securityDeposit,
//       location,
//       description: req.body.description ?? car.description,
//     };

//     // -----------------------------
//     // 📌 Documents (RC / Pollution / Insurance)
//     // -----------------------------
//     // Start from existing
//     updateData.documents = { ...(car.documents || {}) };

//     if (req.files?.documents) {
//       const docFiles = req.files.documents;

//       // 0 -> RC Book
//       if (docFiles[0]) {
//         // delete old if exists
//         const oldRc = car.documents?.rcBook;
//         if (oldRc?.public_id) {
//           await cloudinary.uploader.destroy(oldRc.public_id);
//         }
//         // upload new
//         updateData.documents.rcBook = await uploadFile(
//           docFiles[0],
//           "documents"
//         );
//       }

//       // 1 -> Pollution Certificate
//       if (docFiles[1]) {
//         const oldPollution = car.documents?.pollutionCertificate;
//         if (oldPollution?.public_id) {
//           await cloudinary.uploader.destroy(oldPollution.public_id);
//         }
//         updateData.documents.pollutionCertificate = await uploadFile(
//           docFiles[1],
//           "documents"
//         );
//       }

//       // 2 -> Insurance
//       if (docFiles[2]) {
//         const oldInsurance = car.documents?.insurance;
//         if (oldInsurance?.public_id) {
//           await cloudinary.uploader.destroy(oldInsurance.public_id);
//         }
//         updateData.documents.insurance = await uploadFile(
//           docFiles[2],
//           "documents"
//         );
//       }
//     }

//     // -----------------------------
//     // 📌 Images logic
//     //   - If new images provided, delete all old ones from Cloudinary
//     //   - Then upload all new & replace `images` array
//     // -----------------------------
//     updateData.images = car.images || [];

//     const hasNewImages =
//       (req.files?.exteriorImages && req.files.exteriorImages.length > 0) ||
//       (req.files?.interiorImages && req.files.interiorImages.length > 0);

//     if (hasNewImages) {
//       // 1) delete old images
//       if (car.images && car.images.length > 0) {
//         for (const img of car.images) {
//           if (img.public_id) {
//             await cloudinary.uploader.destroy(img.public_id);
//           }
//         }
//       }

//       // 2) build fresh images array
//       updateData.images = [];

//       if (req.files?.exteriorImages) {
//         for (const img of req.files.exteriorImages) {
//           const uploaded = await uploadToCloudinary(
//             img.buffer,
//             "car/images"
//           );
//           updateData.images.push({
//             public_id: uploaded.public_id,
//             url: uploaded.secure_url,
//           });
//         }
//       }

//       if (req.files?.interiorImages) {
//         for (const img of req.files.interiorImages) {
//           const uploaded = await uploadToCloudinary(
//             img.buffer,
//             "car/images"
//           );
//           updateData.images.push({
//             public_id: uploaded.public_id,
//             url: uploaded.secure_url,
//           });
//         }
//       }
//     }

//     // -----------------------------
//     // 📌 Save updated car
//     // -----------------------------
//     car.set(updateData);
//     const updatedCar = await car.save();

//     return res.status(200).json({
//       success: true,
//       message: "Car updated successfully",
//       data: updatedCar,
//     });
//   } catch (error) {
//     console.error(error);
//     res.status(500).json({
//       success: false,
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };

// exports.updateCar = async (req, res) => {
//   try {
//     const carId = req.params.id;

//     let car = await Car.findById(carId);
//     if (!car) {
//       return res.status(404).json({
//         success: false,
//         message: "Car not found",
//       });
//     }

//     // 🔐 Authorization
//     if (car.owner.toString() !== req.user.id && req.user.role !== "admin") {
//       return res.status(403).json({
//         success: false,
//         message: "Not authorized to update this car",
//       });
//     }

//     // ✅ Validation (agar use kar rahe ho)
//     const errors = validationResult(req);
//     if (!errors.isEmpty()) {
//       return res.status(400).json({
//         success: false,
//         errors: errors.array(),
//       });
//     }

//     const body = req.body || {};
//     console.log("🔵 UPDATE BODY:", body);
//     console.log("🟣 UPDATE FILES:", req.files);

//     // --------------------------------
//     // 1) PRICING (tum exactly yeh keys bhej rahe ho)
//     // --------------------------------
//     const pricing = {
//       hourly:
//         body["pricing[hourly]"] !== undefined
//           ? parseFloat(body["pricing[hourly]"])
//           : car.pricing?.hourly || 0,
//       daily:
//         body["pricing[daily]"] !== undefined
//           ? parseFloat(body["pricing[daily]"])
//           : car.pricing?.daily || 0,
//       weekly:
//         body["pricing[weekly]"] !== undefined
//           ? parseFloat(body["pricing[weekly]"])
//           : car.pricing?.weekly || 0,
//       monthly:
//         body["pricing[monthly]"] !== undefined
//           ? parseFloat(body["pricing[monthly]"])
//           : car.pricing?.monthly || 0,
//     };

//     // --------------------------------
//     // 2) LOCATION
//     // --------------------------------
//     const location = {
//       address:
//         body["location[address]"] !== undefined
//           ? body["location[address]"]
//           : car.location?.address || "",
//       city:
//         body["location[city]"] !== undefined
//           ? body["location[city]"]
//           : car.location?.city || "",
//       state:
//         body["location[state]"] !== undefined
//           ? body["location[state]"]
//           : car.location?.state || "",
//       pincode:
//         body["location[pincode]"] !== undefined
//           ? body["location[pincode]"]
//           : car.location?.pincode || "",
//     };

//     // --------------------------------
//     // 3) FEATURES (features[] aa raha hai)
//     // --------------------------------
//     let features = car.features || [];

//     const featuresFromBody =
//       body["features[]"] || body.features || body["features"];

//     if (featuresFromBody !== undefined) {
//       if (Array.isArray(featuresFromBody)) {
//         features = featuresFromBody;
//       } else if (typeof featuresFromBody === "string") {
//         features = featuresFromBody.split(",").map((f) => f.trim());
//       }
//     }

//     // --------------------------------
//     // 4) BASIC FIELDS ko direct `car` pe set karo
//     // --------------------------------
//     car.brand = body.brand ?? car.brand;
//     car.model = body.model ?? car.model;
//     car.variant = body.variant ?? car.variant;
//     car.vehicleNumber = body.vehicleNumber ?? car.vehicleNumber;
//     car.carType = body.carType ?? car.carType;
//     car.fuelType = body.fuelType ?? car.fuelType;
//     car.year = body.year ?? car.year;
//     car.color = body.color ?? car.color;
//     car.transmission = body.transmission ?? car.transmission;
//     car.seats = body.seats ?? car.seats;
//     car.securityDeposit = body.securityDeposit ?? car.securityDeposit;
//     car.description = body.description ?? car.description;
//     car.pricing = pricing;
//     car.location = location;
//     car.features = features;

//     // --------------------------------
//     // 5) DOCUMENTS – sirf wahi update karo jiska naya file aaya
//     // --------------------------------
//     car.documents = car.documents || {};

//     if (req.files?.documents) {
//       const docFiles = req.files.documents;

//       // 0 -> RC Book
//       if (docFiles[0]) {
//         const oldRc = car.documents.rcBook;
//         if (oldRc?.public_id) {
//           await cloudinary.uploader.destroy(oldRc.public_id);
//         }
//         car.documents.rcBook = await uploadFile(docFiles[0], "documents");
//       }

//       // 1 -> Pollution
//       if (docFiles[1]) {
//         const oldPollution = car.documents.pollutionCertificate;
//         if (oldPollution?.public_id) {
//           await cloudinary.uploader.destroy(oldPollution.public_id);
//         }
//         car.documents.pollutionCertificate = await uploadFile(
//           docFiles[1],
//           "documents"
//         );
//       }

//       // 2 -> Insurance
//       if (docFiles[2]) {
//         const oldInsurance = car.documents.insurance;
//         if (oldInsurance?.public_id) {
//           await cloudinary.uploader.destroy(oldInsurance.public_id);
//         }
//         car.documents.insurance = await uploadFile(
//           docFiles[2],
//           "documents"
//         );
//       }
//     }

//     // --------------------------------
//     // 6) IMAGES – agar naye images aaye to purane delete + replace
//     // --------------------------------
//     const hasNewImages =
//       (req.files?.exteriorImages &&
//         req.files.exteriorImages.length > 0) ||
//       (req.files?.interiorImages &&
//         req.files.interiorImages.length > 0);

//     if (hasNewImages) {
//       // purane sab delete
//       if (car.images && car.images.length > 0) {
//         for (const img of car.images) {
//           if (img.public_id) {
//             await cloudinary.uploader.destroy(img.public_id);
//           }
//         }
//       }

//       const newImages = [];

//       if (req.files?.exteriorImages) {
//         for (const img of req.files.exteriorImages) {
//           const uploaded = await uploadToCloudinary(
//             img.buffer,
//             "car/images"
//           );
//           newImages.push({
//             public_id: uploaded.public_id,
//             url: uploaded.secure_url,
//           });
//         }
//       }

//       if (req.files?.interiorImages) {
//         for (const img of req.files.interiorImages) {
//           const uploaded = await uploadToCloudinary(
//             img.buffer,
//             "car/images"
//           );
//           newImages.push({
//             public_id: uploaded.public_id,
//             url: uploaded.secure_url,
//           });
//         }
//       }

//       car.images = newImages;
//     }

//     // --------------------------------
//     // 7) Save
//     // --------------------------------
//     const updatedCar = await car.save();

//     return res.status(200).json({
//       success: true,
//       message: "Car updated successfully",
//       data: updatedCar,
//     });
//   } catch (error) {
//     console.error("❌ UPDATE CAR ERROR:", error);
//     res.status(500).json({
//       success: false,
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };

exports.updateCar = async (req, res) => {
  try {
    const carId = req.params.id;

    let car = await Car.findById(carId);
    if (!car) {
      return res.status(404).json({
        success: false,
        message: "Car not found",
      });
    }

    // 🔐 Authorization
    if (car.owner.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this car",
      });
    }

    // ✅ Validation (agar use kar rahe ho)
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array(),
      });
    }

    const body = req.body || {};
    console.log("🔵 UPDATE BODY:", body);
    console.log("🟣 UPDATE FILES:", req.files);

    // --------------------------------
    // 1) PRICING
    // --------------------------------
    const pricing = {
      hourly:
        body["pricing[hourly]"] !== undefined
          ? parseFloat(body["pricing[hourly]"])
          : car.pricing?.hourly || 0,
      daily:
        body["pricing[daily]"] !== undefined
          ? parseFloat(body["pricing[daily]"])
          : car.pricing?.daily || 0,
      weekly:
        body["pricing[weekly]"] !== undefined
          ? parseFloat(body["pricing[weekly]"])
          : car.pricing?.weekly || 0,
      monthly:
        body["pricing[monthly]"] !== undefined
          ? parseFloat(body["pricing[monthly]"])
          : car.pricing?.monthly || 0,
    };

    // --------------------------------
    // 2) LOCATION
    // --------------------------------
    const location = {
      address:
        body["location[address]"] !== undefined
          ? body["location[address]"]
          : car.location?.address || "",
      city:
        body["location[city]"] !== undefined
          ? body["location[city]"]
          : car.location?.city || "",
      state:
        body["location[state]"] !== undefined
          ? body["location[state]"]
          : car.location?.state || "",
      pincode:
        body["location[pincode]"] !== undefined
          ? body["location[pincode]"]
          : car.location?.pincode || "",
    };

    // --------------------------------
    // 3) FEATURES (features[] aa raha hai)
    // --------------------------------
    let features = car.features || [];

    const featuresFromBody =
      body["features[]"] || body.features || body["features"];

    if (featuresFromBody !== undefined) {
      if (Array.isArray(featuresFromBody)) {
        features = featuresFromBody;
      } else if (typeof featuresFromBody === "string") {
        features = featuresFromBody.split(",").map((f) => f.trim());
      }
    }

    // --------------------------------
    // 4) BASIC FIELDS ko direct `car` pe set karo
    // --------------------------------
    car.brand = body.brand ?? car.brand;
    car.model = body.model ?? car.model;
    car.variant = body.variant ?? car.variant;
    car.vehicleNumber = body.vehicleNumber ?? car.vehicleNumber;
    car.carType = body.carType ?? car.carType;
    car.fuelType = body.fuelType ?? car.fuelType;
    car.year = body.year ?? car.year;
    car.color = body.color ?? car.color;
    car.transmission = body.transmission ?? car.transmission;
    car.seats = body.seats ?? car.seats;
    car.securityDeposit = body.securityDeposit ?? car.securityDeposit;
    car.description = body.description ?? car.description;
    car.pricing = pricing;
    car.location = location;
    car.features = features;

    // --------------------------------
    // 5) DOCUMENTS – sirf jab naya doc aaye
    // --------------------------------

    if (req.files?.documents && req.files.documents.length > 0) {
      const docFiles = req.files.documents;
      // ensure documents object exists
      if (!car.documents) car.documents = {};

      // 0 -> RC Book
      if (docFiles[0]) {
        const oldRc = car.documents.rcBook;
        if (oldRc?.public_id) {
          await cloudinary.uploader.destroy(oldRc.public_id);
        }
        car.documents.rcBook = await uploadFile(docFiles[0], "documents");
      }

      // 1 -> Pollution
      if (docFiles[1]) {
        const oldPollution = car.documents.pollutionCertificate;
        if (oldPollution?.public_id) {
          await cloudinary.uploader.destroy(oldPollution.public_id);
        }
        car.documents.pollutionCertificate = await uploadFile(
          docFiles[1],
          "documents"
        );
      }

      // 2 -> Insurance
      if (docFiles[2]) {
        const oldInsurance = car.documents.insurance;
        if (oldInsurance?.public_id) {
          await cloudinary.uploader.destroy(oldInsurance.public_id);
        }
        car.documents.insurance = await uploadFile(
          docFiles[2],
          "documents"
        );
      }
    }

    // ❗ Extra safety: undefined keys ko completely hata do
    if (car.documents) {
      if (car.documents.insurance === undefined) {
        delete car.documents.insurance;
      }
      if (car.documents.pollutionCertificate === undefined) {
        delete car.documents.pollutionCertificate;
      }
      if (car.documents.rcBook === undefined) {
        delete car.documents.rcBook;
      }
    }

    // --------------------------------
    // 6) IMAGES – agar naye images aaye to purane delete + replace
    // --------------------------------
    const hasNewImages =
      (req.files?.exteriorImages &&
        req.files.exteriorImages.length > 0) ||
      (req.files?.interiorImages &&
        req.files.interiorImages.length > 0);

    if (hasNewImages) {
      // purane sab delete
      if (car.images && car.images.length > 0) {
        for (const img of car.images) {
          if (img.public_id) {
            await cloudinary.uploader.destroy(img.public_id);
          }
        }
      }

      const newImages = [];

      if (req.files?.exteriorImages) {
        for (const img of req.files.exteriorImages) {
          const uploaded = await uploadToCloudinary(
            img.buffer,
            "car/images"
          );
          newImages.push({
            public_id: uploaded.public_id,
            url: uploaded.secure_url,
          });
        }
      }

      if (req.files?.interiorImages) {
        for (const img of req.files.interiorImages) {
          const uploaded = await uploadToCloudinary(
            img.buffer,
            "car/images"
          );
          newImages.push({
            public_id: uploaded.public_id,
            url: uploaded.secure_url,
          });
        }
      }

      car.images = newImages;
    }

    // --------------------------------
    // 7) Save
    // --------------------------------
    const updatedCar = await car.save();

    return res.status(200).json({
      success: true,
      message: "Car updated successfully",
      data: updatedCar,
    });
  } catch (error) {
    console.error("❌ UPDATE CAR ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};

exports.deleteCar = async (req, res) => {
  console.log("Delete Car ID:", req.params.id);
  try {
    const car = await Car.findById(req.params.id);

    if (!car) {
      return res.status(404).json({
        success: false,
        message: "Car not found",
      });
    }

    if (car.owner.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Not authorized to delete this car",
      });
    }

    await Car.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: "Car deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};

exports.getMyCars = async (req, res) => {
  try {
    const cars = await Car.find({ owner: req.user.id });

    res.status(200).json({
      success: true,
      count: cars.length,
      data: cars,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};

// exports.searchCarsByLocation = async (req, res) => {
//   try {
//     const { lat, lng, radius = 10, city } = req.query;

//     let filter = { availability: true, isVerified: true };

//     if (lat && lng) {
//       filter['location.coordinates'] = {
//         $near: {
//           $geometry: {
//             type: 'Point',
//             coordinates: [parseFloat(lng), parseFloat(lat)]
//           },
//           $maxDistance: radius * 1000
//         }
//       };
//     } else if (city) {
//       filter['location.city'] = new RegExp(city, 'i');
//     }

//     const cars = await Car.find(filter)
//       .populate('owner', 'name phone rating')
//       .limit(50);

//     res.status(200).json({
//       success: true,
//       count: cars.length,
//       data: cars
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: 'Server Error',
//       error: error.message
//     });
//   }
// };
// exports.searchCarsByLocation = async (req, res) => {
//   try {
//     const {
//       lat,
//       lng,
//       radius = 10,
//       city,
//       fuelType,
//       models,
//       transmission,
//       seats,
//     } = req.query;

//     let filter = { availability: true, isVerified: true };

//     // 🛢 FuelType Filter (array or single)
//     if (fuelType) {
//       const fuelArray = fuelType.split(",");
//       filter.fuelType = { $in: fuelArray };
//     }

//     // 🚗 Model Filter
//     if (models) {
//       filter.model = { $in: models.split(",") };
//     }

//     // ⚙ Transmission Filter
//     if (transmission) {
//       filter.transmission = { $in: transmission.split(",") };
//     }

//     // 🪑 Seats Filter (convert to numbers)
//     if (seats) {
//       const seatsArray = seats.split(",").map(Number);
//       filter.seats = { $in: seatsArray };
//     }

//     // 🌎 Location Filter
//     if (lat && lng) {
//       filter["location.coordinates"] = {
//         $near: {
//           $geometry: {
//             type: "Point",
//             coordinates: [parseFloat(lng), parseFloat(lat)],
//           },
//           $maxDistance: radius * 1000,
//         },
//       };
//     } else if (city) {
//       filter["location.city"] = new RegExp(`^${city}\\b`, "i");
//     }

//     const cars = await Car.find(filter)
//       .populate("owner", "name phone rating")
//       .limit(50);

//     res.status(200).json({
//       success: true,
//       count: cars.length,
//       data: cars,
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "Server Error",
//       error: error.message,
//     });
//   }
// };
// exports.searchCarsByLocation = async (req, res) => {
//   try {
//     const {
//       city,
//       fuelType,
//       segment,
//       brand,
//       transmissionType,
//       seatingCapacity,
//       luggageCapacity,
//       priceSort,
//     } = req.query;

//     let filter = { availability: true, isVerified: true };

//     // ✅ City filter
//     if (city) filter['location.city'] = new RegExp(city, 'i');

//     // ✅ Fuel type
//     if (fuelType) filter.fuelType = { $in: fuelType.split(',') };

//     // ✅ Segment / carType
//     if (segment) filter.carType = { $in: segment.split(',') };

//     // ✅ Models
//     if (models) filter.model = { $in: models.split(',') };

//     // ✅ Transmission
//     if (transmissionType) filter.transmission = { $in: transmissionType.split(',') };

//     // ✅ Seats
//     if (seatingCapacity) filter.seats = { $in: seatingCapacity.split(',').map(Number) };

//     // ✅ Luggage capacity (if stored, otherwise skip)
//     if (luggageCapacity) filter.luggageCapacity = { $in: luggageCapacity.split(',').map(Number) };

//     let query = Car.find(filter).populate('owner', 'name phone rating');

//     // ✅ Sorting
//     if (priceSort === 'lowToHigh') query = query.sort({ 'pricing.daily': 1 });
//     else if (priceSort === 'highToLow') query = query.sort({ 'pricing.daily': -1 });

//     // ✅ Limit
//     query = query.limit(50);

//     const cars = await query.exec();

//     res.status(200).json({
//       success: true,
//       count: cars.length,
//       data: cars
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: 'Server Error',
//       error: error.message
//     });
//   }
// };
// exports.searchCarsByLocation = async (req, res) => {
//   try {
//     const {
//       city,
//       fuelType,
//       segment,
//       brand, // ✅ brand filter
//       transmissionType,
//       seatingCapacity,
//       luggageCapacity,
//       priceSort,
//     } = req.query;

//     let filter = { availability: true, isVerified: true };

//     // ✅ City filter (case-insensitive)
//     if (city) filter['location.city'] = new RegExp(city, 'i');

//     // ✅ Fuel type
//     if (fuelType) filter.fuelType = { $in: fuelType.split(',') };

//     // ✅ Segment / carType
//     if (segment) filter.carType = { $in: segment.split(',') };

//     // ✅ Brand filter
//     if (brand) filter.brand = { $in: brand.split(',') };

//     // ✅ Transmission
//     if (transmissionType) filter.transmission = { $in: transmissionType.split(',') };

//     // ✅ Seats
//     if (seatingCapacity) filter.seats = { $in: seatingCapacity.split(',').map(Number) };

//     // ✅ Luggage capacity (if stored)
//     if (luggageCapacity) filter.luggageCapacity = { $in: luggageCapacity.split(',').map(Number) };

//     // ✅ Query & populate owner
//     let query = Car.find(filter).populate('owner', 'name phone rating');

//     // ✅ Sorting
//     if (priceSort === 'lowToHigh') query = query.sort({ 'pricing.daily': 1 });
//     else if (priceSort === 'highToLow') query = query.sort({ 'pricing.daily': -1 });

//     // ✅ Limit
//     query = query.limit(50);

//     const cars = await query.exec();

//     res.status(200).json({
//       success: true,
//       count: cars.length,
//       data: cars
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: 'Server Error',
//       error: error.message
//     });
//   }
// };

const hasOverlap = (booking, start, end) => {
  return (
    booking.pickUpDateTime < end &&
    booking.dropDateTime > start
  );
};

exports.searchCarsByLocation = async (req, res) => {
  try {
    const {
      city,
      fuelType,
      segment,
      brand, // ✅ brand filter
      transmissionType,
      seatingCapacity,
      luggageCapacity,
      priceSort,

      // NEW: near-me + date params
      pickupLat,
      pickupLng,
      radiusKm, // default 15 km
      pickUpDateTime,
      dropDateTime
    } = req.query;

    let filter = { availability: true, isVerified: true };

    // ✅ City filter (case-insensitive)
    if (city) filter['location.city'] = new RegExp(city, 'i');

    // ✅ Fuel type
    if (fuelType) filter.fuelType = { $in: fuelType.split(',') };

    // ✅ Segment / carType
    if (segment) filter.carType = { $in: segment.split(',') };

    // ✅ Brand filter
    if (brand) filter.brand = { $in: brand.split(',') };

    // ✅ Transmission
    if (transmissionType) filter.transmission = { $in: transmissionType.split(',') };

    // ✅ Seats
    if (seatingCapacity) filter.seats = { $in: seatingCapacity.split(',').map(Number) };

    // ✅ Luggage capacity (if stored)
    if (luggageCapacity) filter.luggageCapacity = { $in: luggageCapacity.split(',').map(Number) };

    // ✅ Base query
    let query = Car.find(filter).populate('owner', 'name phone rating');

    // ✅ Near-me search using geospatial query
    if (pickupLat && pickupLng) {
      const lat = parseFloat(pickupLat);
      const lng = parseFloat(pickupLng);
      const radius = parseFloat(radiusKm) || 15; // km

      query = Car.find({
        ...filter,
        'location.coordinates': {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [lng, lat]
            },
            $maxDistance: radius * 1000 // meters
          }
        }
      }).populate('owner', 'name phone rating');
    }

    // ✅ Sorting by price
    if (priceSort === 'lowToHigh') query = query.sort({ 'pricing.daily': 1 });
    else if (priceSort === 'highToLow') query = query.sort({ 'pricing.daily': -1 });

    // ✅ Limit
    query = query.limit(100);

    let cars = await query.exec();

    // ---- DATE AVAILABILITY FILTER (Zoomcar style) ----
    let startDate = pickUpDateTime ? new Date(pickUpDateTime) : null;
    let endDate   = dropDateTime ? new Date(dropDateTime)   : null;

    if (startDate && endDate && !isNaN(startDate) && !isNaN(endDate)) {
      // 1) get all car IDs
      const carIds = cars.map(c => c._id);

      // 2) get bookings that overlap with desired range
      const conflictingBookings = await Booking.find({
        car: { $in: carIds },
        status: { $in: ['pending', 'confirmed', 'ongoing'] },
        $or: [
          {
            pickUpDateTime: { $lt: endDate },
            dropDateTime:   { $gt: startDate }
          }
        ]
      }).select('car pickUpDateTime dropDateTime');

      const bookedCarIds = new Set(conflictingBookings.map(b => b.car.toString()));

      // 3) filter out booked cars
      cars = cars.filter(car => !bookedCarIds.has(car._id.toString()));
    }

    // ---- ADD DISTANCE & ESTIMATED PRICE ----
    const diffMs = (startDate && endDate) ? (endDate - startDate) : 0;
    const hours = diffMs > 0 ? diffMs / (1000 * 60 * 60) : 0;
    const days  = diffMs > 0 ? diffMs / (1000 * 60 * 60 * 24) : 0;

    const EARTH_RADIUS_KM = 6371;

    const toRad = (value) => (value * Math.PI) / 180;

    const calcDistanceKm = (lat1, lng1, lat2, lng2) => {
      const dLat = toRad(lat2 - lat1);
      const dLng = toRad(lng2 - lng1);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) *
          Math.cos(toRad(lat2)) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return EARTH_RADIUS_KM * c;
    };

    const lat = pickupLat ? parseFloat(pickupLat) : null;
    const lng = pickupLng ? parseFloat(pickupLng) : null;

    const formattedCars = cars.map(car => {
      // distance from pickup
      let distanceKm = null;
      if (
        lat != null &&
        lng != null &&
        car.location &&
        car.location.coordinates &&
        Array.isArray(car.location.coordinates.coordinates)
      ) {
        const [carLng, carLat] = car.location.coordinates.coordinates;
        distanceKm = calcDistanceKm(lat, lng, carLat, carLng);
      }

      // estimated price (basic rule like Zoomcar)
      let estimatedPrice = null;
      if (hours > 0) {
        const { hourly = 0, daily = 0 } = car.pricing || {};
        if (days < 1) {
          // short duration -> per hour
          estimatedPrice = Math.ceil(hours) * hourly;
        } else {
          // 1 day or more -> per day
          estimatedPrice = Math.ceil(days) * daily;
        }
      }

      return {
        ...car.toObject(),
        distanceKm: distanceKm ? Number(distanceKm.toFixed(1)) : null,
        estimatedPrice
      };
    });

    res.status(200).json({
      success: true,
      count: formattedCars.length,
      data: formattedCars
    });

  } catch (error) {
    console.error('searchCarsByLocation error:', error);
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message
    });
  }
}
// VERIFY OR REJECT CAR (ADMIN ONLY)
exports.verifyCar = async (req, res) => {
  try {
    const { status } = req.body; // expected values: 'verify' or 'reject'

    // check if admin
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admin can verify or reject cars",
      });
    }

    const car = await Car.findById(req.params.id);

    if (!car) {
      return res.status(404).json({
        success: false,
        message: "Car not found",
      });
    }

    if (status === "verify") {
      car.isVerified = true;
    } else if (status === "reject") {
      car.isVerified = false;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid status value. Use "verify" or "reject"',
      });
    }

    await car.save();

    res.status(200).json({
      success: true,
      message: `Car ${
        status === "verify" ? "verified" : "rejected"
      } successfully`,
      data: car,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};
// to update car location (owner or admin)
exports.updateCarLocation = async (req, res) => {
  try {
    const carId = req.params.id;
    const { lat, lng, address } = req.body;

    // Optional auth check: only owner or admin
    // if (req.user.role !== 'car_owner' && req.user.role !== 'admin') ...

    const car = await Car.findById(carId);
    if (!car) {
      return res.status(404).json({ message: 'Car not found' });
    }

    car.location.coordinates = {
      type: 'Point',
      coordinates: [parseFloat(lng), parseFloat(lat)],
    };

    if (address) car.location.address = address;

    await car.save();

    res.json({ message: 'Location updated', carLocation: car.location });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};


// Controller – getNearbyCars

exports.getNearbyCars = async (req, res) => {
  try {
    const {
      lat,
      lng,
      radiusKm = 15,
      startDate,
      endDate,
    } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({ message: 'lat and lng are required' });
    }

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'startDate and endDate are required' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    // Step 1: Geo query to find cars within radius (meters)
    const candidateCars = await Car.find({
      availability: true,
      'location.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)],
          },
          $maxDistance: Number(radiusKm) * 1000,
        },
      },
    }).lean();

    if (!candidateCars.length) {
      return res.json([]);
    }

    const carIds = candidateCars.map(c => c._id);

    // Step 2: remove cars which are already booked in that time range
    const overlappingBookings = await Booking.find({
      car: { $in: carIds },
      status: { $in: ['pending', 'confirmed', 'active'] },
      $or: [
        { startDate: { $lte: end, $gte: start } },
        { endDate: { $gte: start, $lte: end } },
        { startDate: { $lte: start }, endDate: { $gte: end } },
      ],
    }).select('car');

    const unavailableCarIds = new Set(overlappingBookings.map(b => String(b.car)));

    // Step 3: filter available + attach fare and distance info
    const availableCars = candidateCars
      .filter(c => !unavailableCarIds.has(String(c._id)))
      .map(car => {
        let fareInfo;
        try {
          fareInfo = calculateFare(car.pricing, start, end);
        } catch (e) {
          fareInfo = null;
        }

        return {
          ...car,
          fareInfo,
          // optional: distance is not auto-calculated here
          // you can calculate on frontend using haversine formula if needed
        };
      });

    res.json(availableCars);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};
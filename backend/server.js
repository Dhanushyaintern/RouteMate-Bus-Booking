
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/bus_booking_db";
const JWT_SECRET = process.env.JWT_SECRET || "routemate-local-secret-change-this";

app.use(cors({ origin: true }));
app.use(express.json());

// =================================================
// DATABASE MODELS
// =================================================

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  username: { type: String, unique: true, sparse: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  phone: String,
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ["admin", "staff", "user"],
    default: "user"
  }
}, { timestamps: true });

const busSchema = new mongoose.Schema({
  busName: { type: String, required: true },
  busNumber: { type: String, required: true, unique: true },
  busType: { type: String, default: "AC Sleeper" },
  from: { type: String, required: true },
  to: { type: String, required: true },
  departureTime: String,
  arrivalTime: String,
  fare: { type: Number, required: true },
  totalSeats: { type: Number, default: 40 },
  status: {
    type: String,
    enum: ["Active", "Inactive"],
    default: "Active"
  }
}, { timestamps: true });

const bookingSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  bus: { type: mongoose.Schema.Types.ObjectId, ref: "Bus", required: true },

  // Keep these fields for the React frontend table.
  busName: String,
  busNumber: String,

  passengerName: { type: String, required: true },
  passengerEmail: String,
  passengerPhone: String,

  from: { type: String, required: true },
  to: { type: String, required: true },

  journeyDate: { type: String, required: true },
  seatNumber: { type: String, required: true },
  amount: { type: Number, required: true },

  status: {
    type: String,
    enum: ["Pending", "Confirmed", "Cancelled"],
    default: "Confirmed"
  },
  paymentStatus: {
    type: String,
    enum: ["Pending", "Paid", "Failed", "Refunded"],
    default: "Pending"
  }
}, { timestamps: true });

const paymentSchema = new mongoose.Schema({
  booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true },
  amount: Number,
  method: { type: String, default: "Cash" },
  transactionId: String,
  status: { type: String, default: "Paid" }
}, { timestamps: true });

const scheduleSchema = new mongoose.Schema({
  bus: { type: mongoose.Schema.Types.ObjectId, ref: "Bus", required: true },
  travelDate: String,
  from: String,
  to: String,
  departureTime: String,
  arrivalTime: String,
  availableSeats: Number,
  status: { type: String, default: "Scheduled" }
}, { timestamps: true });

const User = mongoose.models.User || mongoose.model("User", userSchema);
const Bus = mongoose.models.Bus || mongoose.model("Bus", busSchema);
const Booking = mongoose.models.Booking || mongoose.model("Booking", bookingSchema);
const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);
const Schedule = mongoose.models.Schedule || mongoose.model("Schedule", scheduleSchema);

// =================================================
// HELPERS
// =================================================

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const validDate = date =>
  /^\d{4}-\d{2}-\d{2}$/.test(date || "") &&
  !Number.isNaN(Date.parse(date + "T00:00:00Z"));

const safeUser = user => ({
  id: user._id,
  name: user.name,
  username: user.username,
  email: user.email,
  phone: user.phone,
  role: user.role
});

const makeToken = user => jwt.sign(
  { id: user._id.toString(), role: user.role },
  JWT_SECRET,
  { expiresIn: "7d" }
);

// =================================================
// AUTH MIDDLEWARE
// =================================================

function auth(req, res, next) {
  const header = req.headers.authorization || "";

  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Please sign in first." });
  }

  try {
    req.user = jwt.verify(header.slice(7), JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({
      message: "Invalid or expired login session. Please sign in again."
    });
  }
}

const allowRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: "Permission denied." });
  }
  next();
};

// =================================================
// HEALTH CHECK
// =================================================

app.get("/", (req, res) => {
  res.json({ message: "RouteMate API running", status: "OK" });
});

// =================================================
// AUTHENTICATION
// =================================================

// User registration
app.post("/api/auth/register", asyncHandler(async (req, res) => {
  const { name, username, email, password, phone } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({
      message: "Please complete all required registration details."
    });
  }

  const existing = await User.findOne({
    $or: [
      { email: email.toLowerCase() },
      ...(username ? [{ username }] : [])
    ]
  });

  if (existing) {
    return res.status(409).json({
      message: "Email or username already exists."
    });
  }

  const user = await User.create({
    name,
    username,
    email: email.toLowerCase(),
    phone,
    password: await bcrypt.hash(password, 10),
    role: "user"
  });

  res.status(201).json({
    message: "Registration successful.",
    token: makeToken(user),
    user: safeUser(user)
  });
}));

// Login
app.post("/api/auth/login", asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  if ((!email && !username) || !password) {
    return res.status(400).json({
      message: "Email or username and password are required."
    });
  }

  const conditions = [];
  if (email) conditions.push({ email: email.toLowerCase() });
  if (username) conditions.push({ username });

  const user = await User.findOne({ $or: conditions });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({
      message: "Invalid username or password."
    });
  }

  res.json({
    message: "Login successful.",
    token: makeToken(user),
    user: safeUser(user)
  });
}));

// Current logged-in user
app.get("/api/auth/me", auth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select("-password");

  if (!user) {
    return res.status(404).json({ message: "User not found." });
  }

  res.json(safeUser(user));
}));

// =================================================
// BUS MANAGEMENT
// =================================================

// Get all buses
app.get("/api/buses", auth, asyncHandler(async (req, res) => {
  const buses = await Bus.find().sort({ createdAt: -1 });
  res.json(buses);
}));

// Get one bus
app.get("/api/buses/:id", auth, asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);

  if (!bus) {
    return res.status(404).json({ message: "Bus not found." });
  }

  res.json(bus);
}));

// Add bus
app.post("/api/buses", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const bus = await Bus.create(req.body);

    res.status(201).json({
      message: "Bus added successfully.",
      bus
    });
  })
);

// Edit bus
app.put("/api/buses/:id", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const bus = await Bus.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!bus) {
      return res.status(404).json({ message: "Bus not found." });
    }

    res.json({ message: "Bus updated successfully.", bus });
  })
);

// Delete bus
app.delete("/api/buses/:id", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const bus = await Bus.findById(req.params.id);

    if (!bus) {
      return res.status(404).json({ message: "Bus not found." });
    }

    const hasBookings = await Booking.exists({
      bus: bus._id,
      status: { $ne: "Cancelled" }
    });

    if (hasBookings) {
      return res.status(409).json({
        message: "This bus has bookings. Change its status to Inactive instead."
      });
    }

    await bus.deleteOne();
    res.json({ message: "Bus deleted successfully." });
  })
);

// Seat availability
app.get("/api/buses/:id/availability", auth,
  asyncHandler(async (req, res) => {
    const { travelDate } = req.query;

    if (!validDate(travelDate)) {
      return res.status(400).json({ message: "Invalid travel date." });
    }

    const bus = await Bus.findById(req.params.id);

    if (!bus || bus.status !== "Active") {
      return res.status(404).json({ message: "Bus unavailable." });
    }

    const bookings = await Booking.find({
      bus: bus._id,
      journeyDate: travelDate,
      status: { $ne: "Cancelled" }
    }).select("seatNumber");

    const bookedSeats = bookings.map(b => String(b.seatNumber));

    const availableSeats = Array.from(
      { length: bus.totalSeats },
      (_, i) => String(i + 1)
    ).filter(seat => !bookedSeats.includes(seat));

    res.json({
      busName: bus.busName,
      busNumber: bus.busNumber,
      totalSeats: bus.totalSeats,
      fare: bus.fare,
      bookedSeats,
      availableSeats,
      remainingSeats: availableSeats.length
    });
  })
);

// =================================================
// BOOKING MANAGEMENT
// =================================================

// Get bookings
app.get("/api/bookings", auth, asyncHandler(async (req, res) => {
  const filter = {};

  if (req.user.role === "user") {
    filter.user = req.user.id;
  }

  const bookings = await Booking.find(filter)
    .sort({ createdAt: -1 });

  res.json(bookings);
}));

// Add booking - compatible with your React frontend
app.post("/api/bookings", auth, asyncHandler(async (req, res) => {
  const {
    bus,
    busNumber,
    passengerName,
    passengerEmail,
    passengerPhone,
    from,
    to,
    journeyDate,
    travelDate,
    seatNumber
  } = req.body;

  const date = journeyDate || travelDate;

  if (
    !passengerName ||
    !from ||
    !to ||
    !validDate(date) ||
    seatNumber === undefined ||
    seatNumber === ""
  ) {
    return res.status(400).json({
      message: "Please complete all required booking details."
    });
  }

  // Accept either the MongoDB bus ID or the bus number.
  let busDoc = null;

  if (bus && mongoose.isValidObjectId(bus)) {
    busDoc = await Bus.findById(bus);
  } else if (busNumber) {
    busDoc = await Bus.findOne({ busNumber });
  }

  if (!busDoc || busDoc.status !== "Active") {
    return res.status(404).json({
      message: "Selected bus is unavailable. Please refresh the bus list."
    });
  }

  const seat = String(seatNumber);
  const seatValue = Number(seat);

  if (
    !Number.isInteger(seatValue) ||
    seatValue < 1 ||
    seatValue > busDoc.totalSeats
  ) {
    return res.status(400).json({ message: "Invalid seat number." });
  }

  const duplicate = await Booking.findOne({
    bus: busDoc._id,
    journeyDate: date,
    seatNumber: seat,
    status: { $ne: "Cancelled" }
  });

  if (duplicate) {
    return res.status(409).json({
      message: "This seat is already booked. Select another seat."
    });
  }

  const booking = await Booking.create({
    user: req.user.id,
    bus: busDoc._id,
    busName: busDoc.busName,
    busNumber: busDoc.busNumber,
    passengerName,
    passengerEmail,
    passengerPhone,
    from: busDoc.from,
    to: busDoc.to,
    journeyDate: date,
    seatNumber: seat,
    amount: busDoc.fare,
    status: "Confirmed",
    paymentStatus: "Pending"
  });

  res.status(201).json({
    message: "Booking created successfully.",
    booking
  });
}));

// Update booking
app.put("/api/bookings/:id", auth, allowRoles("admin", "staff"),
  asyncHandler(async (req, res) => {
    const { status } = req.body;

    if (!["Pending", "Confirmed", "Cancelled"].includes(status)) {
      return res.status(400).json({ message: "Invalid booking status." });
    }

    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    res.json({ message: "Booking updated.", booking });
  })
);

// Delete booking
app.delete("/api/bookings/:id", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const booking = await Booking.findByIdAndDelete(req.params.id);

    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    res.json({ message: "Booking deleted successfully." });
  })
);

// =================================================
// STAFF MANAGEMENT
// =================================================

app.get("/api/staff", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const staff = await User.find({ role: "staff" })
      .select("-password")
      .sort({ createdAt: -1 });

    res.json(staff);
  })
);

// Create staff
app.post("/api/staff", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const { name, username, email, password, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Name, email and password are required."
      });
    }

    const existing = await User.findOne({
      $or: [
        { email: email.toLowerCase() },
        ...(username ? [{ username }] : [])
      ]
    });

    if (existing) {
      return res.status(409).json({
        message: "Email or username already exists."
      });
    }

    const staff = await User.create({
      name,
      username,
      email: email.toLowerCase(),
      phone,
      password: await bcrypt.hash(password, 10),
      role: "staff"
    });

    res.status(201).json({
      message: "Staff registered successfully.",
      user: safeUser(staff)
    });
  })
);

// =================================================
// USER MANAGEMENT
// =================================================

app.get("/api/users", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const users = await User.find({ role: "user" })
      .select("-password")
      .sort({ createdAt: -1 });

    res.json(users);
  })
);

app.delete("/api/users/:id", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === req.user.id) {
      return res.status(400).json({
        message: "You cannot delete your own account."
      });
    }

    const user = await User.findByIdAndDelete(req.params.id);

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    res.json({ message: "User deleted successfully." });
  })
);

// =================================================
// DASHBOARD
// =================================================

app.get("/api/dashboard", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const totalBuses = await Bus.countDocuments();
    const totalBookings = await Booking.countDocuments();
    const totalUsers = await User.countDocuments({ role: "user" });
    const totalStaff = await User.countDocuments({ role: "staff" });

    const revenueResult = await Payment.aggregate([
      { $match: { status: "Paid" } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]);

    const revenue = revenueResult[0]?.total || 0;

    // Both naming formats are provided for compatibility.
    res.json({
      totalBuses,
      totalBookings,
      totalUsers,
      totalStaff,
      revenue,
      buses: totalBuses,
      bookings: totalBookings,
      users: totalUsers,
      staff: totalStaff
    });
  })
);

// =================================================
// SCHEDULE MANAGEMENT
// =================================================

app.get("/api/schedules", auth, asyncHandler(async (req, res) => {
  const schedules = await Schedule.find()
    .populate("bus", "busName busNumber")
    .sort({ travelDate: 1 });

  res.json(schedules);
}));

app.post("/api/schedules", auth, allowRoles("admin", "staff"),
  asyncHandler(async (req, res) => {
    const bus = await Bus.findById(req.body.bus);

    if (!bus) {
      return res.status(404).json({ message: "Bus not found." });
    }

    const schedule = await Schedule.create({
      ...req.body,
      availableSeats: Math.min(
        Number(req.body.availableSeats ?? bus.totalSeats),
        bus.totalSeats
      )
    });

    res.status(201).json({
      message: "Schedule created successfully.",
      schedule
    });
  })
);

app.put("/api/schedules/:id", auth, allowRoles("admin", "staff"),
  asyncHandler(async (req, res) => {
    const schedule = await Schedule.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!schedule) {
      return res.status(404).json({ message: "Schedule not found." });
    }

    res.json({ message: "Schedule updated.", schedule });
  })
);

app.delete("/api/schedules/:id", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const schedule = await Schedule.findByIdAndDelete(req.params.id);

    if (!schedule) {
      return res.status(404).json({ message: "Schedule not found." });
    }

    res.json({ message: "Schedule deleted.", schedule });
  })
);

// =================================================
// PAYMENT MANAGEMENT
// =================================================

app.get("/api/payments", auth, allowRoles("admin", "staff"),
  asyncHandler(async (req, res) => {
    const payments = await Payment.find()
      .populate({
        path: "booking",
        select: "passengerName busName busNumber journeyDate"
      })
      .sort({ createdAt: -1 });

    res.json(payments);
  })
);

app.post("/api/payments", auth, asyncHandler(async (req, res) => {
  const { booking: bookingId, method } = req.body;

  const booking = await Booking.findById(bookingId);

  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (
    req.user.role === "user" &&
    String(booking.user) !== req.user.id
  ) {
    return res.status(403).json({
      message: "You cannot pay for another user's booking."
    });
  }

  if (booking.status === "Cancelled") {
    return res.status(400).json({
      message: "Cancelled bookings cannot be paid."
    });
  }

  if (booking.paymentStatus === "Paid") {
    return res.status(409).json({
      message: "Booking is already paid."
    });
  }

  const payment = await Payment.create({
    booking: booking._id,
    amount: booking.amount,
    method: method || "Cash",
    status: "Paid"
  });

  booking.paymentStatus = "Paid";
  booking.status = "Confirmed";
  await booking.save();

  res.status(201).json({
    message: "Payment successful. Booking confirmed.",
    payment,
    booking
  });
}));

// =================================================
// DAILY REPORTS
// =================================================

app.get("/api/reports/daily", auth, allowRoles("admin"),
  asyncHandler(async (req, res) => {
    const reports = await Booking.aggregate([
      {
        $group: {
          _id: "$journeyDate",
          bookings: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [
                { $eq: ["$paymentStatus", "Paid"] },
                "$amount",
                0
              ]
            }
          }
        }
      },
      { $sort: { _id: -1 } }
    ]);

    res.json(reports);
  })
);

// =================================================
// ERROR HANDLER
// =================================================

app.use((err, req, res, next) => {
  console.error("API error:", err);

  if (err.code === 11000) {
    return res.status(409).json({
      message: "This record already exists."
    });
  }

  if (err.name === "ValidationError") {
    return res.status(400).json({ message: err.message });
  }

  if (err.name === "CastError") {
    return res.status(400).json({ message: "Invalid record ID." });
  }

  res.status(500).json({
    message: err.message || "Internal server error."
  });
});

// =================================================
// CREATE DEFAULT ADMIN WITHOUT DELETING EXISTING DATA
// =================================================

async function createDefaultAdmin() {
  const email = (process.env.ADMIN_EMAIL || "admin@routemate.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "Admin@123";

  const existing = await User.findOne({ email });

  if (existing) {
    console.log("Admin account already exists:", email);
    return;
  }

  await User.create({
    name: "RouteMate Admin",
    username: "admin",
    email,
    password: await bcrypt.hash(password, 10),
    role: "admin"
  });

  console.log("Default admin account created:", email);
}

// =================================================
// CONNECT MONGODB AND START SERVER
// =================================================

mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log("MongoDB connected successfully.");

    await createDefaultAdmin();

    app.listen(PORT, () => {
      console.log(`RouteMate API running at http://localhost:${PORT}`);
    });
  })
  .catch(error => {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  });

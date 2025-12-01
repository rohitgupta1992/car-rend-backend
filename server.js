
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const carAvailabilityRoutes = require('./routes/owner/carAvailabilityRoutes');
const earningsRoutes = require('./routes/owner/earningsRoutes');
const adminEarningsRoutes = require('./routes/admin/AdminEarningRoutes');
const ownerDashboardRoutes = require('./routes/owner/ownerDashboardRoutes');

//hwwww
dotenv.config();
const connectDB = require('./config/database');
connectDB();

const app = express();

// ✅ Fully open CORS setup
app.use(
  cors({
    origin: [
      'https://zoomridecarss.onrender.com', // ✅ deployed frontend
      'http://localhost:3000',
      "http://localhost:3001",
      "http://localhost:5173"              // ✅ local development
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Disposition'],
    credentials: true, // optional — allows cookies/auth headers if needed
  })
);

// Allow preflight requests
app.options(/.*/, cors());

// Socket.io setup
const server = http.createServer(app);

const io = new Server(server, {
  // cors: { origin: '*' } // tighten origin in production
  cors: { origin: "http://localhost:3000", methods: ["GET","POST"], credentials: true }
});

// Map userId -> socketId (one-to-one simple approach)
const userSockets = new Map();

io.on('connection', (socket) => {
  // client should emit 'init' with its userId after connecting
  socket.on('init', (userId) => {
    if (userId) userSockets.set(userId, socket.id);
  });

  socket.on('disconnect', () => {
    // remove socket id from map
    for (const [uid, sid] of userSockets.entries()) {
      if (sid === socket.id) userSockets.delete(uid);
    }
  });
});

// export helpers
module.exports = { io, userSockets, server, app };


// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/cars', require('./routes/cars'));
app.use('/api/users', require('./routes/users'));
app.use('/api/upload', require('./routes/upload'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/admin', require('./routes/admin'));
app.use("/api/owner/request", require("./routes/owner/ownerRequestRoute"));
app.use('/api/cars/availability', carAvailabilityRoutes);
app.use('/api/earnings', earningsRoutes);
app.use('/api/deposits', require('./routes/owner/depositRoutes'));
app.use('/api/finance', require('./routes/owner/financeRoutes'));
app.use('/api/admin/earnings', adminEarningsRoutes);
app.use('/api/owner/dashboard', ownerDashboardRoutes);

app.get('/', (req, res) => {
  res.json({
    message: '🚗 Car Rental API is running...',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use(require('./middleware/errorHandler'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));

process.on('unhandledRejection', (err) => {
  console.log(`❌ Error: ${err.message}`);
  process.exit(1);
});

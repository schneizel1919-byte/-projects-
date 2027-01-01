require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { initSocketServer } = require('./socket/socketServer');

// Rotalar
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const projectRoutes = require('./routes/projectRoutes');
const trackRoutes = require('./routes/trackRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const guestRoutes = require('./routes/guestRoutes');
const socialRoutes = require('./routes/socialRoutes');
const path = require('path');

// Veritabanına bağlan
connectDB();

const app = express();

// --- Middleware ---
const corsOptions = {
  origin: process.env.CLIENT_URL || ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));


// --- API Rotaları ---
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tracks', trackRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/guest', guestRoutes);
app.use('/api/social', socialRoutes);

// Uploads klasörünü tarayıcıya aç (CORS destekli Web Audio API için)
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  setHeaders: (res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
}));

// Kök sağlık kontrolü
app.get('/', (req, res) => {
  res.json({ message: '🎵 [projects] API is running...' });
});

// --- Hata Yönetimi ---
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const httpServer = http.createServer(app);
initSocketServer(httpServer, corsOptions);

httpServer.listen(PORT, () => {
  console.log(`🚀 Server running in ${process.env.NODE_ENV} mode on port ${PORT} (HTTP + Socket.io)`);
});

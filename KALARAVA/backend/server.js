import dotenv from "dotenv";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { connectDB, isDbConnected } from "./config/db.js";
import { initSocket } from "./socket/socket.js";
import { sanitizeRequestMiddleware } from "./utils/sanitize.js";
import { notFoundHandler, errorHandler } from "./middleware/errorMiddleware.js";

import authRoutes from "./routes/authRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import registrationRoutes from "./routes/registrationRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import sportsScoreRoutes from "./routes/sportsScoreRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import certificateRoutes from "./routes/certificateRoutes.js";
import collegeRoutes from "./routes/collegeRoutes.js";
import chatbotRoutes from "./routes/chatbotRoutes.js";
import feedbackRoutes from "./routes/feedbackRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, ".env") });

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)
      ) {
        callback(null, true);
        return;
      }
      callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

// Razorpay webhook needs raw JSON buffer for signature verification
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitizeRequestMiddleware);

// Static uploaded images
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Health endpoint
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    database: isDbConnected() ? "connected" : "disconnected",
    driver: "mysql2",
    dbName: process.env.DB_NAME || "kalarava_db",
  });
});

// Require live MySQL connection for API endpoints
app.use("/api", (req, res, next) => {
  if (req.path === "/health") return next();
  if (!isDbConnected()) {
    return res.status(503).json({
      message: "MySQL database is not connected. Verify MySQL is running and DB_* env variables are set.",
    });
  }
  next();
});

app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/registrations", registrationRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/sports-scores", sportsScoreRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/colleges", collegeRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/feedback", feedbackRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

initSocket(server, allowedOrigins);

const PORT = Number(process.env.PORT) || 5000;

const start = async () => {
  try {
    await connectDB();
  } catch (err) {
    console.warn(`MySQL connection warning: ${err.message}`);
  }

  server.listen(PORT, () => {
    console.log(`KALARAVA MySQL backend running on http://localhost:${PORT}`);
  });
};

start();

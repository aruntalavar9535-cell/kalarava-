import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Registration from "../models/Registration.js";
import { getJwtSecret } from "../middleware/authMiddleware.js";

let ioInstance = null;

export const initSocket = (httpServer, allowedOrigins) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)
        ) {
          callback(null, true);
          return;
        }
        callback(new Error("Socket CORS not allowed"));
      },
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

      if (!token) {
        // Public connection: only permitted to receive live sports scoreboard broadcasts
        socket.user = null;
        return next();
      }

      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id).select("_id fullName role isActive").lean();

      if (!user || !user.isActive) {
        socket.user = null;
        return next();
      }

      socket.user = user;
      next();
    } catch (_err) {
      socket.user = null;
      next();
    }
  });

  ioInstance.on("connection", async (socket) => {
    socket.join("sports:live");

    if (!socket.user) return;

    const userId = String(socket.user._id);
    socket.join(`user:${userId}`);
    socket.join(`role:${socket.user.role}`);

    if (socket.user.role === "student") {
      const regs = await Registration.find({
        student: socket.user._id,
        registrationStatus: { $ne: "Cancelled" },
      })
        .select("event")
        .lean();
      for (const r of regs) {
        socket.join(`event:${String(r.event)}`);
      }
    }

    socket.on("join-event-room", (eventId) => {
      if (eventId) socket.join(`event:${String(eventId)}`);
    });
  });

  return ioInstance;
};

export const getIO = () => ioInstance;

export const emitNotificationToUser = (userId, notification) => {
  if (!ioInstance) return;
  ioInstance.to(`user:${String(userId)}`).emit("notification:new", notification);
};

export const emitNotificationToUsers = (notifications) => {
  if (!ioInstance || !Array.isArray(notifications)) return;
  for (const n of notifications) {
    ioInstance.to(`user:${String(n.recipient)}`).emit("notification:new", n);
  }
};

export const emitSportsScoreUpdate = (action, score) => {
  if (!ioInstance) return;
  ioInstance.to("sports:live").emit("sports:score-update", { action, score });
};

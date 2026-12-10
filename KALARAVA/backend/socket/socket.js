import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { query, queryOne } from "../config/db.js";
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
        socket.user = null;
        return next();
      }

      const decoded = jwt.verify(token, getJwtSecret());
      const user = await queryOne(
        "SELECT id, college_id, full_name, role, is_active FROM users WHERE id = ? LIMIT 1",
        [decoded.id]
      );

      if (!user || !user.is_active) {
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

    const userId = String(socket.user.id);
    socket.join(`user:${userId}`);
    socket.join(`role:${socket.user.role}`);
    if (socket.user.college_id) {
      socket.join(`college:${socket.user.college_id}`);
    }

    if (socket.user.role === "student") {
      try {
        const regs = await query(
          "SELECT event_id FROM registrations WHERE student_id = ? AND registration_status != 'Cancelled'",
          [socket.user.id]
        );
        for (const r of regs) {
          socket.join(`event:${String(r.event_id)}`);
        }
      } catch {
        // ignore if table not initialized yet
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
    ioInstance.to(`user:${String(n.recipient || n.recipient_id)}`).emit("notification:new", n);
  }
};

export const emitSportsScoreUpdate = (action, score) => {
  if (!ioInstance) return;
  ioInstance.to("sports:live").emit("sports:score-update", { action, score });
};

export const emitPaymentEvent = (eventName, { userId, collegeId, payload }) => {
  if (!ioInstance) return;
  if (userId) ioInstance.to(`user:${String(userId)}`).emit(eventName, payload);
  if (collegeId) ioInstance.to(`college:${String(collegeId)}`).emit(eventName, payload);
  ioInstance.to("role:super_admin").emit(eventName, payload);
};

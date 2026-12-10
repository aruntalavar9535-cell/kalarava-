import express from "express";
import {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsRead,
  sendNotification,
} from "../controllers/notificationController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/", protect, authorizeRoles("student"), getMyNotifications);
router.put("/read-all", protect, authorizeRoles("student"), markAllNotificationsRead);
router.put("/:id/read", protect, authorizeRoles("student"), markNotificationAsRead);
router.post("/send", protect, authorizeRoles("admin", "super_admin"), sendNotification);

export default router;

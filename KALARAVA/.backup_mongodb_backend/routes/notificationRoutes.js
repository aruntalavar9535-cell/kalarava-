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

router.get("/", protect, getMyNotifications);
router.put("/read-all", protect, markAllNotificationsRead);
router.put("/:id/read", protect, markNotificationAsRead);
router.post("/send", protect, authorizeRoles("admin"), sendNotification);

export default router;

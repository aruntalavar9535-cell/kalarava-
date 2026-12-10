import express from "express";
import {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventMeta,
} from "../controllers/eventController.js";
import { getEventFeedback, submitEventFeedback } from "../controllers/feedbackController.js";
import { protect, optionalAuth } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.get("/meta/options", getEventMeta);
router.get("/", optionalAuth, getEvents);
router.get("/:id", optionalAuth, getEventById);
router.get("/:eventId/feedback", getEventFeedback);
router.post("/:eventId/feedback", protect, authorizeRoles("student"), submitEventFeedback);
router.post("/", protect, authorizeRoles("admin", "super_admin"), uploadImage.single("image"), createEvent);
router.put("/:id", protect, authorizeRoles("admin", "super_admin"), uploadImage.single("image"), updateEvent);
router.delete("/:id", protect, authorizeRoles("admin", "super_admin"), deleteEvent);

export default router;

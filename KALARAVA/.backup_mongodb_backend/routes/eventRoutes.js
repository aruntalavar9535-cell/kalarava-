import express from "express";
import {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventMeta,
  submitEventFeedback,
  getEventFeedback,
} from "../controllers/eventController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.get("/meta/options", getEventMeta);
router.get("/", getEvents);
router.get("/:id", getEventById);
router.get("/:id/feedback", getEventFeedback);
router.post("/:id/feedback", protect, authorizeRoles("student"), submitEventFeedback);
router.post("/", protect, authorizeRoles("admin"), uploadImage.single("image"), createEvent);
router.put("/:id", protect, authorizeRoles("admin"), uploadImage.single("image"), updateEvent);
router.delete("/:id", protect, authorizeRoles("admin"), deleteEvent);

export default router;

import express from "express";
import {
  getEventFeedback,
  submitEventFeedback,
  getMyFeedback,
  getAdminFeedback,
  moderateFeedback,
  deleteFeedback,
} from "../controllers/feedbackController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/event/:eventId", getEventFeedback);
router.post("/event/:eventId", protect, authorizeRoles("student"), submitEventFeedback);
router.get("/mine", protect, authorizeRoles("student"), getMyFeedback);
router.get("/admin", protect, authorizeRoles("admin", "super_admin"), getAdminFeedback);
router.put("/:id/moderate", protect, authorizeRoles("admin", "super_admin"), moderateFeedback);
router.delete("/:id", protect, authorizeRoles("admin", "super_admin"), deleteFeedback);

export default router;

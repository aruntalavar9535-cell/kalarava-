import express from "express";
import {
  joinEvent,
  getMyRegistrations,
  getRegistrationsByEvent,
  updateRegistrationStatus,
  updateRegistrationTeam,
} from "../controllers/registrationController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.post("/:eventId", protect, authorizeRoles("student"), uploadImage.single("teamLogo"), joinEvent);
router.get("/my-events", protect, authorizeRoles("student"), getMyRegistrations);
router.put("/:id/team", protect, authorizeRoles("student"), uploadImage.single("teamLogo"), updateRegistrationTeam);
router.get("/event/:eventId", protect, authorizeRoles("admin", "super_admin"), getRegistrationsByEvent);
router.put("/:id/status", protect, authorizeRoles("admin", "super_admin"), updateRegistrationStatus);

export default router;

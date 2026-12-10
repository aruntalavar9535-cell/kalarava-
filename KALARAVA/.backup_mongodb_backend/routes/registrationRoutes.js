import express from "express";
import {
  joinEvent,
  getMyRegistrations,
  getRegistrationsByEvent,
  updateRegistrationStatus,
} from "../controllers/registrationController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post("/:eventId", protect, authorizeRoles("student"), joinEvent);
router.get("/my-events", protect, authorizeRoles("student"), getMyRegistrations);
router.get("/event/:eventId", protect, authorizeRoles("admin"), getRegistrationsByEvent);
router.put("/:id/status", protect, authorizeRoles("admin"), updateRegistrationStatus);

export default router;

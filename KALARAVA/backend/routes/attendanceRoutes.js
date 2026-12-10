import express from "express";
import { scanQrAttendance, getEventAttendanceReport } from "../controllers/attendanceController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("admin", "super_admin"));

router.post("/scan", scanQrAttendance);
router.get("/event/:eventId", getEventAttendanceReport);

export default router;

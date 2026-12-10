import express from "express";
import {
  getAdminDashboard,
  getAllStudents,
  toggleStudentStatus,
  updateStudentUsn,
  getAdminPayments,
  getAdminReports,
} from "../controllers/adminController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.use(protect, authorizeRoles("admin", "super_admin"));

router.get("/dashboard", getAdminDashboard);
router.get("/students", getAllStudents);
router.put("/students/:id/toggle", toggleStudentStatus);
router.put("/students/:id/usn", updateStudentUsn);
router.get("/payments", getAdminPayments);
router.get("/reports", getAdminReports);

export default router;

import express from "express";
import {
  getPublicColleges,
  listAllColleges,
  createCollege,
  updateCollege,
  createCollegeAdmin,
  listCollegeAdmins,
} from "../controllers/collegeController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.get("/public", getPublicColleges);
router.get("/", protect, authorizeRoles("super_admin"), listAllColleges);
router.get("/admins", protect, authorizeRoles("super_admin"), listCollegeAdmins);
router.post("/", protect, authorizeRoles("super_admin"), uploadImage.single("logo"), createCollege);
router.put("/:id", protect, authorizeRoles("super_admin"), uploadImage.single("logo"), updateCollege);
router.post("/:id/admin", protect, authorizeRoles("super_admin"), createCollegeAdmin);

export default router;

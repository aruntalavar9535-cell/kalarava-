import express from "express";
import {
  generateCertificates,
  getMyCertificates,
  getAdminCertificates,
  downloadCertificatePdf,
} from "../controllers/certificateController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/mine", protect, authorizeRoles("student"), getMyCertificates);
router.get("/admin", protect, authorizeRoles("admin", "super_admin"), getAdminCertificates);
router.post("/generate", protect, authorizeRoles("admin", "super_admin"), generateCertificates);
router.get("/:id/download", protect, downloadCertificatePdf);

export default router;

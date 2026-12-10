import express from "express";
import {
  registerStudent,
  studentLogin,
  adminLogin,
  getCurrentUser,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authRateLimiter } from "../middleware/rateLimitMiddleware.js";

const router = express.Router();

router.post("/register", authRateLimiter, registerStudent);
router.post("/student/login", authRateLimiter, studentLogin);
router.post("/admin/login", authRateLimiter, adminLogin);
router.get("/me", protect, getCurrentUser);

export default router;

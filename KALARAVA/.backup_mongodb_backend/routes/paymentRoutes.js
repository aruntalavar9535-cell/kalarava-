import express from "express";
import {
  createPaymentOrder,
  verifyPayment,
  razorpayWebhook,
  getMyPaymentHistory,
  getPaymentSettings,
  updatePaymentSettings,
  submitUpiPayment,
  verifyManualPayment,
} from "../controllers/paymentController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

// Webhook uses raw body parsed in server.js
router.post("/webhook", razorpayWebhook);
router.get("/settings", getPaymentSettings);
router.put("/settings", protect, authorizeRoles("admin"), updatePaymentSettings);
router.post("/create-order", protect, authorizeRoles("student"), createPaymentOrder);
router.post("/verify", protect, authorizeRoles("student"), verifyPayment);
router.post("/submit-upi", protect, authorizeRoles("student"), submitUpiPayment);
router.put("/:id/verify-manual", protect, authorizeRoles("admin"), verifyManualPayment);
router.get("/history", protect, authorizeRoles("student"), getMyPaymentHistory);

export default router;

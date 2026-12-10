import express from "express";
import {
  createPaymentOrder,
  createUpiIntent,
  verifyPayment,
  razorpayWebhook,
  getMyPaymentHistory,
  getPaymentStatusById,
  getAdminTransactions,
  downloadPaymentReceipt,
  getPaymentSettings,
  updatePaymentSettings,
  submitUpiPayment,
  verifyManualPayment,
  refundPayment,
} from "../controllers/paymentController.js";
import { protect, optionalAuth } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { paymentRateLimiter } from "../middleware/rateLimitMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

// Raw JSON body parsed in server.js before express.json()
router.post("/webhook", razorpayWebhook);

router.get("/settings", optionalAuth, getPaymentSettings);
router.put(
  "/settings",
  protect,
  authorizeRoles("admin", "super_admin"),
  uploadImage.single("qrCode"),
  updatePaymentSettings
);

router.post("/create-order", protect, authorizeRoles("student"), paymentRateLimiter, createPaymentOrder);
router.post("/upi-intent", protect, authorizeRoles("student"), paymentRateLimiter, createUpiIntent);
router.post("/verify", protect, authorizeRoles("student"), paymentRateLimiter, verifyPayment);
router.post(
  "/submit-upi",
  protect,
  authorizeRoles("student"),
  paymentRateLimiter,
  uploadImage.single("proofImage"),
  submitUpiPayment
);

router.get("/history", protect, authorizeRoles("student"), getMyPaymentHistory);
router.get("/status/:paymentId", protect, getPaymentStatusById);
router.get("/receipt/:paymentId", protect, downloadPaymentReceipt);

router.get("/admin/transactions", protect, authorizeRoles("admin", "super_admin"), getAdminTransactions);
router.put("/:id/verify-manual", protect, authorizeRoles("admin", "super_admin"), verifyManualPayment);
router.put("/:id/refund", protect, authorizeRoles("admin", "super_admin"), refundPayment);

export default router;

import express from "express";
import { getProfile, updateProfile } from "../controllers/profileController.js";
import { protect } from "../middleware/authMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.get("/", protect, getProfile);
router.put(
  "/",
  protect,
  uploadImage.fields([
    { name: "profileImage", maxCount: 1 },
    { name: "teamLogo", maxCount: 1 },
  ]),
  updateProfile
);

export default router;

import express from "express";
import { askChatbot } from "../controllers/chatbotController.js";
import { optionalAuth } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/ask", optionalAuth, askChatbot);

export default router;

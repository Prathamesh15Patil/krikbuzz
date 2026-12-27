import { Router } from "express";

import { sendMessage } from "../controllers/chat.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";

const router = Router();

router.route("/:id/chat").post(verifyJWT, sendMessage);

export default router;

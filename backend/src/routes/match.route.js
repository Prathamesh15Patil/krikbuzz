import { Router } from "express";

import {
  askMatch,
  getBalls,
  getLeaderboard,
  getMatches,
  simulate,
  submitPrediction,
} from "../controllers/match.controller.js";
import { verifyAdmin, verifyJWT } from "../middleware/auth.middleware.js";

const router = Router();

router.route("/").get(getMatches);
router.route("/:id/balls").get(getBalls);
router.route("/:id/ask").post(verifyJWT, askMatch);
router.route("/:id/predictions").post(verifyJWT, submitPrediction);
router.route("/:id/leaderboard").get(getLeaderboard);
router.route("/:id/simulate").post(verifyJWT, verifyAdmin, simulate);

export default router;

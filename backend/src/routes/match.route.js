import { Router } from "express";

import { getBalls, getMatches } from "../controllers/match.controller.js";

const router = Router();

router.route("/").get(getMatches);
router.route("/:id/balls").get(getBalls);

export default router;

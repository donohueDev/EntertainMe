import express from "express";
import { animeController } from "../controllers/animeController";
import { requireCronSecret } from "../middleware/requireCronSecret";

const router = express.Router();

// Maintenance: fetch and insert anime from the Tenrai API (cron secret in production)
router.post("/anime", requireCronSecret, animeController.loadAnimeFromApi);

// GET all anime
router.get("/", animeController.getAllAnime);

// GET top 50 anime (must be before :slug)
router.get("/top", animeController.getTop50Anime);

// Search anime by query
router.get("/search", animeController.searchAnime);

// GET anime by slug
router.get("/:slug", animeController.getAnimeBySlug);

// Maintenance: refresh top anime (cron secret in production)
router.post("/update-top-anime", requireCronSecret, animeController.updateTopAnime);

export default router;

import "dotenv/config";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import { config, validateConfig } from "./config";
import { startCareerStatsJob } from "./jobs/refresh-career-stats";
import { startProfileRefreshJob } from "./jobs/refresh-profiles";
import { startSettlementJob } from "./jobs/settle-challenges";
import { loadUser } from "./lib/session";
import adminRouter from "./routes/admin";
import authRouter from "./routes/auth";
import challengesRouter from "./routes/challenges";
import friendsRouter from "./routes/friends";
import imagesRouter from "./routes/images";
import medalsRouter from "./routes/medals";
import leaderboardRouter from "./routes/leaderboard";
import activityRouter from "./routes/activity";
import notificationsRouter from "./routes/notifications";
import playersRouter from "./routes/players";
import pointsRouter from "./routes/points";
import rotatingChallengesRouter from "./routes/rotating-challenges";

validateConfig();

const app = express();

// Middleware that runs on every request, in this order:
app.use(express.json()); // parse JSON request bodies into req.body
app.use(cookieParser()); // parse the Cookie header into req.cookies
app.use(loadUser); // if the session cookie is valid, set req.user

// The API. Each router handles one area; see src/routes/.
app.use("/api/auth", authRouter);
app.use("/auth", authRouter); // for /auth/callback, the redirect URI registered in Azure
app.use("/api/friends", friendsRouter);
app.use("/api/challenges", challengesRouter);
app.use("/api/players", playersRouter);
app.use("/api/medals", medalsRouter);
app.use("/api/images", imagesRouter);
app.use("/api/admin", adminRouter);
app.use("/api/rotating-challenges", rotatingChallengesRouter);
app.use("/api/points", pointsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/leaderboard", leaderboardRouter);
app.use("/api/activity", activityRouter);

// Last stop for any error a route throws (Express 5 also catches rejected
// promises from async handlers and sends them here). Log the details, send
// the browser a generic message: errors can contain things it shouldn't see.
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong." });
});

app.listen(config.server.port, () => {
  console.log(`Server running at http://localhost:${config.server.port}`);
  startSettlementJob();
  startProfileRefreshJob();
  startCareerStatsJob();
});

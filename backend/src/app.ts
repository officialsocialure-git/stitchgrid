import express from "express";
import path from "path";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { createHash } from "node:crypto";
import { env } from "./config/env";
import healthRoutes from "./routes/health.routes";
import authRoutes from "./routes/auth.routes";
import marketplaceRoutes from "./routes/marketplace.routes";
import workflowRoutes from "./routes/workflow.routes";
import adminRoutes from "./routes/admin.routes";
import paymentRoutes from "./routes/payment.routes";
import { errorHandler, notFound } from "./middleware/error";

const app = express();
// Render runs this service behind one trusted reverse proxy.
// This preserves correct client IP detection for express-rate-limit.
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(compression());
const allowedOrigins = new Set([
  ...env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean),
  "https://stitchgrid-three.vercel.app",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
]);

const isLocalhostOrigin = (origin: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

const isVercelOrigin = (origin: string) =>
  /^https:\/\/[a-zA-Z0-9_-]+\.vercel\.app$/.test(origin);

app.use(
  cors({
    origin: (origin, callback) => {
      // Requests without an Origin header or matching allowed origins, localhost in dev, or any vercel.app deployment
      if (!origin || env.NODE_ENV !== "production" || allowedOrigins.has(origin) || isLocalhostOrigin(origin) || isVercelOrigin(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    optionsSuccessStatus: 204,
  })
);
app.use(express.json({ limit: "50mb", verify: (req, _res, buffer) => { (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer); } }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

if (env.NODE_ENV !== "test") app.use(morgan("combined"));

// Public root and API health endpoints; both are unauthenticated.
// The root endpoint avoids a misleading NOT_FOUND when opening the Render service URL.
app.get("/", (_req, res) =>
  res.json({ success: true, service: "STITCHGRID API", status: "healthy" })
);
app.get("/api/health", (_req, res) =>
  res.json({ success: true, service: "STITCHGRID API", status: "healthy" })
);

// Rate limiting: disabled in development, active in production
if (env.NODE_ENV === "production") {
  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10_000_000,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      // Anonymous requests are IP-limited. Authenticated requests are skipped
      // here and counted in the separate per-token limiter below.
      keyGenerator: (req) => {
        const authorization = req.get("authorization") || "";
        const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
        if (token) return `user-token:${createHash("sha256").update(token).digest("hex")}`;
        return `ip:${ipKeyGenerator(req.ip || req.socket.remoteAddress || "unknown")}`;
      },
      handler: (_req, res) => res.status(429).json({
        success: false,
        error: { message: "Too many requests. Please wait a moment and try again." },
      }),
      skip: (req) => req.method === "OPTIONS" || /^Bearer\s+\S+/i.test(req.get("authorization") || ""),
    })
  );
  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10_000_000,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      keyGenerator: (req) => {
        const token = (req.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1] || "missing-token";
        return `user-token:${createHash("sha256").update(token).digest("hex")}`;
      },
      handler: (_req, res) => res.status(429).json({
        success: false,
        error: { message: "Authenticated API request limit reached. Please wait and try again.", code: "AUTHENTICATED_API_RATE_LIMIT" },
      }),
      skip: (req) => req.method === "OPTIONS" || !/^Bearer\s+\S+/i.test(req.get("authorization") || ""),
    })
  );
  app.use(
    "/api/auth",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10_000_000,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      skip: (req) => req.method === "OPTIONS",
    })
  );
}

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api", marketplaceRoutes);
app.use("/api", workflowRoutes);
app.use("/api/admin", adminRoutes);
app.use(notFound);
app.use(errorHandler);
export default app;
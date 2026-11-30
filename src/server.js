require("dotenv").config();
const express    = require("express");
const helmet     = require("helmet");
const compression = require("compression");
const cors       = require("cors");
const rateLimit  = require("express-rate-limit");
const session    = require("express-session");
const MongoStore = require("connect-mongo");
const passport   = require("passport");
const path       = require("path");
const { connectDB } = require("./db");
require("./auth/passport");
const authRoutes = require("./auth/routes");
const apiRoutes  = require("./routes");

const app  = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === "production";

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'"],
      styleSrc:   ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc:    ["'self'", "https://fonts.gstatic.com"],
      imgSrc:     ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'", "https://accounts.google.com"],
      frameSrc:   ["'self'", "https://accounts.google.com"],
    },
  },
}));
app.use(compression());
app.use(cors({ origin: true, credentials: true }));
app.set("trust proxy", 1);

// ── Session ───────────────────────────────────────────────────────────────────
app.use(session({
  secret: process.env.SESSION_SECRET || "ojt-dev-secret-change-in-prod",
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI, ttl: 7 * 24 * 60 * 60 }),
  cookie: {
    maxAge:   7 * 24 * 60 * 60 * 1000,
    secure:   isProd,
    sameSite: isProd ? "none" : "lax",
    httpOnly: true,
  },
}));

app.use(passport.initialize());
app.use(passport.session());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "../public")));

// ── Rate limiting ─────────────────────────────────────────────────────────────
app.use("/api",  rateLimit({ windowMs: 15*60*1000, max: 500, standardHeaders: true, legacyHeaders: false }));
app.use("/auth", rateLimit({ windowMs: 15*60*1000, max: 100, standardHeaders: true, legacyHeaders: false }));

// ── Health ────────────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok", ts: Date.now() }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/auth", authRoutes);
app.use("/api",  apiRoutes);

// ── SPA fallback ──────────────────────────────────────────────────────────────
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "../public/index.html")));

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Server error:", err.message);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

// ── Start ─────────────────────────────────────────────────────────────────────
(async () => {
  await connectDB();
  app.listen(PORT, () => console.log(`🚀 Server on port ${PORT}`));
})();

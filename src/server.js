require("dotenv").config();
const express     = require("express");
const helmet      = require("helmet");
const compression = require("compression");
const cors        = require("cors");
const rateLimit   = require("express-rate-limit");
const session     = require("express-session");
const { MongoStore } = require("connect-mongo");
const passport    = require("passport");
const path        = require("path");
const { connectDB } = require("./db");
require("./auth/passport");
const authRoutes  = require("./auth/routes");
const apiRoutes   = require("./routes");

const app    = express();
const PORT   = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === "production";
const MONGO  = process.env.MONGODB_URI;
const APP_URL = process.env.APP_URL || "http://localhost:3000";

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
  crossOriginEmbedderPolicy: false,
}));
app.use(compression());

// ── CORS — allow credentials from same origin ─────────────────────────────────
app.use(cors({
  origin: isProd ? APP_URL : true,
  credentials: true,
}));

app.set("trust proxy", 1);

// ── Session ───────────────────────────────────────────────────────────────────
app.use(session({
  secret: process.env.SESSION_SECRET || "ojt-dev-secret",
  resave: false,
  saveUninitialized: false,
  store: new MongoStore({
    mongoUrl: MONGO,
    ttl: 7 * 24 * 60 * 60,
    touchAfter: 24 * 3600,
  }),
  cookie: {
    maxAge:   7 * 24 * 60 * 60 * 1000,
    secure:   isProd,
    sameSite: isProd ? "none" : "lax",
    httpOnly: true,
  },
  name: "ojt.sid",
}));

app.use(passport.initialize());
app.use(passport.session());
app.use(express.json({ limit: "2mb" }));

// Serve static files but NOT index.html via static middleware
app.use(express.static(path.join(__dirname, "../public"), { index: false }));

// ── Rate limiting ─────────────────────────────────────────────────────────────
app.use("/api",  rateLimit({ windowMs: 15*60*1000, max: 500, standardHeaders: true, legacyHeaders: false }));
app.use("/auth", rateLimit({ windowMs: 15*60*1000, max: 100, standardHeaders: true, legacyHeaders: false }));

// ── Health check ──────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok", ts: Date.now() }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/auth", authRoutes);
app.use("/api",  apiRoutes);

// ── Root — redirect to login if not authenticated ────────────────────────────
app.get("/", (req, res) => {
  if (req.isAuthenticated()) {
    return res.sendFile(path.join(__dirname, "../public/index.html"));
  }
  res.redirect("/login.html");
});

// ── SPA fallback ──────────────────────────────────────────────────────────────
app.get("*", (req, res) => {
  // Protect index.html — only authenticated users
  if (req.path === "/index.html" && !req.isAuthenticated()) {
    return res.redirect("/login.html");
  }
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Server error:", err.message);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

// ── Start ─────────────────────────────────────────────────────────────────────
(async () => {
  try {
    await connectDB();
    app.listen(PORT, () => console.log(`🚀 OJT Journal on port ${PORT} [${isProd ? "prod" : "dev"}]`));
  } catch (err) {
    console.error("Startup failed:", err.message);
    process.exit(1);
  }
})();

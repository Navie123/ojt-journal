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
const http        = require("http");
const https       = require("https");
const { connectDB } = require("./db");
require("./auth/passport");
const authRoutes  = require("./auth/routes");
const apiRoutes   = require("./routes");

const app    = express();
const PORT   = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === "production";
const MONGO  = process.env.MONGODB_URI;
const APP_URL = (process.env.APP_URL || "http://localhost:" + PORT).replace(/\/$/, "");
const PUB    = path.join(__dirname, "../public");

// ── Trust proxy (Render sits behind one) ─────────────────────────────────────
app.set("trust proxy", 1);

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:  ["'self'"],
      scriptSrc:   ["'self'", "'unsafe-inline'"],
      styleSrc:    ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc:     ["'self'", "https://fonts.gstatic.com"],
      imgSrc:      ["'self'", "data:", "blob:", "https:"],
      connectSrc:  ["'self'"],
      frameSrc:    ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(compression());

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(cors({ origin: true, credentials: true }));

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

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

// ── Rate limiting ─────────────────────────────────────────────────────────────
app.use("/api",  rateLimit({ windowMs: 15*60*1000, max: 500, standardHeaders: true, legacyHeaders: false }));
app.use("/auth", rateLimit({ windowMs: 15*60*1000, max: 100, standardHeaders: true, legacyHeaders: false }));

// ── Health check (UptimeRobot pings this) ────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok", ts: Date.now() }));

// ── Auth routes ───────────────────────────────────────────────────────────────
app.use("/auth", authRoutes);

// ── API routes (protected) ────────────────────────────────────────────────────
app.use("/api", apiRoutes);

// ── Static files (css, js, images, login.html, reset-password.html) ──────────
app.use(express.static(PUB, { index: false }));

// ── Root: redirect unauthenticated users to login ────────────────────────────
app.get("/", (req, res) => {
  if (req.isAuthenticated()) return res.sendFile(path.join(PUB, "index.html"));
  res.redirect(302, "/login.html");
});

// ── Protect index.html server-side ───────────────────────────────────────────
app.get("/index.html", (req, res) => {
  if (req.isAuthenticated()) return res.sendFile(path.join(PUB, "index.html"));
  res.redirect(302, "/login.html");
});

// ── All other routes → index.html (for future client-side routing) ────────────
app.get("*", (_req, res) => res.sendFile(path.join(PUB, "index.html")));

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Server error:", err.message);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

// ── Self-ping every 14 minutes to prevent Render free tier sleep ──────────────
function selfPing() {
  if (!isProd) return;
  const url = APP_URL + "/health";
  const mod = url.startsWith("https") ? https : http;
  mod.get(url, (res) => {
    console.log(`Self-ping: ${res.statusCode}`);
  }).on("error", (e) => {
    console.warn("Self-ping failed:", e.message);
  });
}

// ── Start ─────────────────────────────────────────────────────────────────────
(async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`🚀 OJT Journal on port ${PORT} [${isProd ? "prod" : "dev"}]`);
      // Start self-ping after 1 minute, then every 14 minutes
      if (isProd) {
        setTimeout(() => {
          selfPing();
          setInterval(selfPing, 14 * 60 * 1000);
        }, 60 * 1000);
      }
    });
  } catch (err) {
    console.error("Startup failed:", err.message);
    process.exit(1);
  }
})();

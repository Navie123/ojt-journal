const express  = require("express");
const router   = express.Router();
const bcrypt   = require("bcryptjs");
const crypto   = require("crypto");
const passport = require("passport");
const { User }  = require("../models");
const { sendVerificationEmail, sendPasswordResetEmail } = require("./mailer");
const { requireAuth } = require("./middleware");

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Generate a 6-digit numeric OTP
function genOTP() {
  return String(Math.floor(100000 + crypto.randomInt(900000)));
}

// ── Register ──────────────────────────────────────────────────────────────────
router.post("/register", wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: "Email and password are required." });
  if (password.length < 8)
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: "Invalid email address." });

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing && existing.isVerified)
    return res.status(409).json({ error: "An account with that email already exists." });

  const passwordHash = await bcrypt.hash(password, 12);
  const verifyToken   = genOTP();
  const verifyExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  if (existing) {
    // Resend to unverified account
    existing.passwordHash  = passwordHash;
    existing.name          = (name || "").trim();
    existing.verifyToken   = verifyToken;
    existing.verifyExpires = verifyExpires;
    await existing.save();
  } else {
    await User.create({
      email: email.toLowerCase().trim(),
      name:  (name || "").trim(),
      passwordHash,
      provider:      "local",
      isVerified:    false,
      verifyToken,
      verifyExpires,
    });
  }

  // Respond immediately — send email in background so SMTP delay doesn't block the user
  res.json({ ok: true, message: "A 6-digit verification code was sent to your email." });

  // Fire and forget with timeout
  const emailTimeout = setTimeout(() => {
    console.error("Email send timed out after 10s");
  }, 10000);
  sendVerificationEmail(email, verifyToken)
    .then(() => clearTimeout(emailTimeout))
    .catch(e => { clearTimeout(emailTimeout); console.error("Email send failed:", e.message); });
}));

// ── Verify OTP ────────────────────────────────────────────────────────────────
router.post("/verify-otp", wrap(async (req, res) => {
  const { email, code } = req.body;
  if (!email || !code)
    return res.status(400).json({ error: "Email and code are required." });

  const user = await User.findOne({
    email:         email.toLowerCase().trim(),
    verifyToken:   code.trim(),
    verifyExpires: { $gt: new Date() },
  });

  if (!user)
    return res.status(400).json({ error: "Invalid or expired code. Check your email and try again." });

  user.isVerified    = true;
  user.verifyToken   = undefined;
  user.verifyExpires = undefined;
  await user.save();

  // Auto-login after verification
  await new Promise((resolve, reject) =>
    req.logIn(user, err => err ? reject(err) : resolve())
  );

  res.json({ ok: true, message: "Email verified! Signing you in…" });
}));

// ── Resend OTP ────────────────────────────────────────────────────────────────
router.post("/resend-otp", wrap(async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "Email is required." });

  const user = await User.findOne({ email: email.toLowerCase().trim(), isVerified: false });
  if (!user) return res.json({ ok: true }); // Don't reveal if user exists

  const verifyToken   = genOTP();
  const verifyExpires = new Date(Date.now() + 15 * 60 * 1000);
  user.verifyToken    = verifyToken;
  user.verifyExpires  = verifyExpires;
  await user.save();

  try { await sendVerificationEmail(email, verifyToken); } catch (e) { console.error(e.message); }
  res.json({ ok: true, message: "New code sent!" });
}));

// ── Login ─────────────────────────────────────────────────────────────────────
router.post("/login", (req, res, next) => {
  passport.authenticate("local", (err, user, info) => {
    if (err) return next(err);
    if (!user) return res.status(401).json({ error: info?.message || "Invalid email or password." });
    req.logIn(user, err2 => {
      if (err2) return next(err2);
      res.json({ ok: true, user: { id: user._id, email: user.email, name: user.name, avatar: user.avatar } });
    });
  })(req, res, next);
});

// ── Logout ────────────────────────────────────────────────────────────────────
router.post("/logout", (req, res, next) => {
  req.logout(err => {
    if (err) return next(err);
    req.session.destroy(() => res.json({ ok: true }));
  });
});

// ── Google OAuth ──────────────────────────────────────────────────────────────
router.get("/google", passport.authenticate("google", { scope: ["profile", "email"] }));
router.get("/google/callback",
  passport.authenticate("google", { failureRedirect: "/login.html?error=oauth" }),
  (_req, res) => res.redirect("/")
);

// ── GitHub OAuth ──────────────────────────────────────────────────────────────
router.get("/github", passport.authenticate("github", { scope: ["user:email"] }));
router.get("/github/callback",
  passport.authenticate("github", { failureRedirect: "/login.html?error=oauth" }),
  (_req, res) => res.redirect("/")
);

// ── Forgot password ───────────────────────────────────────────────────────────
router.post("/forgot-password", wrap(async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "Email is required." });

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (user) {
    const code    = genOTP();
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    user.resetToken   = code;
    user.resetExpires = expires;
    await user.save();
    try { 
      sendPasswordResetEmail(email, code).catch(e => console.error("Reset email failed:", e.message));
    } catch (e) { console.error(e.message); }
  }
  res.json({ ok: true, message: "If that email exists, a reset code was sent." });
}));

// ── Reset password ────────────────────────────────────────────────────────────
router.post("/reset-password", wrap(async (req, res) => {
  const { email, code, password } = req.body;
  if (!email || !code || !password)
    return res.status(400).json({ error: "Email, code, and password are required." });
  if (password.length < 8)
    return res.status(400).json({ error: "Password must be at least 8 characters." });

  const user = await User.findOne({
    email:        email.toLowerCase().trim(),
    resetToken:   code.trim(),
    resetExpires: { $gt: new Date() },
  });
  if (!user)
    return res.status(400).json({ error: "Invalid or expired reset code." });

  user.passwordHash = await bcrypt.hash(password, 12);
  user.resetToken   = undefined;
  user.resetExpires = undefined;
  user.isVerified   = true;
  await user.save();
  res.json({ ok: true });
}));

// ── Me ────────────────────────────────────────────────────────────────────────
router.get("/me", requireAuth, (req, res) => {
  const u = req.user;
  res.json({ user: { id: u._id, email: u.email, name: u.name, avatar: u.avatar, provider: u.provider } });
});

module.exports = router;

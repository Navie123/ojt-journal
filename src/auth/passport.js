const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const GitHubStrategy = require("passport-github2").Strategy;
const bcrypt = require("bcryptjs");
const { User } = require("../models");

const APP_URL = process.env.APP_URL || "http://localhost:3000";

// ── Serialize / Deserialize ───────────────────────────────────────────────────
passport.serializeUser((user, done) => done(null, user._id.toString()));
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id).lean();
    done(null, user);
  } catch (err) {
    done(err);
  }
});

// ── Local ─────────────────────────────────────────────────────────────────────
passport.use(new LocalStrategy({ usernameField: "email" }, async (email, password, done) => {
  try {
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !user.passwordHash) return done(null, false, { message: "Invalid email or password." });
    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) return done(null, false, { message: "Invalid email or password." });
    if (!user.isVerified) return done(null, false, { message: "Please verify your email first." });
    return done(null, user);
  } catch (err) {
    return done(err);
  }
}));

// ── Google ────────────────────────────────────────────────────────────────────
if (process.env.GOOGLE_CLIENT_ID) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `${APP_URL}/auth/google/callback`,
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = (profile.emails?.[0]?.value || "").toLowerCase();
      let user = await User.findOne({ $or: [{ providerId: profile.id, provider: "google" }, { email }] });
      if (!user) {
        user = await User.create({
          email,
          name: profile.displayName || "",
          avatar: profile.photos?.[0]?.value || "",
          provider: "google",
          providerId: profile.id,
          isVerified: true,
        });
      } else if (!user.isVerified) {
        user.isVerified = true;
        await user.save();
      }
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }));
}

// ── GitHub ────────────────────────────────────────────────────────────────────
if (process.env.GITHUB_CLIENT_ID) {
  passport.use(new GitHubStrategy({
    clientID: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
    callbackURL: `${APP_URL}/auth/github/callback`,
    scope: ["user:email"],
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = (profile.emails?.[0]?.value || `${profile.username}@github.local`).toLowerCase();
      let user = await User.findOne({ $or: [{ providerId: profile.id, provider: "github" }, { email }] });
      if (!user) {
        user = await User.create({
          email,
          name: profile.displayName || profile.username || "",
          avatar: profile.photos?.[0]?.value || "",
          provider: "github",
          providerId: profile.id,
          isVerified: true,
        });
      } else if (!user.isVerified) {
        user.isVerified = true;
        await user.save();
      }
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }));
}

module.exports = passport;

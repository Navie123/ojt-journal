const mongoose = require("mongoose");

// ── User ──────────────────────────────────────────────────────────────────────
const userSchema = new mongoose.Schema({
  email:         { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash:  { type: String },
  name:          { type: String, default: "" },
  avatar:        { type: String, default: "" },
  provider:      { type: String, default: "local" },
  providerId:    { type: String },
  isVerified:    { type: Boolean, default: false },
  verifyToken:   { type: String }, // 6-digit OTP code
  verifyExpires: { type: Date },
  resetToken:    { type: String },
  resetExpires:  { type: Date },
}, { timestamps: true });

// ── Entry (one per day) ───────────────────────────────────────────────────────
const entrySchema = new mongoose.Schema({
  uid:      { type: String, required: true, index: true },
  date:     { type: String, required: true },
  timeIn:   String,
  timeOut:  String,
  breakMin: Number,
  did:      String,
  learned:  String,
  problems: String,
  isAbsent: { type: Boolean, default: false },
  absenceReason: String,  // "sick", "holiday", "personal", "other"
  images:   [String],  // array of compressed base64 data URLs
}, { timestamps: true });
entrySchema.index({ uid: 1, date: 1 }, { unique: true });

// ── Week report ───────────────────────────────────────────────────────────────
const weekSchema = new mongoose.Schema({
  uid:      { type: String, required: true, index: true },
  weekNum:  { type: Number, required: true },
  summary:  String,
  insights: String,
  isFinal:  { type: Boolean, default: false },
  images:   [String],  // array of compressed base64 data URLs for weekly attachments
}, { timestamps: true });
weekSchema.index({ uid: 1, weekNum: 1 }, { unique: true });

// ── User config ───────────────────────────────────────────────────────────────
const configSchema = new mongoose.Schema({
  uid:         { type: String, required: true, unique: true },
  startDate:   String,
  workDays:    [Number],
  hoursPerDay: Number,
  breakMin:    Number,
  targetHours: Number,
  holidays:    [String],
  name:        String,
  course:      String,
  company:     String,
  address:     String,
  department:  String,
  departmentHistory: [{  // Track department changes over time
    department: String,
    startDate: String,
    endDate: String,
  }],
  supervisor:  String,
  coordinator: String,
  voice:       String,
  tone:        { type: String, default: "simple" },
  language:    { type: String, default: "en" },
  theme:       String,
}, { timestamps: true });

const User   = mongoose.model("User",   userSchema);
const Entry  = mongoose.model("Entry",  entrySchema);
const Week   = mongoose.model("Week",   weekSchema);
const Config = mongoose.model("Config", configSchema);

module.exports = { User, Entry, Week, Config };


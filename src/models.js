const mongoose = require("mongoose");

// ── Entry (one per day) ───────────────────────────────────────────────────────
const entrySchema = new mongoose.Schema(
  {
    uid: { type: String, required: true, index: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
    timeIn: String,
    timeOut: String,
    breakMin: Number,
    did: String,
    learned: String,
    problems: String,
  },
  { timestamps: true }
);
entrySchema.index({ uid: 1, date: 1 }, { unique: true });

// ── Week report ───────────────────────────────────────────────────────────────
const weekSchema = new mongoose.Schema(
  {
    uid: { type: String, required: true, index: true },
    weekNum: { type: Number, required: true },
    summary: String,
    insights: String,
    isFinal: { type: Boolean, default: false },
  },
  { timestamps: true }
);
weekSchema.index({ uid: 1, weekNum: 1 }, { unique: true });

// ── User config ───────────────────────────────────────────────────────────────
const configSchema = new mongoose.Schema(
  {
    uid: { type: String, required: true, unique: true },
    // schedule
    startDate: String,
    workDays: [Number],
    hoursPerDay: Number,
    breakMin: Number,
    targetHours: Number,
    holidays: [String],
    // personal
    name: String,
    course: String,
    company: String,
    address: String,
    department: String,
    supervisor: String,
    coordinator: String,
    // writing
    voice: String,
    tone: { type: String, default: "simple" },
    language: { type: String, default: "en" },
    // appearance
    theme: String,
  },
  { timestamps: true }
);

const Entry = mongoose.model("Entry", entrySchema);
const Week = mongoose.model("Week", weekSchema);
const Config = mongoose.model("Config", configSchema);

module.exports = { Entry, Week, Config };

const express = require("express");
const router = express.Router();
const { Entry, Week, Config } = require("./models");

// Helper – wrap async route handlers so errors propagate to Express error handler
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Validate uid header
function requireUID(req, res, next) {
  const uid = req.headers["x-uid"];
  if (!uid || typeof uid !== "string" || uid.length < 4 || uid.length > 128) {
    return res.status(400).json({ error: "Missing or invalid x-uid header" });
  }
  req.uid = uid.trim();
  next();
}

router.use(requireUID);

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════════════════════════

router.get("/config", wrap(async (req, res) => {
  const cfg = await Config.findOne({ uid: req.uid }).lean();
  res.json(cfg || {});
}));

router.put("/config", wrap(async (req, res) => {
  const allowed = [
    "startDate", "workDays", "hoursPerDay", "breakMin", "targetHours", "holidays",
    "name", "course", "company", "address", "department", "supervisor", "coordinator",
    "voice", "tone", "language", "theme",
  ];
  const data = {};
  for (const k of allowed) {
    if (req.body[k] !== undefined) data[k] = req.body[k];
  }
  const cfg = await Config.findOneAndUpdate(
    { uid: req.uid },
    { $set: data },
    { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json(cfg);
}));

// ═══════════════════════════════════════════════════════════════════════════════
// ENTRIES
// ═══════════════════════════════════════════════════════════════════════════════

router.get("/entries", wrap(async (req, res) => {
  const entries = await Entry.find({ uid: req.uid }).select("-uid -__v").lean();
  res.json(entries);
}));

router.get("/entries/:date", wrap(async (req, res) => {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!datePattern.test(req.params.date)) {
    return res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD." });
  }
  const entry = await Entry.findOne({ uid: req.uid, date: req.params.date }).lean();
  res.json(entry || {});
}));

router.put("/entries/:date", wrap(async (req, res) => {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!datePattern.test(req.params.date)) {
    return res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD." });
  }
  const allowed = ["timeIn", "timeOut", "breakMin", "did", "learned", "problems"];
  const data = { date: req.params.date };
  for (const k of allowed) {
    if (req.body[k] !== undefined) data[k] = req.body[k];
  }
  const entry = await Entry.findOneAndUpdate(
    { uid: req.uid, date: req.params.date },
    { $set: data },
    { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json(entry);
}));

router.delete("/entries/:date", wrap(async (req, res) => {
  await Entry.deleteOne({ uid: req.uid, date: req.params.date });
  res.json({ ok: true });
}));

// ═══════════════════════════════════════════════════════════════════════════════
// WEEKS
// ═══════════════════════════════════════════════════════════════════════════════

router.get("/weeks", wrap(async (req, res) => {
  const weeks = await Week.find({ uid: req.uid }).select("-uid -__v").lean();
  res.json(weeks);
}));

router.put("/weeks/:n", wrap(async (req, res) => {
  const n = parseInt(req.params.n, 10);
  if (isNaN(n) || n < 1 || n > 999) {
    return res.status(400).json({ error: "Invalid week number." });
  }
  const allowed = ["summary", "insights", "isFinal"];
  const data = { weekNum: n };
  for (const k of allowed) {
    if (req.body[k] !== undefined) data[k] = req.body[k];
  }
  const week = await Week.findOneAndUpdate(
    { uid: req.uid, weekNum: n },
    { $set: data },
    { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json(week);
}));

// ═══════════════════════════════════════════════════════════════════════════════
// BULK EXPORT (for local backup)
// ═══════════════════════════════════════════════════════════════════════════════

router.get("/export", wrap(async (req, res) => {
  const [cfg, entries, weeks] = await Promise.all([
    Config.findOne({ uid: req.uid }).lean(),
    Entry.find({ uid: req.uid }).lean(),
    Week.find({ uid: req.uid }).lean(),
  ]);
  res.json({ cfg, entries, weeks, exportedAt: new Date().toISOString() });
}));

// ═══════════════════════════════════════════════════════════════════════════════
// BULK IMPORT (restore from backup)
// ═══════════════════════════════════════════════════════════════════════════════

router.post("/import", wrap(async (req, res) => {
  const { cfg, entries, weeks } = req.body;
  const uid = req.uid;
  const ops = [];

  if (cfg && typeof cfg === "object") {
    ops.push(Config.findOneAndUpdate({ uid }, { $set: { ...cfg, uid } }, { upsert: true }));
  }
  if (Array.isArray(entries)) {
    for (const e of entries) {
      if (e.date) {
        ops.push(Entry.findOneAndUpdate(
          { uid, date: e.date },
          { $set: { ...e, uid } },
          { upsert: true }
        ));
      }
    }
  }
  if (Array.isArray(weeks)) {
    for (const w of weeks) {
      if (w.weekNum) {
        ops.push(Week.findOneAndUpdate(
          { uid, weekNum: w.weekNum },
          { $set: { ...w, uid } },
          { upsert: true }
        ));
      }
    }
  }

  await Promise.all(ops);
  res.json({ ok: true, imported: ops.length });
}));

module.exports = router;

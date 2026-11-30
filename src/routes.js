const express = require("express");
const router = express.Router();
const { Entry, Week, Config } = require("./models");
const { requireAuth } = require("./auth/middleware");

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.use(requireAuth);

const uid = req => req.user._id.toString();

// ── CONFIG ────────────────────────────────────────────────────────────────────
router.get("/config", wrap(async (req, res) => {
  const cfg = await Config.findOne({ uid: uid(req) }).lean();
  res.json(cfg || {});
}));

router.put("/config", wrap(async (req, res) => {
  const allowed = ["startDate","workDays","hoursPerDay","breakMin","targetHours","holidays",
    "name","course","company","address","department","departmentHistory","supervisor","coordinator",
    "voice","tone","language","theme"];
  const data = {};
  for (const k of allowed) if (req.body[k] !== undefined) data[k] = req.body[k];
  const cfg = await Config.findOneAndUpdate(
    { uid: uid(req) }, { $set: data }, { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json(cfg);
}));

// ── ENTRIES ───────────────────────────────────────────────────────────────────
router.get("/entries", wrap(async (req, res) => {
  const entries = await Entry.find({ uid: uid(req) }).select("-uid -__v").lean();
  res.json(entries);
}));

router.get("/entries/:date", wrap(async (req, res) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.date))
    return res.status(400).json({ error: "Invalid date format." });
  const entry = await Entry.findOne({ uid: uid(req), date: req.params.date }).lean();
  res.json(entry || {});
}));

router.put("/entries/:date", wrap(async (req, res) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.date))
    return res.status(400).json({ error: "Invalid date format." });
  const allowed = ["timeIn","timeOut","breakMin","did","learned","problems","isAbsent","absenceReason","images"];
  const data = { date: req.params.date };
  for (const k of allowed) if (req.body[k] !== undefined) data[k] = req.body[k];
  const entry = await Entry.findOneAndUpdate(
    { uid: uid(req), date: req.params.date },
    { $set: data }, { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json(entry);
}));

router.delete("/entries/:date", wrap(async (req, res) => {
  await Entry.deleteOne({ uid: uid(req), date: req.params.date });
  res.json({ ok: true });
}));

// ── WEEKS ─────────────────────────────────────────────────────────────────────
router.get("/weeks", wrap(async (req, res) => {
  const weeks = await Week.find({ uid: uid(req) }).select("-uid -__v").lean();
  res.json(weeks);
}));

router.put("/weeks/:n", wrap(async (req, res) => {
  const n = parseInt(req.params.n, 10);
  if (isNaN(n) || n < 1 || n > 999) return res.status(400).json({ error: "Invalid week number." });
  const allowed = ["summary","insights","isFinal","images"];
  const data = { weekNum: n };
  for (const k of allowed) if (req.body[k] !== undefined) data[k] = req.body[k];
  const week = await Week.findOneAndUpdate(
    { uid: uid(req), weekNum: n },
    { $set: data }, { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json(week);
}));

// ── EXPORT / IMPORT ───────────────────────────────────────────────────────────
router.get("/export", wrap(async (req, res) => {
  const [cfg, entries, weeks] = await Promise.all([
    Config.findOne({ uid: uid(req) }).lean(),
    Entry.find({ uid: uid(req) }).lean(),
    Week.find({ uid: uid(req) }).lean(),
  ]);
  res.json({ cfg, entries, weeks, exportedAt: new Date().toISOString() });
}));

router.post("/import", wrap(async (req, res) => {
  const { cfg, entries, weeks } = req.body;
  const u = uid(req);
  const ops = [];
  if (cfg && typeof cfg === "object")
    ops.push(Config.findOneAndUpdate({ uid: u }, { $set: { ...cfg, uid: u } }, { upsert: true }));
  if (Array.isArray(entries))
    for (const e of entries)
      if (e.date) ops.push(Entry.findOneAndUpdate({ uid: u, date: e.date }, { $set: { ...e, uid: u } }, { upsert: true }));
  if (Array.isArray(weeks))
    for (const w of weeks)
      if (w.weekNum) ops.push(Week.findOneAndUpdate({ uid: u, weekNum: w.weekNum }, { $set: { ...w, uid: u } }, { upsert: true }));
  await Promise.all(ops);
  res.json({ ok: true, imported: ops.length });
}));

module.exports = router;

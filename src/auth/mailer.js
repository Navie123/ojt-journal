const nodemailer = require("nodemailer");

const APP_URL = process.env.APP_URL || "http://localhost:3000";

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.gmail.com",
  port: parseInt(process.env.EMAIL_PORT || "587"),
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const base = (title, body) => `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body{margin:0;padding:0;background:#F2F5F3;font-family:system-ui,sans-serif}
  .wrap{max-width:480px;margin:32px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #D6DFDB}
  .head{background:#0F6B5C;padding:28px 32px;text-align:center}
  .head h1{color:#fff;margin:0;font-size:22px;font-weight:700}
  .body{padding:32px}
  .body p{color:#14211F;font-size:16px;line-height:1.6;margin:0 0 16px}
  .btn{display:inline-block;background:#0F6B5C;color:#fff;text-decoration:none;padding:14px 28px;border-radius:10px;font-weight:600;font-size:16px}
  .foot{padding:16px 32px;text-align:center;font-size:12px;color:#5B6B67}
</style></head>
<body>
<div class="wrap">
  <div class="head"><h1>OJT Journal</h1></div>
  <div class="body">
    <h2 style="margin:0 0 16px;color:#14211F">${title}</h2>
    ${body}
  </div>
  <div class="foot">OJT Journal Maker &mdash; for Filipino OJT students</div>
</div>
</body></html>`;

async function sendVerificationEmail(email, token) {
  const link = `${APP_URL}/auth/verify-email?token=${token}`;
  await transporter.sendMail({
    from: `"OJT Journal" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "Verify your OJT Journal account",
    html: base("Verify your email", `
      <p>Thanks for signing up! Click the button below to verify your email address and start using OJT Journal.</p>
      <p style="text-align:center;margin:24px 0"><a href="${link}" class="btn">Verify my email</a></p>
      <p style="font-size:14px;color:#5B6B67">This link expires in 24 hours. If you didn't sign up, ignore this email.</p>
    `),
  });
}

async function sendPasswordResetEmail(email, token) {
  const link = `${APP_URL}/reset-password.html?token=${token}`;
  await transporter.sendMail({
    from: `"OJT Journal" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "Reset your OJT Journal password",
    html: base("Reset your password", `
      <p>We received a request to reset your password. Click the button below to choose a new one.</p>
      <p style="text-align:center;margin:24px 0"><a href="${link}" class="btn">Reset my password</a></p>
      <p style="font-size:14px;color:#5B6B67">This link expires in 1 hour. If you didn't request a reset, ignore this email.</p>
    `),
  });
}

module.exports = { sendVerificationEmail, sendPasswordResetEmail };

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
  connectionTimeout: 8000,
  greetingTimeout:   8000,
  socketTimeout:     8000,
});

const base = (title, body) => `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body { margin:0; padding:0; background:#F2F5F3; font-family: system-ui, sans-serif; }
  .wrap { max-width:480px; margin:32px auto; background:#fff; border-radius:16px; overflow:hidden; border:1px solid #D6DFDB; }
  .head { background:#0F6B5C; padding:28px 32px; text-align:center; }
  .head h1 { color:#fff; margin:0; font-size:22px; font-weight:700; letter-spacing:-0.3px; }
  .head p  { color:#D9EFE8; margin:4px 0 0; font-size:14px; }
  .body { padding:32px; }
  .body p { color:#14211F; font-size:16px; line-height:1.6; margin:0 0 16px; }
  .otp-box { background:#F2F5F3; border:2px dashed #0F6B5C; border-radius:12px; text-align:center; padding:20px; margin:24px 0; }
  .otp-code { font-size:40px; font-weight:700; letter-spacing:12px; color:#0F6B5C; font-family:monospace; }
  .otp-note { font-size:13px; color:#5B6B67; margin-top:8px; }
  .btn { display:inline-block; background:#0F6B5C; color:#fff; text-decoration:none; padding:14px 28px; border-radius:10px; font-weight:600; font-size:16px; }
  .foot { padding:16px 32px; text-align:center; font-size:12px; color:#5B6B67; border-top:1px solid #D6DFDB; }
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <h1>📓 OJT Journal</h1>
    <p>Your daily internship companion</p>
  </div>
  <div class="body">
    <h2 style="margin:0 0 16px;color:#14211F;font-size:20px">${title}</h2>
    ${body}
  </div>
  <div class="foot">OJT Journal Maker &mdash; for Filipino OJT students 🇵🇭</div>
</div>
</body>
</html>`;

async function sendVerificationEmail(email, code) {
  await transporter.sendMail({
    from: `"OJT Journal" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: `${code} is your OJT Journal verification code`,
    html: base("Verify your email", `
      <p>Enter this 6-digit code to verify your OJT Journal account:</p>
      <div class="otp-box">
        <div class="otp-code">${code}</div>
        <div class="otp-note">This code expires in 15 minutes.</div>
      </div>
      <p style="font-size:14px;color:#5B6B67">If you didn't create an account, ignore this email. Someone may have typed your email by mistake.</p>
    `),
    text: `Your OJT Journal verification code is: ${code}\n\nExpires in 15 minutes.`,
  });
}

async function sendPasswordResetEmail(email, code) {
  await transporter.sendMail({
    from: `"OJT Journal" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: `${code} is your OJT Journal password reset code`,
    html: base("Reset your password", `
      <p>Use this code to reset your OJT Journal password:</p>
      <div class="otp-box">
        <div class="otp-code">${code}</div>
        <div class="otp-note">This code expires in 1 hour.</div>
      </div>
      <p style="font-size:14px;color:#5B6B67">If you didn't request a password reset, ignore this email.</p>
    `),
    text: `Your OJT Journal password reset code is: ${code}\n\nExpires in 1 hour.`,
  });
}

module.exports = { sendVerificationEmail, sendPasswordResetEmail };

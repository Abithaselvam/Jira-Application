import nodemailer from "nodemailer";

export function isMailConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      (process.env.SMTP_FROM || process.env.SMTP_USER)
  );
}

function transporter() {
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure =
    String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
}

export async function sendReportMail({ to, cc, subject, text, html, replyTo }) {
  if (!isMailConfigured()) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM."
    );
  }
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  return transporter().sendMail({
    from,
    to: Array.isArray(to) ? to.join(", ") : to,
    cc: Array.isArray(cc) && cc.length ? cc.join(", ") : undefined,
    replyTo: replyTo || undefined,
    subject,
    text,
    html,
  });
}

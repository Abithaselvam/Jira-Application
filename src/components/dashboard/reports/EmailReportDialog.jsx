"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { reportPeriodParams } from "@/lib/performanceReports.calc";
import { ReportModal } from "./ReportModal";

export function EmailReportDialog({
  open,
  onClose,
  type = "individual",
  defaultTo = "",
  assigneeId,
  period,
  week,
  month,
  title,
  subtitle,
}) {
  const [to, setTo] = useState(defaultTo);
  const [cc, setCc] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function handleSend(event) {
    event.preventDefault();
    setSending(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/reports/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          assigneeId,
          ...(period ? reportPeriodParams(period) : { week, month }),
          to,
          cc,
          message,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Send failed (${res.status})`);
      setResult(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <ReportModal
      open={open}
      onClose={sending ? undefined : onClose}
      title={title || "Email report"}
      description={subtitle}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={sending}>
            {result ? "Done" : "Cancel"}
          </Button>
          <Button
            size="sm"
            type="submit"
            form="email-report-form"
            loading={sending}
            icon={<Send className="size-3.5" />}
          >
            Send email
          </Button>
        </div>
      }
    >
      <form id="email-report-form" onSubmit={handleSend} className="space-y-3">
        {result ? (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Report sent</p>
              <p className="mt-0.5 text-emerald-700">
                {result.subject} → {(result.to || []).join(", ")}
              </p>
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}

        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">To</span>
          <input
            type="text"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="name@company.com, second@company.com"
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
          />
          <span className="mt-1 block text-[10px] text-slate-400">
            Comma-separate multiple addresses. Only company domains are allowed.
          </span>
        </label>

        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">CC</span>
          <input
            type="text"
            value={cc}
            onChange={(event) => setCc(event.target.value)}
            placeholder="Optional"
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
          />
        </label>

        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Message
          </span>
          <textarea
            rows={3}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={1000}
            placeholder="Optional note to include at the top of the email…"
            className="mt-1 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-700 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
          />
        </label>

        <p className="rounded-lg bg-slate-50 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
          The email contains the report summary, assessment and a link back to the interactive report.
          Use “Download PDF” on the report to attach a printed copy if needed.
        </p>
      </form>
    </ReportModal>
  );
}

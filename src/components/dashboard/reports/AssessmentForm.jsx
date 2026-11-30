"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  ASSESSMENT_FIELDS,
  COMPETENCIES,
  averageRating,
  overallRatingValue,
  reportPeriodParams,
} from "@/lib/performanceReports.calc";
import { cn } from "@/lib/cn";
import { ReportModal } from "./ReportModal";

const RATINGS = [1, 2, 3, 4, 5];

function initialForm(assessment) {
  const ratings = {};
  for (const competency of COMPETENCIES) {
    const entry = assessment?.ratings?.[competency.key] || {};
    ratings[competency.key] = {
      rating: entry.rating ?? null,
      comments: entry.comments || "",
    };
  }
  return {
    reviewerName: assessment?.reviewerName || "",
    ratings,
    strengths: assessment?.strengths || "",
    improvements: assessment?.improvements || "",
    blockers: assessment?.blockers || "",
    actions: assessment?.actions || "",
    overallRating: overallRatingValue(assessment),
  };
}

export function AssessmentForm({
  open,
  onClose,
  report,
  onSaved,
  reviewerName = "",
}) {
  const [form, setForm] = useState(() => initialForm(report?.assessment));
  const [overallTouched, setOverallTouched] = useState(
    () => report?.assessment?.overallRating != null
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function setRating(key, rating) {
    setForm((current) => {
      const nextRating =
        current.ratings[key]?.rating === rating ? null : rating;
      const ratings = {
        ...current.ratings,
        [key]: { ...current.ratings[key], rating: nextRating },
      };
      const average = averageRating({ ratings });
      return {
        ...current,
        ratings,
        overallRating: overallTouched
          ? current.overallRating
          : average == null
            ? null
            : Math.round(average),
      };
    });
  }

  function setComments(key, value) {
    setForm((current) => ({
      ...current,
      ratings: {
        ...current.ratings,
        [key]: { ...current.ratings[key], comments: value },
      },
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!report?.assignee?.assigneeId || !report?.period?.key) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/reports/individual/${encodeURIComponent(report.assignee.assigneeId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...reportPeriodParams(report.period),
            action: "save",
            assessment: {
              ...form,
              reviewerName: form.reviewerName || reviewerName,
            },
          }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Save failed (${res.status})`);
      onSaved?.(body);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ReportModal
      open={open}
      onClose={saving ? undefined : onClose}
      size="lg"
      title="Qualitative skills assessment"
      description={
        report
          ? `${report.assignee?.displayName || "Team member"} · ${report.period?.label || ""}`
          : undefined
      }
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-500">
            Saving stores the qualitative assessment. Page 1 stays live from synced Jira data.
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="assessment-form"
              loading={saving}
              icon={<Save className="size-3.5" />}
            >
              Save assessment
            </Button>
          </div>
        </div>
      }
    >
      <form id="assessment-form" onSubmit={handleSubmit} className="space-y-5">
        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Reviewer
            </span>
            <input
              type="text"
              value={form.reviewerName}
              onChange={(event) => setForm((f) => ({ ...f, reviewerName: event.target.value }))}
              placeholder={reviewerName || "Reviewer name"}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Overall rating
            </span>
            <select
              value={form.overallRating ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                setOverallTouched(Boolean(value));
                setForm((f) => {
                  const average = averageRating(f);
                  return {
                    ...f,
                    overallRating: value
                      ? Number(value)
                      : average == null
                        ? null
                        : Math.round(average),
                  };
                });
              }}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
            >
              <option value="">Not rated</option>
              {RATINGS.map((rating) => (
                <option key={rating} value={rating}>
                  {rating} / 5
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[10px] text-slate-400">
              Auto-calculated from competency ratings unless you choose one.
            </span>
          </label>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-[22%] px-2.5 py-2">Competency</th>
                <th className="w-[13%] px-2.5 py-2">Rating</th>
                <th className="w-[65%] px-2.5 py-2">Comments / evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {COMPETENCIES.map((competency) => {
                const entry = form.ratings[competency.key] || {};
                return (
                  <tr key={competency.key} className="align-top">
                    <td className="px-2.5 py-2">
                      <p className="font-semibold text-slate-800">{competency.label}</p>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-400">{competency.what}</p>
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="flex flex-wrap gap-1" role="group" aria-label={`${competency.label} rating`}>
                        {RATINGS.map((rating) => (
                          <button
                            key={rating}
                            type="button"
                            aria-pressed={entry.rating === rating}
                            onClick={() => setRating(competency.key, rating)}
                            className={cn(
                              "size-7 rounded-md text-xs font-semibold transition-colors",
                              entry.rating === rating
                                ? "bg-[#2684FF] text-white shadow-sm"
                                : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                            )}
                          >
                            {rating}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="px-2.5 py-2">
                      <textarea
                        rows={2}
                        value={entry.comments || ""}
                        onChange={(event) => setComments(competency.key, event.target.value)}
                        placeholder="Evidence, examples, or context…"
                        className="w-full resize-y rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ASSESSMENT_FIELDS.map((field) => (
            <label key={field.key} className="block">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {field.label}
              </span>
              <textarea
                rows={3}
                value={form[field.key]}
                onChange={(event) => setForm((f) => ({ ...f, [field.key]: event.target.value }))}
                className="mt-1 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-700 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
              />
            </label>
          ))}
        </div>

        {saving ? (
          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Loader2 className="size-3 animate-spin" /> Saving assessment…
          </p>
        ) : null}
      </form>
    </ReportModal>
  );
}

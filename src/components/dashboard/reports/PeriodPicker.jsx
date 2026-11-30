"use client";

import { CalendarRange } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  currentIsoWeekKey,
  currentMonthKey,
  isoWeekKey,
  monthKey,
  monthLabel,
  resolveReportPeriod,
  weekDateKeys,
  weekLabel,
} from "@/lib/performanceReports.calc";

const MODES = [
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "custom", label: "Custom" },
];

function shiftWeek(offset = 0) {
  return isoWeekKey(new Date(Date.now() - offset * 7 * 86400000));
}

function shiftMonth(offset = 0) {
  const now = new Date();
  return monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1)));
}

function DateField({ label, value, onChange, min, max, type = "date" }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <input
        type={type}
        value={value || ""}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm transition-colors focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
      />
    </label>
  );
}

export function PeriodPicker({ value, onChange, className }) {
  const mode = value?.mode || "week";
  const week = value?.week || currentIsoWeekKey();
  const month = value?.month || currentMonthKey();
  const weekKeys = weekDateKeys(week);
  const start = value?.start || weekKeys.start;
  const end = value?.end || weekKeys.end;

  const periodLabel =
    mode === "week"
      ? weekLabel(week)
      : mode === "month"
        ? monthLabel(month)
        : resolveReportPeriod({ start, end })?.label || "Select a start and end date";

  function changeMode(nextMode) {
    if (nextMode === mode) return;
    if (nextMode === "week") {
      const keys = weekDateKeys(week);
      onChange?.({ ...value, mode: nextMode, week, start: keys.start, end: keys.end });
    } else if (nextMode === "month") {
      onChange?.({ ...value, mode: nextMode, month });
    } else {
      onChange?.({ ...value, mode: nextMode, start, end });
    }
  }

  function changeWeekDate(dateKey) {
    if (!dateKey) return;
    const nextWeek = isoWeekKey(dateKey);
    const keys = weekDateKeys(nextWeek);
    onChange?.({ ...value, mode: "week", week: nextWeek, start: keys.start, end: keys.end });
  }

  function changeStart(nextStart) {
    if (!nextStart) return;
    const nextEnd = end && nextStart > end ? nextStart : end;
    onChange?.({ ...value, mode: "custom", start: nextStart, end: nextEnd });
  }

  function changeEnd(nextEnd) {
    if (!nextEnd) return;
    const nextStart = start && nextEnd < start ? nextEnd : start;
    onChange?.({ ...value, mode: "custom", start: nextStart, end: nextEnd });
  }

  function applyWeek(nextWeek) {
    const keys = weekDateKeys(nextWeek);
    onChange?.({ ...value, mode: "week", week: nextWeek, start: keys.start, end: keys.end });
  }

  function applyMonth(nextMonth) {
    onChange?.({ ...value, mode: "month", month: nextMonth });
  }

  const presets = [
    { key: "this-week", label: "This week", active: mode === "week" && week === shiftWeek(0), run: () => applyWeek(shiftWeek(0)) },
    { key: "last-week", label: "Last week", active: mode === "week" && week === shiftWeek(1), run: () => applyWeek(shiftWeek(1)) },
    { key: "this-month", label: "This month", active: mode === "month" && month === shiftMonth(0), run: () => applyMonth(shiftMonth(0)) },
    { key: "last-month", label: "Last month", active: mode === "month" && month === shiftMonth(1), run: () => applyMonth(shiftMonth(1)) },
  ];

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-500">Period</span>
          <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm">
            {MODES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => changeMode(item.key)}
                className={cn(
                  "h-8 rounded-md px-3 text-xs font-semibold transition-colors",
                  mode === item.key
                    ? "bg-[#2684FF] text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {mode === "week" ? (
          <DateField
            label="Week of"
            value={weekKeys.start}
            onChange={changeWeekDate}
          />
        ) : null}

        {mode === "month" ? (
          <DateField label="Month" type="month" value={month} onChange={applyMonth} />
        ) : null}

        {mode === "custom" ? (
          <>
            <DateField label="From" value={start} max={end} onChange={changeStart} />
            <DateField label="To" value={end} min={start} onChange={changeEnd} />
          </>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <CalendarRange className="size-3.5 text-slate-400" />
        {presets.map((preset) => (
          <button
            key={preset.key}
            type="button"
            onClick={preset.run}
            className={cn(
              "rounded-md px-2 py-1 text-[10px] font-semibold transition-colors",
              preset.active
                ? "bg-[#2684FF]/10 text-[#0052CC]"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            )}
          >
            {preset.label}
          </button>
        ))}
        <span className="ml-auto text-[10px] text-slate-400">{periodLabel}</span>
      </div>
    </div>
  );
}

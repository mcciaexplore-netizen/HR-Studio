import React, { useState } from "react";
import { AttendanceLog, Employee, Task } from "../types";
import { FileText, Download } from "lucide-react";
import { buildReport, downloadPdf, downloadWord, rangeFor, type Period } from "./workReport";

const STATUSES: Task["status"][] = ["Not started", "In progress", "Blocked", "Done"];
const tone: Record<Task["status"], string> = {
  "Not started": "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  "In progress": "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
  Blocked: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300",
  Done: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
};
const barTone: Record<Task["status"], string> = {
  "Not started": "bg-slate-400",
  "In progress": "bg-indigo-500",
  Blocked: "bg-red-500",
  Done: "bg-emerald-500",
};

export const openTasks = (tasks: Task[], employeeId: string) =>
  tasks.filter((t) => t.employeeId === employeeId && t.status !== "Done");

export function ProgressBar({ value, status }: { value: number; status: Task["status"] }) {
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
    >
      <div className={`h-full rounded-full ${barTone[status]}`} style={{ width: `${value}%` }} />
    </div>
  );
}

interface Props {
  employee: Employee;
  manager?: Employee;
  reports: Employee[];
  tasks: Task[];
  attendance?: AttendanceLog[];
  canManage: boolean;
  onAdd: (data: any) => Promise<boolean>;
  onUpdate: (id: string, data: any) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export default function EmployeeWork({ employee, manager, reports, tasks, attendance = [], canManage, onAdd, onUpdate, onDelete }: Props) {
  const mine = tasks.filter((t) => t.employeeId === employee.id);
  const active = mine.filter((t) => t.status !== "Done");
  const done = mine.filter((t) => t.status === "Done");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [editing, setEditing] = useState("");
  const [progress, setProgress] = useState(0);
  const [showReport, setShowReport] = useState(false);
  const [period, setPeriod] = useState<Period>("weekly");
  const [offset, setOffset] = useState(0);
  const report = showReport && canManage ? buildReport(employee, manager, tasks, attendance, period, rangeFor(period, offset)) : null;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (await onAdd({ employeeId: employee.id, title, dueDate, status: "Not started", progress: 0 })) {
      setTitle("");
      setDueDate("");
    }
  }
  const row = (task: Task) => (
    <li key={task.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold break-words">{task.title}</p>
          {task.dueDate && <p className="text-xs text-slate-500">Due {task.dueDate}</p>}
        </div>
        {canManage ? (
          <select
            aria-label={`Status of ${task.title}`}
            className="text-xs"
            value={task.status}
            onChange={(e) => void onUpdate(task.id, { status: e.target.value })}
          >
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        ) : (
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full h-fit ${tone[task.status]}`}>{task.status}</span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <ProgressBar value={task.progress} status={task.status} />
        <span className="text-xs font-mono text-slate-500 w-10 text-right">{task.progress}%</span>
      </div>
      {canManage && (
        <div className="flex items-center gap-3 text-xs">
          {editing === task.id ? (
            <>
              <input aria-label="Progress percent" type="range" min={0} max={100} step={5} value={progress} onChange={(e) => setProgress(Number(e.target.value))} />
              <span className="font-mono">{progress}%</span>
              <button className="underline text-indigo-600" onClick={async () => { if (await onUpdate(task.id, { progress, status: progress >= 100 ? "Done" : task.status === "Not started" && progress > 0 ? "In progress" : task.status })) setEditing(""); }}>Save</button>
              <button className="underline" onClick={() => setEditing("")}>Cancel</button>
            </>
          ) : (
            <>
              <button className="underline text-indigo-600" onClick={() => { setEditing(task.id); setProgress(task.progress); }}>Update progress</button>
              <button className="underline text-red-600" onClick={() => { if (confirm(`Remove task "${task.title}"?`)) void onDelete(task.id); }}>Remove</button>
            </>
          )}
        </div>
      )}
    </li>
  );

  return (
    <section className="account-panel space-y-4">
      <div className="flex flex-wrap justify-between gap-2 items-baseline">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-bold text-lg">Current work</h3>
          {canManage && <button type="button" aria-expanded={showReport} onClick={() => setShowReport((v) => !v)} className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors">
            <FileText size={16} aria-hidden="true" />{showReport ? "Hide reports" : "Weekly & monthly reports"}
          </button>}
        </div>
        <p className="text-xs text-slate-500">
          Reports to <strong className="text-slate-700 dark:text-slate-200">{manager ? `${manager.name} · ${manager.role}` : "no one (top of the structure)"}</strong>
          {reports.length > 0 && <> · {reports.length} direct report{reports.length > 1 ? "s" : ""}</>}
        </p>
      </div>
      {report && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div role="tablist" className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-sm">
              {(["weekly", "monthly"] as Period[]).map((p) => (
                <button key={p} role="tab" aria-selected={period === p} onClick={() => { setPeriod(p); setOffset(0); }} className={`px-3 py-1.5 font-semibold ${period === p ? "bg-indigo-600 text-white" : ""}`}>{p === "weekly" ? "Weekly" : "Monthly"}</button>
              ))}
            </div>
            <div className="inline-flex items-center gap-2 text-sm">
              <button aria-label="Previous period" className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700" onClick={() => setOffset((o) => o - 1)}>←</button>
              <span className="font-medium min-w-[11rem] text-center">{report.range.label}</span>
              <button aria-label="Next period" className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30" disabled={offset >= 0} onClick={() => setOffset((o) => o + 1)}>→</button>
            </div>
            <div className="flex gap-2 ml-auto">
              <button className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white px-3 py-1.5 text-sm font-semibold" onClick={() => downloadPdf(report)}><Download size={15} aria-hidden="true" />PDF</button>
              <button className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-600 text-indigo-700 dark:text-indigo-300 px-3 py-1.5 text-sm font-semibold" onClick={() => downloadWord(report)}><Download size={15} aria-hidden="true" />Word</button>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Attendance: {report.attendance.logged ? `${report.attendance.present} present (${report.attendance.late} late), ${report.attendance.leave} on leave` : "none logged"}
          </p>
          {([["Completed in this period", report.completed], ["In progress / pending", report.ongoing]] as [string, Task[]][]).map(([heading, list]) => (
            <div key={heading}>
              <h4 className="text-sm font-semibold mb-2">{heading} ({list.length})</h4>
              {list.length === 0 ? <p className="text-xs text-slate-500">None</p> : (
                <ul className="space-y-2">{list.map((t) => (
                  <li key={t.id} className="text-sm flex flex-wrap justify-between gap-2"><span>{t.title}</span><span className="text-xs text-slate-500">{t.status} · {t.progress}%{t.completedAt ? ` · ${t.completedAt}` : ""}</span></li>
                ))}</ul>
              )}
            </div>
          ))}
        </div>
      )}
      {active.length === 0 ? (
        <p className="text-sm text-slate-500">No active tasks{canManage ? " — add one below." : "."}</p>
      ) : (
        <ul className="space-y-3">{active.map(row)}</ul>
      )}
      {done.length > 0 && (
        <details>
          <summary className="text-xs text-slate-500 cursor-pointer">Completed ({done.length})</summary>
          <ul className="space-y-3 mt-3">{done.map(row)}</ul>
        </details>
      )}
      {canManage && (
        <form onSubmit={add} className="flex flex-wrap items-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <label className="account-field flex-1 min-w-[12rem]">Assign a task<input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Prepare member event checklist" /></label>
          <label className="account-field">Due date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
          <button className="account-primary">Add task</button>
        </form>
      )}
    </section>
  );
}

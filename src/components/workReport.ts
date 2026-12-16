import { jsPDF } from "jspdf";
import { AttendanceLog, Employee, Task } from "../types";

export type Period = "weekly" | "monthly";
export interface Range { start: string; end: string; label: string }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmt = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** offset 0 = current week/month, -1 = previous, etc. Weeks run Monday to Sunday. */
export function rangeFor(period: Period, offset: number, now = new Date()): Range {
  if (period === "weekly") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + offset * 7);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { start: iso(start), end: iso(end), label: `${fmt(iso(start))} – ${fmt(iso(end))}` };
  }
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  return { start: iso(start), end: iso(end), label: start.toLocaleDateString("en-IN", { month: "long", year: "numeric" }) };
}

export function buildReport(employee: Employee, manager: Employee | undefined, tasks: Task[], attendance: AttendanceLog[], period: Period, range: Range) {
  const mine = tasks.filter((t) => t.employeeId === employee.id);
  const started = (t: Task) => t.createdAt || t.completedAt || t.updatedAt || range.start;
  const inRange = (d?: string) => !!d && d >= range.start && d <= range.end;
  const completed = mine.filter((t) => t.status === "Done" && inRange(t.completedAt));
  const ongoing = mine.filter((t) => t.status !== "Done" && started(t) <= range.end);
  const days = attendance.filter((a) => a.employeeId === employee.id && a.date >= range.start && a.date <= range.end);
  const present = days.filter((a) => a.status === "Present" || a.status === "Late").length;
  return {
    title: `${period === "weekly" ? "Weekly" : "Monthly"} work report`,
    employee, manager, range, completed, ongoing,
    attendance: { present, late: days.filter((a) => a.status === "Late").length, leave: days.filter((a) => a.status === "On Leave").length, logged: days.length },
  };
}
export type Report = ReturnType<typeof buildReport>;

const lines = (r: Report) => {
  const t = (x: Task) => `${x.title} — ${x.status}, ${x.progress}%${x.dueDate ? `, due ${fmt(x.dueDate)}` : ""}`;
  return {
    meta: [
      ["Employee", `${r.employee.name} (${r.employee.role}, ${r.employee.department})`],
      ["Reports to", r.manager ? r.manager.name : "—"],
      ["Period", r.range.label],
      ["Attendance", r.attendance.logged ? `${r.attendance.present} present (${r.attendance.late} late), ${r.attendance.leave} on leave` : "No attendance logged"],
    ] as [string, string][],
    sections: [
      ["Completed in this period", r.completed.map((x) => `${x.title} — completed ${x.completedAt ? fmt(x.completedAt) : ""}`)],
      ["In progress / pending", r.ongoing.map(t)],
    ] as [string, string[]][],
  };
};

const fileName = (r: Report, ext: string) => `${r.employee.name.replace(/[^\w]+/g, "_")}_${r.title.split(" ")[0].toLowerCase()}_report_${r.range.start}.${ext}`;

export function downloadPdf(r: Report) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const { meta, sections } = lines(r);
  const margin = 48, width = 595 - margin * 2;
  let y = margin;
  const ensure = (h: number) => { if (y + h > 800) { doc.addPage(); y = margin; } };
  doc.setFont("helvetica", "bold").setFontSize(18).text(r.title, margin, y); y += 26;
  doc.setFontSize(10).setFont("helvetica", "normal");
  for (const [k, v] of meta) {
    const wrapped = doc.splitTextToSize(v, width - 90);
    ensure(wrapped.length * 14);
    doc.setTextColor(100).text(k, margin, y); doc.setTextColor(20).text(wrapped, margin + 90, y);
    y += wrapped.length * 14;
  }
  for (const [heading, items] of sections) {
    y += 14; ensure(30);
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(0).text(`${heading} (${items.length})`, margin, y); y += 18;
    doc.setFont("helvetica", "normal").setFontSize(10);
    if (!items.length) { doc.setTextColor(120).text("None", margin, y); y += 14; }
    for (const item of items) {
      const wrapped = doc.splitTextToSize(item, width - 14);
      ensure(wrapped.length * 14 + 4);
      doc.setTextColor(20).text("•", margin, y); doc.text(wrapped, margin + 14, y);
      y += wrapped.length * 14 + 4;
    }
  }
  doc.setFontSize(8).setTextColor(130).text(`Generated ${new Date().toLocaleString("en-IN")}`, margin, 825);
  doc.save(fileName(r, "pdf"));
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Word-compatible document (HTML in a .doc container) – opens in Word, Google Docs and LibreOffice. */
export function downloadWord(r: Report) {
  const { meta, sections } = lines(r);
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(r.title)}</title></head><body style="font-family:Calibri,Arial,sans-serif"><h1>${esc(r.title)}</h1><table cellpadding="4">${meta.map(([k, v]) => `<tr><td style="color:#555"><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`).join("")}</table>${sections.map(([h, items]) => `<h2>${esc(h)} (${items.length})</h2>${items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "<p><i>None</i></p>"}`).join("")}<p style="color:#888;font-size:9pt">Generated ${esc(new Date().toLocaleString("en-IN"))}</p></body></html>`;
  const url = URL.createObjectURL(new Blob(["\ufeff", html], { type: "application/msword" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName(r, "doc") });
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

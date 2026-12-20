import { useEffect, useState } from "react";
import { Eye, Plus, Trash2, X } from "lucide-react";
import api, { getErrorMessage } from "../api";
import { addDays, daysBetweenInclusive, formatTime12, minuteOfDay } from "../utils";
import TimeInput from "./TimeInput";

const emptyTemplate = () => ({ title: "", startTime: "09:00", endTime: "10:00", category: "Work", priority: "Medium", notes: "" });
const weekDays = [
  { value: 1, label: "Mon" }, { value: 2, label: "Tue" }, { value: 3, label: "Wed" },
  { value: 4, label: "Thu" }, { value: 5, label: "Fri" }, { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

export default function TimeDateFixerModal({ startDate, onClose, onSubmit, onBatchDelete }) {
  const [form, setForm] = useState({
    name: "Class Day Routine",
    startDate,
    endDate: addDays(startDate, 364),
    days: 365,
    pattern: "Custom Schedule",
    routineType: "Class Day",
    weekdays: [1, 2, 3, 4, 5, 6],
    customDates: [],
    conflictMode: "Skip Conflicting Slots",
    templates: [emptyTemplate()],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [section, setSection] = useState("create");
  const [batches, setBatches] = useState([]);
  const [visibleBatchId, setVisibleBatchId] = useState("");
  const [batchItems, setBatchItems] = useState([]);
  useEffect(() => {
    api.get("/routines").then(({ data }) => setBatches(data)).catch((e) => setError(getErrorMessage(e)));
  }, []);
  const update = (key, value) => setForm((current) => {
    if (key === "startDate") {
      if (!value) return { ...current, startDate: value };
      const endDate = current.endDate && current.endDate >= value
        ? current.endDate
        : addDays(value, Math.max(1, Number(current.days) || 1) - 1);
      const days = Math.min(365, Math.max(1, daysBetweenInclusive(value, endDate)));
      return { ...current, startDate: value, endDate: addDays(value, days - 1), days };
    }
    if (key === "endDate") {
      if (!value || !current.startDate) return { ...current, endDate: value };
      const clampedEnd = value < current.startDate ? current.startDate : value;
      const days = Math.min(365, Math.max(1, daysBetweenInclusive(current.startDate, clampedEnd)));
      return { ...current, endDate: addDays(current.startDate, days - 1), days };
    }
    if (key === "days") {
      const numeric = Number(value);
      const clampedDays = Number.isFinite(numeric) ? Math.min(365, Math.max(1, Math.round(numeric))) : 1;
      return {
        ...current,
        days: value,
        endDate: current.startDate ? addDays(current.startDate, clampedDays - 1) : current.endDate,
      };
    }
    return { ...current, [key]: value };
  });
  const updateTemplate = (index, key, value) => setForm((current) => ({ ...current, templates: current.templates.map((template, i) => i === index ? { ...template, [key]: value } : template) }));
  function changeRoutineType(routineType) {
    setForm((current) => ({
      ...current,
      routineType,
      name: ["Class Day Routine", "Holiday Routine"].includes(current.name) ? `${routineType} Routine` : current.name,
      pattern: "Custom Schedule",
      weekdays: routineType === "Class Day" ? [1, 2, 3, 4, 5, 6] : routineType === "Holiday" ? [0] : [],
      customDates: routineType === "Holiday" ? current.customDates : [],
    }));
  }
  function toggleWeekday(day) {
    setForm((current) => ({
      ...current,
      weekdays: current.weekdays.includes(day)
        ? current.weekdays.filter((value) => value !== day)
        : [...current.weekdays, day],
    }));
  }
  function updateHolidayDate(index, value) {
    setForm((current) => ({ ...current, customDates: current.customDates.map((date, i) => i === index ? value : date) }));
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await onSubmit({
        ...form,
        days: Number(form.days),
        templates: form.templates.map((template) => ({
          ...template,
          endsNextDay: minuteOfDay(template.endTime) <= minuteOfDay(template.startTime),
        })),
      });
      setBatches((current) => [result.batch, ...current]);
      setSection("batches");
    }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function toggleBatch(batchId) {
    setError("");
    if (visibleBatchId === batchId) {
      setVisibleBatchId("");
      return;
    }
    try {
      const { data } = await api.get(`/routines/${batchId}/items`);
      setBatchItems(data);
      setVisibleBatchId(batchId);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }
  async function deleteBatch(batch) {
    if (!window.confirm(`Delete "${batch.name}" and all of its schedule blocks?`)) return;
    setBusy(true);
    setError("");
    try {
      await api.delete(`/routines/${batch._id}`);
      setBatches((current) => current.filter((entry) => entry._id !== batch._id));
      if (visibleBatchId === batch._id) setVisibleBatchId("");
      await onBatchDelete();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card routine-modal">
        <div className="modal-heading"><div><div className="panel-eyebrow">TIME & DATE FIXER</div><h2>Routine manager</h2><p className="muted small">Generate repeatable schedules and manage existing routine batches.</p></div><button className="icon-button" onClick={onClose}><X size={18} /></button></div>
        <div className="routine-section-tabs"><button className={section === "create" ? "active" : ""} onClick={() => setSection("create")}>Generate routine</button><button className={section === "batches" ? "active" : ""} onClick={() => setSection("batches")}>Saved batches <span>{batches.length}</span></button></div>
        {section === "create" && <form onSubmit={submit}>
          <div className="routine-fields">
            <label>Routine type<select value={form.routineType} onChange={(e) => changeRoutineType(e.target.value)}><option>Class Day</option><option>Holiday</option><option>Custom</option></select></label>
            <label>Routine name<input required maxLength={120} value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="e.g. Morning focus" /></label>
            <label>Start date<input required type="date" value={form.startDate} onChange={(e) => update("startDate", e.target.value)} /></label>
            <label>End date<input required type="date" min={form.startDate} max={form.startDate ? addDays(form.startDate, 364) : undefined} value={form.endDate} onChange={(e) => update("endDate", e.target.value)} /></label>
            <label>Number of days<input required type="number" min="1" max="365" value={form.days} onChange={(e) => update("days", e.target.value)} /></label>
            <label>Pattern filter<select value={form.pattern} onChange={(e) => update("pattern", e.target.value)}>{["Custom Schedule", "All Days", "Weekdays Only", "Weekends Only", "Alternating Odd/Even Days"].map((value) => <option key={value}>{value}</option>)}</select></label>
            {form.pattern === "Custom Schedule" && <div className="span-two day-picker-field"><span className="form-field-title">{form.routineType === "Holiday" ? "Holiday weekdays" : form.routineType === "Class Day" ? "Class weekdays" : "Apply on weekdays"}</span><div className="weekday-picker">{weekDays.map((day) => <label key={day.value} className={form.weekdays.includes(day.value) ? "weekday-choice selected" : "weekday-choice"}><input type="checkbox" checked={form.weekdays.includes(day.value)} onChange={() => toggleWeekday(day.value)} /><span>{day.label}</span></label>)}</div></div>}
            {form.routineType === "Holiday" && <div className="span-two custom-holidays"><div className="template-heading"><div><div className="form-field-title">Custom holiday dates</div><span className="field-note">These dates use this holiday schedule, even if they fall on a class weekday.</span></div><button type="button" className="button-outline compact" onClick={() => update("customDates", [...form.customDates, ""])}><Plus size={14} /> Add date</button></div>{form.customDates.map((date, index) => <div className="holiday-date-row" key={index}><input required aria-label={`Custom holiday date ${index + 1}`} type="date" value={date} onChange={(e) => updateHolidayDate(index, e.target.value)} /><button type="button" className="icon-button danger-hover" aria-label="Remove holiday date" onClick={() => update("customDates", form.customDates.filter((_, i) => i !== index))}><Trash2 size={15} /></button></div>)}</div>}
            <label className="span-two">Conflict mode<select value={form.conflictMode} onChange={(e) => update("conflictMode", e.target.value)}><option>Skip Conflicting Slots</option><option>Overwrite Existing Routine Blocks</option></select><span className="field-note">Overwrite replaces colliding routine blocks only; personal blocks are preserved.</span></label>
          </div>
          <div className="template-heading"><div><div className="panel-eyebrow">REPEATING BLOCK TEMPLATES</div><span className="muted small">Times are applied on each matching day. An earlier end time means the block ends the next day.</span></div><button type="button" className="button-outline compact" onClick={() => update("templates", [...form.templates, emptyTemplate()])}><Plus size={14} /> Add block</button></div>
          <div className="template-list">{form.templates.map((template, index) => <div className="template-row" key={index}>
            <label>Title<input required value={template.title} onChange={(e) => updateTemplate(index, "title", e.target.value)} placeholder="Focus session" /></label>
            <div className="field-label">Start<TimeInput required ariaLabel={`Template ${index + 1} start time`} value={template.startTime} onChange={(value) => updateTemplate(index, "startTime", value)} /></div>
            <div className="field-label">End<TimeInput required ariaLabel={`Template ${index + 1} end time`} value={template.endTime} onChange={(value) => updateTemplate(index, "endTime", value)} /></div>
            <label>Category<select value={template.category} onChange={(e) => updateTemplate(index, "category", e.target.value)}>{["Coding", "Study", "Fitness", "Work", "Personal"].map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>Priority<select value={template.priority} onChange={(e) => updateTemplate(index, "priority", e.target.value)}>{["High", "Medium", "Low"].map((value) => <option key={value}>{value}</option>)}</select></label>
            <button type="button" className="icon-button danger-hover" aria-label="Remove template" disabled={form.templates.length < 2} onClick={() => update("templates", form.templates.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
            <label className="template-notes">Notes<input maxLength={2000} value={template.notes || ""} onChange={(e) => updateTemplate(index, "notes", e.target.value)} placeholder="Optional notes for generated blocks..." /></label>
          </div>)}</div>
          {error && <div className="conflict-alert"><span>{error}</span></div>}
          <div className="form-actions modal-actions"><button type="button" className="button-quiet" onClick={onClose}>Cancel</button><button className="button-primary" disabled={busy}>{busy ? "Generating..." : "Generate routine"}</button></div>
        </form>}
        {section === "batches" && <div className="batch-list">
          {batches.map((batch) => <article className="batch-card" key={batch._id}>
            <div className="batch-card-heading"><div><strong>{batch.name}</strong><div className="muted small">{batch.routineType || "Custom"} · {batch.startDate} · {batch.days} days · {batch.itemCount} blocks</div></div><div className="batch-actions"><button className="icon-button" title="View batch blocks" onClick={() => toggleBatch(batch._id)}><Eye size={15} /></button><button className="icon-button danger-hover" title="Delete batch and its blocks" disabled={busy} onClick={() => deleteBatch(batch)}><Trash2 size={15} /></button></div></div>
            {visibleBatchId === batch._id && <div className="batch-items">{batchItems.length ? batchItems.map((item) => <div key={item._id}><span>{item.date}</span><strong>{formatTime12(item.startTime)}–{formatTime12(item.endTime)}{item.endsNextDay ? " +1 day" : ""}</strong><span>{item.title}</span><span className="muted">{item.category}</span></div>) : <div className="muted small">This batch has no remaining schedule blocks.</div>}</div>}
          </article>)}
          {!batches.length && <div className="empty-state"><Eye size={22} /><div>No saved routines yet</div><span>Generated batches will appear here for review and deletion.</span></div>}
        </div>}
        {section === "batches" && error && <div className="conflict-alert">{error}</div>}
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Clock3, Eye, Plus, RefreshCw, StickyNote, Trash2, X } from "lucide-react";
import api, { getErrorMessage } from "../api";
import { addDays, dateKey, effectiveEndDate, formatDay, formatTime12, minuteOfDay, pad } from "../utils";
import TimeInput from "./TimeInput";

const categories = ["Coding", "Study", "Fitness", "Work", "Personal"];
const priorities = ["High", "Medium", "Low"];
const TOTAL_HOURS = 24;
const GRID_MINUTES = TOTAL_HOURS * 60;

function layoutTimeBlocks(blocks) {
  if (!blocks.length) return [];
  const sorted = [...blocks].sort((a, b) => a.top - b.top || b.height - a.height);
  const clusters = [];
  let cluster = [];
  let clusterMaxBottom = -1;

  for (const block of sorted) {
    if (cluster.length && block.top >= clusterMaxBottom - 0.05) {
      clusters.push(cluster);
      cluster = [];
      clusterMaxBottom = -1;
    }
    cluster.push(block);
    clusterMaxBottom = Math.max(clusterMaxBottom, block.bottom);
  }
  if (cluster.length) clusters.push(cluster);

  const laidOut = [];
  for (const group of clusters) {
    const columnEnds = [];
    for (const block of group) {
      let col = columnEnds.findIndex((end) => end <= block.top + 0.05);
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(block.bottom);
      } else {
        columnEnds[col] = block.bottom;
      }
      block.col = col;
    }
    const totalCols = columnEnds.length;
    for (const block of group) {
      laidOut.push({ ...block, totalCols });
    }
  }
  return laidOut;
}

function blankTask(date, backlog = false) {
  return { title: "", date, endDate: date, startTime: backlog ? "" : "09:00", endTime: backlog ? "" : "10:00", duration: backlog ? 30 : null, category: "Personal", priority: "Medium", notes: "" };
}

function TaskForm({ date, backlog, onSave, onCancel }) {
  const [task, setTask] = useState(blankTask(date, backlog));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const update = (key, value) => setTask((current) => {
    if (key === "date") {
      return { ...current, date: value, endDate: !current.endDate || current.endDate < value ? value : current.endDate };
    }
    return { ...current, [key]: value };
  });
  async function submit(event) {
    event.preventDefault();
    const endDate = task.endDate || task.date;
    if (endDate < task.date) {
      setError("End date cannot be before start date.");
      return;
    }
    if (!backlog && endDate === task.date && minuteOfDay(task.endTime) <= minuteOfDay(task.startTime)) {
      setError("End time must be after start time on the same date, or set a later end date.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...task,
        endDate,
        duration: backlog ? Number(task.duration) : undefined,
        endsNextDay: !backlog && endDate > task.date,
      });
    }
    catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }
  return (
    <form className="task-form" onSubmit={submit}>
      <input autoFocus required maxLength={120} placeholder="What are you working on?" value={task.title} onChange={(e) => update("title", e.target.value)} />
      <div className="form-time-row"><label>Start date<input required type="date" value={task.date} onChange={(e) => update("date", e.target.value)} /></label><label>End date<input required type="date" min={task.date} value={task.endDate} onChange={(e) => update("endDate", e.target.value)} /></label></div>
      {backlog ? <label>Estimated minutes<input type="number" min="1" max="1440" value={task.duration} onChange={(e) => update("duration", e.target.value)} /></label> :
        <><div className="form-time-row"><div className="field-label">Start time<TimeInput required ariaLabel="Start time" value={task.startTime} onChange={(value) => update("startTime", value)} /></div><div className="field-label">End time<TimeInput required ariaLabel="End time" value={task.endTime} onChange={(value) => update("endTime", value)} /></div></div><span className="field-note">Set End date after Start date for overnight or multi-day blocks.</span></>}
      <div className="form-time-row"><label>Category<select value={task.category} onChange={(e) => update("category", e.target.value)}>{categories.map((x) => <option key={x}>{x}</option>)}</select></label><label>Priority<select value={task.priority} onChange={(e) => update("priority", e.target.value)}>{priorities.map((x) => <option key={x}>{x}</option>)}</select></label></div>
      <label>Notes<textarea rows={3} maxLength={2000} placeholder="Optional notes, checklist, or links..." value={task.notes} onChange={(e) => update("notes", e.target.value)} /></label>
      {error && <div className="conflict-alert">{error}</div>}
      <div className="form-actions"><button type="button" className="button-quiet" onClick={onCancel}>Cancel</button><button className="button-primary" disabled={saving}>{saving ? "Saving..." : "Save task"}</button></div>
    </form>
  );
}

function NotesModal({ item, onSave, onCancel }) {
  const [notes, setNotes] = useState(item.notes || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(item, notes);
      onCancel();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="modal-card small-modal">
        <div className="modal-heading">
          <div>
            <div className="panel-eyebrow">BLOCK NOTES</div>
            <h2>{item.title}</h2>
            {item.startTime && <p className="muted small">{formatTime12(item.startTime)}–{formatTime12(item.endTime)} · {item.category}</p>}
          </div>
          <button className="icon-button" onClick={onCancel}><X size={18} /></button>
        </div>
        <form className="task-form" onSubmit={submit}>
          <label>Notes
            <textarea autoFocus rows={5} maxLength={2000} placeholder="Add notes, reminders, or links for this block..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          {error && <div className="conflict-alert">{error}</div>}
          <div className="form-actions">
            <button type="button" className="button-quiet" onClick={onCancel}>Cancel</button>
            <button className="button-primary" disabled={saving}>{saving ? "Saving..." : "Save notes"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function DynamicPlanner({ date, items, routines = [], onCreate, onSetStatus, onUpdateNotes, onDelete, onDeleteRoutine, onAutoSlot, onPush, onOpenRoutine, now }) {
  const [adding, setAdding] = useState(false);
  const [addingBacklog, setAddingBacklog] = useState(false);
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [editingNotesItem, setEditingNotesItem] = useState(null);
  const [visibleBatchId, setVisibleBatchId] = useState("");
  const [batchItems, setBatchItems] = useState([]);
  const [conflict, setConflict] = useState("");
  const backlog = useMemo(() => items.filter((item) => !item.startTime), [items]);
  const selectedDayKey = dateKey(date);
  const scheduled = useMemo(() => items.filter((item) => item.startTime).sort((a, b) => {
    const startA = a.date < selectedDayKey ? 0 : minuteOfDay(a.startTime);
    const startB = b.date < selectedDayKey ? 0 : minuteOfDay(b.startTime);
    return startA - startB;
  }), [items, selectedDayKey]);
  const nextDayKey = addDays(selectedDayKey, 1);
  const startHour = useMemo(() => {
    const routineStarts = scheduled
      .filter((item) => item.routineBatchId && item.date === selectedDayKey)
      .map((item) => minuteOfDay(item.startTime));
    if (!routineStarts.length) return 0;
    return Math.floor(Math.min(...routineStarts) / 60);
  }, [scheduled, selectedDayKey]);
  const windowStart = startHour * 60;
  const windowEnd = windowStart + GRID_MINUTES;
  const isToday = dateKey(date) === dateKey(now);
  const isNextDay = dateKey(now) === nextDayKey;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const markerMinutes = isToday
    ? currentMinutes
    : isNextDay && startHour > 0 && currentMinutes <= startHour * 60
      ? 1440 + currentMinutes
      : null;
  const hasMarker = markerMinutes !== null && markerMinutes >= windowStart && markerMinutes <= windowEnd;
  const markerTop = hasMarker
    ? Math.max(0, Math.min(100, ((markerMinutes - windowStart) / GRID_MINUTES) * 100))
    : 0;
  const windowStartLabel = formatTime12(`${pad(startHour)}:00`);
  const positionedBlocks = useMemo(() => {
    const prepared = [];
    for (const item of scheduled) {
      const blockEndDate = effectiveEndDate(item);
      const startsBefore = item.date < selectedDayKey;
      const endsAfter = blockEndDate > selectedDayKey;
      const spansMultipleDays = blockEndDate > item.date;
      const start = startsBefore ? 0 : minuteOfDay(item.startTime);
      const end = endsAfter
        ? (blockEndDate > nextDayKey ? 2880 : 1440 + minuteOfDay(item.endTime))
        : minuteOfDay(item.endTime);
      const clampedStart = Math.max(start, windowStart);
      const clampedEnd = Math.min(end, windowEnd);
      if (clampedEnd <= clampedStart) continue;
      const rawHeight = ((clampedEnd - clampedStart) / GRID_MINUTES) * 100;
      const height = Math.max(rawHeight, 2.4);
      const top = ((clampedStart - windowStart) / GRID_MINUTES) * 100;
      prepared.push({
        item,
        top,
        height,
        bottom: top + height,
        isCompact: height < 4.5,
        displayStart: startsBefore ? "00:00" : item.startTime,
        displayEnd: endsAfter && startHour === 0 ? "00:00" : item.endTime,
        spansMultipleDays,
        spanTag: startsBefore && endsAfter ? "MULTI-DAY" : startsBefore ? "CONTINUED" : endsAfter ? "OVERNIGHT" : null,
      });
    }
    return layoutTimeBlocks(prepared);
  }, [scheduled, selectedDayKey, nextDayKey, windowStart, windowEnd, startHour]);

  async function createTask(task) {
    setConflict("");
    try { await onCreate(task); setAdding(false); setAddingBacklog(false); }
    catch (error) { setConflict(error.message); throw error; }
  }
  async function slotTask(itemId) {
    setConflict("");
    try { await onAutoSlot(itemId); setBacklogOpen(false); }
    catch (error) { setConflict(error.message); }
  }
  async function toggleRoutineBatch(batchId) {
    setConflict("");
    if (visibleBatchId === batchId) {
      setVisibleBatchId("");
      return;
    }
    try {
      const { data } = await api.get(`/routines/${batchId}/items`);
      setBatchItems(data);
      setVisibleBatchId(batchId);
    } catch (error) {
      setConflict(getErrorMessage(error));
    }
  }
  return (
    <div className="planner-column">
      <section className="planner-heading">
        <div><div className="panel-eyebrow">DAILY NAVIGATION / {dateKey(date)}</div><h1>{formatDay(date)}</h1><p className="muted">Plan deliberately. Adapt without losing your rhythm.</p></div>
        <div className="planner-actions">
          <button className="button-outline" onClick={() => setBacklogOpen(true)}><Clock3 size={15} /> Backlog <span className="count-pill">{backlog.length}</span></button>
          <button className="button-outline" onClick={onOpenRoutine}><RefreshCw size={15} /> Routine</button>
          <button className="button-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add block</button>
        </div>
      </section>
      {conflict && <div className="conflict-alert"><AlertTriangle size={17} />{conflict}<button onClick={() => setConflict("")} aria-label="Dismiss"><X size={15} /></button></div>}
      <section className="panel timeline-panel">
        <div className="timeline-toolbar">
          <div><div className="panel-eyebrow">TIME-BLOCK TIMELINE</div><div className="muted small">{scheduled.length} scheduled blocks · Full 24 hours ({windowStartLabel} – {windowStartLabel})</div></div>
          <div className="push-controls"><span className="muted small">PUSH REMAINING</span><button onClick={() => onPush(15)}>+15m</button><button onClick={() => onPush(30)}>+30m</button></div>
        </div>
        <div className="timeline-scroll">
          <div className="timeline-grid">
            <div className="hour-labels">{Array.from({ length: TOTAL_HOURS + 1 }, (_, index) => (startHour + index) % 24).map((hour, index) =>
              <div className="hour-label" key={`${hour}-${index}`} style={{ top: `${(index / TOTAL_HOURS) * 100}%` }}>{formatTime12(`${pad(hour)}:00`)}</div>)}</div>
            <div className="timeline-canvas">
              {Array.from({ length: TOTAL_HOURS + 1 }, (_, index) =>
                <div key={index} className={index < TOTAL_HOURS ? "timeline-rule" : "timeline-rule timeline-rule-end"} style={{ top: `${(index / TOTAL_HOURS) * 100}%` }} />)}
              {hasMarker && <div className="now-marker" style={{ top: `${markerTop}%` }}><span>NOW {now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true })}</span></div>}
              {!positionedBlocks.length && <div className="empty-timeline">Your day is open. Add a block or auto-slot from your backlog.</div>}
              {positionedBlocks.map(({ item, top, height, isCompact, displayStart, displayEnd, spansMultipleDays, spanTag, col, totalCols }) => {
                const gap = 6;
                const colStyle = totalCols > 1
                  ? {
                      left: `calc(10px + ${col} * ((100% - ${18 + (totalCols - 1) * gap}px) / ${totalCols} + ${gap}px))`,
                      width: `calc((100% - ${18 + (totalCols - 1) * gap}px) / ${totalCols})`,
                      right: "auto",
                    }
                  : undefined;
                return (
                  <article key={item._id} className={`time-block ${isCompact ? "compact" : ""} ${item.completed ? "done" : ""} ${item.diverted ? "diverted" : ""}`} style={{ top: `${top}%`, height: `${height}%`, ...colStyle }}>
                    <div className="block-main">
                      <div className="block-status-radios" role="radiogroup" aria-label={`Status for ${item.title}`}>
                        <label className={`status-radio status-task ${item.completed ? "selected" : ""}`}>
                          <input type="radio" name={`status-${item._id}`} checked={Boolean(item.completed)} onChange={() => onSetStatus(item, "completed")} />
                          <span className="block-title">{item.title}</span>
                        </label>
                        <label className={`status-radio status-diverted ${item.diverted ? "selected" : ""}`}>
                          <input type="radio" name={`status-${item._id}`} checked={Boolean(item.diverted)} onChange={() => onSetStatus(item, "diverted")} />
                          <span>Diverted</span>
                        </label>
                      </div>
                      <div className="block-meta"><span>{formatTime12(displayStart)}–{formatTime12(displayEnd)}</span>{spansMultipleDays && spanTag && <span className="overnight-tag">{spanTag}</span>}<span className={`category-tag cat-${item.category.toLowerCase()}`}>{item.category}</span><span className={`priority-tag priority-${item.priority.toLowerCase()}`}>{item.priority}</span>{item.routineBatchId && <span className="routine-tag">ROUTINE</span>}</div>
                      {!isCompact && item.notes && <button type="button" className="block-notes" onClick={() => setEditingNotesItem(item)} title="Edit notes">{item.notes}</button>}
                    </div>
                    <div className="block-actions">
                      <button type="button" className={`block-notes-btn ${item.notes ? "has-notes" : ""}`} title={item.notes ? "View or edit notes" : "Add notes"} aria-label={item.notes ? "View or edit notes" : "Add notes"} onClick={() => setEditingNotesItem(item)}><StickyNote size={14} /></button>
                      <button type="button" className="block-delete" title="Delete block" onClick={() => onDelete(item)}><Trash2 size={14} /></button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      <section className="panel routines-panel">
        <div className="timeline-toolbar">
          <div>
            <div className="panel-eyebrow">SAVED ROUTINES</div>
            <div className="muted small">{routines.length} existing routine{routines.length === 1 ? "" : "s"}</div>
          </div>
          <button className="button-outline compact" onClick={onOpenRoutine}><Plus size={14} /> New routine</button>
        </div>
        {routines.length ? (
          <div className="batch-list">
            {routines.map((batch) => (
              <article className="batch-card" key={batch._id}>
                <div className="batch-card-heading">
                  <div>
                    <strong>{batch.name}</strong>
                    <div className="muted small">{batch.routineType || "Custom"} · {batch.startDate} · {batch.days} days · {batch.itemCount} blocks</div>
                  </div>
                  <div className="batch-actions">
                    <button type="button" className="icon-button" title="View routine blocks" onClick={() => toggleRoutineBatch(batch._id)}><Eye size={15} /></button>
                    <button type="button" className="icon-button danger-hover" title="Delete routine and its blocks" onClick={() => onDeleteRoutine(batch)}><Trash2 size={15} /></button>
                  </div>
                </div>
                {visibleBatchId === batch._id && (
                  <div className="batch-items">
                    {batchItems.length ? batchItems.map((item) => (
                      <div key={item._id}>
                        <span>{item.date}</span>
                        <strong>{formatTime12(item.startTime)}–{formatTime12(item.endTime)}{item.endsNextDay ? " +1 day" : ""}</strong>
                        <span>{item.title}{item.notes ? ` · ${item.notes}` : ""}</span>
                        <span className="muted">{item.category}</span>
                      </div>
                    )) : <div className="muted small">This routine has no remaining schedule blocks.</div>}
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="routines-empty muted small">No saved routines yet. Click <strong>New routine</strong> to create a repeatable schedule.</div>
        )}
      </section>
      <div className="planner-bottom"><div><span className="online-dot" /> SYSTEM READY</div><span>Unscheduled tasks stay in your backlog until you place them.</span><button className="text-button" onClick={() => setBacklogOpen(true)}>View backlog <ArrowRight size={13} /></button></div>
      {adding && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setAdding(false)}><div className="modal-card small-modal"><div className="modal-heading"><div><div className="panel-eyebrow">NEW TIME BLOCK</div><h2>Make room for focus</h2></div><button className="icon-button" onClick={() => setAdding(false)}><X size={18} /></button></div><TaskForm date={dateKey(date)} onSave={createTask} onCancel={() => setAdding(false)} /></div></div>}
      {editingNotesItem && <NotesModal item={editingNotesItem} onSave={onUpdateNotes} onCancel={() => setEditingNotesItem(null)} />}
      {backlogOpen && <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setBacklogOpen(false)}><aside className="backlog-drawer"><div className="modal-heading"><div><div className="panel-eyebrow">UNSCHEDULED TASKS</div><h2>Your backlog</h2></div><button className="icon-button" onClick={() => setBacklogOpen(false)}><X size={18} /></button></div><p className="muted small">Auto-slot finds the next available gap from 8:00 AM to 10:00 PM.</p>
        {backlog.map((item) => <div className="backlog-item" key={item._id}><div className="backlog-item-top"><div><strong>{item.title}</strong><div className="muted small">{item.duration} min · {item.category} · {item.priority}</div>{item.notes && <div className="backlog-notes">{item.notes}</div>}</div><div className="block-actions"><button type="button" className={`icon-button ${item.notes ? "has-notes" : ""}`} onClick={() => setEditingNotesItem(item)} title={item.notes ? "Edit notes" : "Add notes"}><StickyNote size={15} /></button><button className="icon-button danger-hover" onClick={() => onDelete(item)} title="Delete task"><Trash2 size={15} /></button></div></div><button className="button-primary auto-slot-button" onClick={() => slotTask(item._id)}>Auto-Slot into {dateKey(date)} <ArrowRight size={14} /></button></div>)}
        {!backlog.length && <div className="empty-state"><Clock3 size={24} /><div>No unscheduled tasks</div><span>Add one to keep it ready for the right moment.</span></div>}
        {!addingBacklog && <button className="button-outline full-width" onClick={() => setAddingBacklog(true)}><Plus size={15} /> Add a backlog task</button>}
        {addingBacklog && <div className="inline-backlog-form"><div className="panel-eyebrow">ADD TO BACKLOG</div><TaskForm date={dateKey(date)} backlog onSave={createTask} onCancel={() => setAddingBacklog(false)} /></div>}
      </aside></div>}
    </div>
  );
}

import { useState } from "react";
import { CalendarDays, Check, Clock3, LoaderCircle, Sparkles, WandSparkles, X } from "lucide-react";
import api, { getErrorMessage } from "../api";
import { addDays, dateKey, formatTime12 } from "../utils";
import TimeInput from "./TimeInput";

const categories = ["Coding", "Study", "Fitness", "Work", "Personal"];
const priorities = ["High", "Medium", "Low"];

function requestContext() {
  const now = new Date();
  return {
    referenceDate: dateKey(now),
    referenceTime: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "local time",
  };
}

function defaultDeadline() {
  const deadline = new Date();
  deadline.setDate(deadline.getDate() + 7);
  return dateKey(deadline);
}

export default function QuickAdd({ onClose, onCreate, onSavePlan, onApplyRebalance }) {
  const [mode, setMode] = useState("quick-add");
  const [text, setText] = useState("");
  const [task, setTask] = useState(null);
  const [goal, setGoal] = useState("");
  const [topics, setTopics] = useState("");
  const [estimatedHours, setEstimatedHours] = useState("5");
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [plan, setPlan] = useState(null);
  const [rebalance, setRebalance] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setError("");
  }

  async function parseQuickAdd(event) {
    event.preventDefault();
    await run(async () => {
      const { data } = await api.post("/ai/parse-task", { text, ...requestContext() });
      const parsed = data.task;
      const fallbackEndDate = parsed.endsNextDay ? addDays(parsed.date, 1) : parsed.date;
      setTask({ ...parsed, endDate: parsed.endDate || fallbackEndDate });
    });
  }

  function updateTaskField(key, value) {
    setTask((current) => {
      if (key === "date") {
        return {
          ...current,
          date: value,
          endDate: !current.endDate || current.endDate < value ? value : current.endDate,
        };
      }
      return { ...current, [key]: value };
    });
  }

  async function saveTask(event) {
    event.preventDefault();
    const endDate = task.endDate || task.date;
    if (endDate < task.date) {
      setError("End date cannot be before start date.");
      return;
    }
    if (Boolean(task.startTime) !== Boolean(task.endTime)) {
      setError("Enter both a start and end time, or leave both blank for the backlog.");
      return;
    }
    if (task.startTime && endDate === task.date && task.endTime <= task.startTime) {
      setError("End time must be after start time on the same date, or set a later end date.");
      return;
    }
    await run(async () => {
      await onCreate({
        ...task,
        endDate,
        startTime: task.startTime || "",
        endTime: task.endTime || "",
        endsNextDay: Boolean(task.startTime && endDate > task.date),
        duration: task.startTime ? undefined : Number(task.duration) || 30,
      });
      onClose();
    });
  }

  async function generatePlan(event) {
    event.preventDefault();
    await run(async () => {
      const topicList = topics.split(/[\n,]+/).map((topic) => topic.trim()).filter(Boolean);
      const { data } = await api.post("/ai/auto-plan", {
        goal,
        topics: topicList,
        estimatedHours: Number(estimatedHours),
        deadline,
        ...requestContext(),
      });
      setPlan(data);
    });
  }

  async function savePlan() {
    if (!plan?.scheduled?.length) return;
    await run(async () => {
      await onSavePlan(plan.scheduled);
      onClose();
    });
  }

  async function getRebalance() {
    await run(async () => {
      const { data } = await api.post("/ai/rebalance", requestContext());
      setRebalance(data);
    });
  }

  async function applyRebalance() {
    if (!rebalance?.suggestions?.length) return;
    await run(async () => {
      await onApplyRebalance(rebalance.suggestions);
      onClose();
    });
  }

  return (
    <div className="modal-backdrop quick-add-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section className="modal-card copilot-modal" role="dialog" aria-modal="true" aria-labelledby="copilot-title">
        <div className="modal-heading">
          <div>
            <div className="panel-eyebrow"><Sparkles size={12} /> AI CO-PILOT</div>
            <h2 id="copilot-title">Make a plan, then make it yours</h2>
            <p className="muted small">AI suggestions are previews. Review before saving them to your schedule.</p>
          </div>
          <button className="icon-button" onClick={onClose} disabled={busy} aria-label="Close AI Co-Pilot"><X size={18} /></button>
        </div>
        <div className="copilot-modes" role="tablist" aria-label="AI tools">
          <button role="tab" aria-selected={mode === "quick-add"} className={mode === "quick-add" ? "active" : ""} onClick={() => changeMode("quick-add")}><WandSparkles size={14} /> Quick Add</button>
          <button role="tab" aria-selected={mode === "auto-plan"} className={mode === "auto-plan" ? "active" : ""} onClick={() => changeMode("auto-plan")}><CalendarDays size={14} /> Goal planner</button>
          <button role="tab" aria-selected={mode === "rebalance"} className={mode === "rebalance" ? "active" : ""} onClick={() => changeMode("rebalance")}><Clock3 size={14} /> Rebalance</button>
        </div>

        {mode === "quick-add" && <div className="copilot-content">
          <form onSubmit={parseQuickAdd} className="copilot-form">
            <label className="field-label" htmlFor="quick-add-text">Describe what you need to schedule</label>
            <textarea id="quick-add-text" autoFocus rows="3" maxLength="1000" value={text} onChange={(event) => setText(event.target.value)} placeholder="DSA revision tomorrow 4pm to 5:30pm high priority #study" required />
            <div className="copilot-submit"><span className="muted small">⌘K / Ctrl+K to open from anywhere</span><button className="button-primary" disabled={busy || !text.trim()}>{busy ? <LoaderCircle className="spin-icon" size={14} /> : <Sparkles size={14} />} Parse with AI</button></div>
          </form>
          {task && <form className="copilot-result" onSubmit={saveTask}>
            <div className="copilot-result-title"><div><div className="panel-eyebrow">REVIEW TASK</div><strong>Confirm or adjust the parsed details</strong></div><Check size={16} /></div>
            <label className="field-label">Task title<input required maxLength="120" value={task.title} onChange={(event) => updateTaskField("title", event.target.value)} /></label>
            <div className="form-time-row">
              <label className="field-label">Start date<input required type="date" value={task.date} onChange={(event) => updateTaskField("date", event.target.value)} /></label>
              <label className="field-label">End date<input required type="date" min={task.date} value={task.endDate || task.date} onChange={(event) => updateTaskField("endDate", event.target.value)} /></label>
            </div>
            <div className="form-time-row">
              <div className="field-label">Start time<TimeInput allowEmpty ariaLabel="Start time" value={task.startTime} onChange={(value) => updateTaskField("startTime", value)} /></div>
              <div className="field-label">End time<TimeInput allowEmpty ariaLabel="End time" value={task.endTime} onChange={(value) => updateTaskField("endTime", value)} /></div>
            </div>
            <div className="form-time-row">
              <label className="field-label">Duration (backlog)<input type="number" min="1" max="1440" disabled={Boolean(task.startTime)} value={task.duration || 30} onChange={(event) => updateTaskField("duration", Number(event.target.value))} /></label>
              <label className="field-label">Category<select value={task.category} onChange={(event) => updateTaskField("category", event.target.value)}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
            </div>
            <div className="form-time-row">
              <label className="field-label">Priority<select value={task.priority} onChange={(event) => updateTaskField("priority", event.target.value)}>{priorities.map((priority) => <option key={priority}>{priority}</option>)}</select></label>
              <span className="field-note" style={{ alignSelf: "end", paddingBottom: "8px" }}>Set End date after Start date for overnight or multi-day blocks.</span>
            </div>
            <div className="copilot-submit"><span className="muted small">No record is saved until you confirm.</span><button className="button-primary" disabled={busy}>{busy ? "Saving..." : "Add to schedule"}</button></div>
          </form>}
        </div>}

        {mode === "auto-plan" && <div className="copilot-content">
          <form onSubmit={generatePlan} className="copilot-form">
            <label className="field-label">Goal<input required maxLength="500" value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="Prepare for my biology final" /></label>
            <label className="field-label">Topics (comma or newline separated)<textarea required rows="3" value={topics} onChange={(event) => setTopics(event.target.value)} placeholder={"Cell biology\nGenetics\nEvolution"} /></label>
            <div className="form-time-row">
              <label className="field-label">Estimated total hours<input required type="number" min="0.25" max="500" step="0.25" value={estimatedHours} onChange={(event) => setEstimatedHours(event.target.value)} /></label>
              <label className="field-label">Deadline<input required type="date" min={requestContext().referenceDate} value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label>
            </div>
            <div className="copilot-submit"><span className="muted small">Checks your existing schedule for conflicts.</span><button className="button-primary" disabled={busy}>{busy ? <LoaderCircle className="spin-icon" size={14} /> : <Sparkles size={14} />} Build plan</button></div>
          </form>
          {plan && <div className="copilot-result">
            <div className="copilot-result-title"><div><div className="panel-eyebrow">PLAN PREVIEW</div><strong>{plan.scheduled.length} scheduled blocks · {plan.unscheduled.length} need another time</strong></div><CalendarDays size={16} /></div>
            <div className="copilot-list">
              {plan.scheduled.map((item, index) => <div className="copilot-list-item" key={`${item.date}-${item.startTime}-${index}`}><div><strong>{item.title}</strong><span>{item.date} · {formatTime12(item.startTime)}–{formatTime12(item.endTime)}</span></div><span className={`category-tag cat-${item.category.toLowerCase()}`}>{item.category}</span></div>)}
              {plan.unscheduled.map((item, index) => <div className="copilot-list-item unscheduled" key={`unscheduled-${index}`}><div><strong>{item.title}</strong><span>{item.estimatedMinutes} min · {item.reason}</span></div></div>)}
              {!plan.scheduled.length && <p className="muted small">No open work-hour slots were found before this deadline.</p>}
            </div>
            {Boolean(plan.scheduled.length) && <div className="copilot-submit"><span className="muted small">Adds all {plan.scheduled.length} scheduled blocks.</span><button className="button-primary" onClick={savePlan} disabled={busy}>{busy ? "Saving..." : "Confirm plan"}</button></div>}
          </div>}
        </div>}

        {mode === "rebalance" && <div className="copilot-content">
          <p className="muted small">Finds unfinished blocks from today and yesterday, then suggests conflict-free openings over the next 48 hours.</p>
          <div className="copilot-submit"><span className="muted small">Nothing is moved until you confirm.</span><button className="button-primary" onClick={getRebalance} disabled={busy}>{busy ? <LoaderCircle className="spin-icon" size={14} /> : <Sparkles size={14} />} Review my day</button></div>
          {rebalance && <div className="copilot-result">
            <div className="copilot-result-title"><div><div className="panel-eyebrow">DAILY BRIEFING</div><strong>Catch-up suggestions</strong></div><Clock3 size={16} /></div>
            <p className="copilot-briefing">{rebalance.briefing}</p>
            <div className="copilot-list">
              {rebalance.suggestions.map((item) => <div className="copilot-list-item" key={item.itemId}><div><strong>{item.title}</strong><span>{item.oldDate} {formatTime12(item.oldStartTime)} → {item.date} {formatTime12(item.startTime)}–{formatTime12(item.endTime)}</span></div></div>)}
              {rebalance.unscheduled.map((item) => <div className="copilot-list-item unscheduled" key={item.itemId}><div><strong>{item.title}</strong><span>{item.reason}</span></div></div>)}
              {!rebalance.suggestions.length && !rebalance.unscheduled.length && <p className="muted small">No tasks need rescheduling.</p>}
            </div>
            {Boolean(rebalance.suggestions.length) && <div className="copilot-submit"><span className="muted small">Moves {rebalance.suggestions.length} existing block(s).</span><button className="button-primary" onClick={applyRebalance} disabled={busy}>{busy ? "Applying..." : "Confirm changes"}</button></div>}
          </div>}
        </div>}
        {error && <div className="conflict-alert copilot-error">{error}</div>}
      </section>
    </div>
  );
}

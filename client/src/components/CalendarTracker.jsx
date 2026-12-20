import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { dateKey, makeCalendarDays } from "../utils";

export default function CalendarTracker({ selectedDate, onSelectDate, month, onMonthChange, completionByDate, streak }) {
  const days = makeCalendarDays(month);
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return (
    <section className="panel calendar-panel">
      <div className="panel-eyebrow">YOUR MOMENTUM</div>
      <div className="streak-box">
        <div className="streak-icon"><Flame size={20} /></div>
        <div><div className="streak-number">{streak}<span> days</span></div><div className="muted small">CONSISTENCY STREAK</div></div>
        <div className="streak-target">80%<span> target</span></div>
      </div>
      <div className="calendar-heading">
        <div><div className="panel-eyebrow">CALENDAR TRACKER</div><div className="calendar-month">{monthLabel}</div></div>
        <div className="month-arrows">
          <button aria-label="Previous month" onClick={() => onMonthChange(-1)}><ChevronLeft size={17} /></button>
          <button aria-label="Next month" onClick={() => onMonthChange(1)}><ChevronRight size={17} /></button>
        </div>
      </div>
      <div className="calendar-grid weekday-labels">{["M", "T", "W", "T", "F", "S", "S"].map((day, i) => <span key={`${day}${i}`}>{day}</span>)}</div>
      <div className="calendar-grid">
        {days.map((day) => {
          const key = dateKey(day);
          const summary = completionByDate[key];
          const ratio = summary?.total ? summary.completed / summary.total : 0;
          const current = key === dateKey(selectedDate);
          return (
            <button
              key={key}
              onClick={() => onSelectDate(day)}
              className={`calendar-day ${day.getMonth() !== month.getMonth() ? "outside" : ""} ${current ? "selected" : ""}`}
              aria-label={`${key}: ${summary?.completed || 0} completed of ${summary?.total || 0}`}
            >
              <span>{day.getDate()}</span>
              {summary?.total > 0 && <span className={`day-indicator ${ratio >= 0.8 ? "complete" : ratio > 0 ? "partial" : "missed"}`} />}
            </button>
          );
        })}
      </div>
      <div className="calendar-legend"><span><i className="legend-dot complete" /> On target</span><span><i className="legend-dot partial" /> In progress</span></div>
      <div className="calendar-foot"><span className="online-dot" /> SMALL STEPS. STEADY SYSTEMS.</div>
    </section>
  );
}

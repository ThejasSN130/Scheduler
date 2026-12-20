import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronRight, Clock3, Layers3 } from "lucide-react";
import api, { getErrorMessage } from "./api";
import CalendarTracker from "./components/CalendarTracker";
import DeviceUnlockGate from "./components/DeviceUnlockGate";
import DynamicPlanner from "./components/DynamicPlanner";
import PerformanceWindow from "./components/PerformanceWindow";
import QuickAdd from "./components/QuickAdd";
import TimeDateFixerModal from "./components/TimeDateFixerModal";
import TopBar from "./components/TopBar";
import WhatsAppSettings from "./components/WhatsAppSettings";
import { dateKey } from "./utils";

function initialDate() {
  const params = new URLSearchParams(window.location.search);
  const value = params.get("date");
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? new Date(`${value}T12:00:00`) : new Date();
}

function PlannerApp() {
  const [activeTab, setActiveTab] = useState("planner");
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [month, setMonth] = useState(() => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  const [items, setItems] = useState([]);
  const [rangeItems, setRangeItems] = useState([]);
  const [streakItems, setStreakItems] = useState([]);
  const [routines, setRoutines] = useState([]);
  const [now, setNow] = useState(new Date());
  const [routineOpen, setRoutineOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const dayKey = dateKey(selectedDate);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    function handleQuickAddShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuickAddOpen(true);
      }
    }
    window.addEventListener("keydown", handleQuickAddShortcut);
    return () => window.removeEventListener("keydown", handleQuickAddShortcut);
  }, []);

  const refreshSelected = useCallback(async () => {
    const { data } = await api.get("/schedule", { params: { date: dayKey } });
    setItems(data);
  }, [dayKey]);
  const refreshCalendar = useCallback(async () => {
    const from = new Date(month.getFullYear(), month.getMonth(), 1);
    from.setDate(from.getDate() - 6);
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 7);
    const { data } = await api.get("/schedule", { params: { from: dateKey(from), to: dateKey(to) } });
    setRangeItems(data);
  }, [month]);
  const refreshRoutines = useCallback(async () => {
    const { data } = await api.get("/routines");
    setRoutines(data);
  }, []);
  useEffect(() => {
    refreshSelected().catch((e) => setError(getErrorMessage(e)));
  }, [refreshSelected]);
  useEffect(() => {
    refreshCalendar().catch((e) => setError(getErrorMessage(e)));
  }, [refreshCalendar]);
  useEffect(() => {
    refreshRoutines().catch((e) => setError(getErrorMessage(e)));
  }, [refreshRoutines]);
  useEffect(() => {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 365);
    api.get("/schedule", { params: { from: dateKey(from), to: dateKey(now) } })
      .then(({ data }) => setStreakItems(data))
      .catch((e) => setError(getErrorMessage(e)));
  }, [now.getDate()]);

  const completionByDate = useMemo(() => rangeItems.reduce((result, item) => {
    if (!result[item.date]) result[item.date] = { total: 0, completed: 0 };
    if (item.startTime) {
      result[item.date].total += 1;
      if (item.completed) result[item.date].completed += 1;
    }
    return result;
  }, {}), [rangeItems]);
  const streak = useMemo(() => {
    const daily = streakItems.reduce((result, item) => {
      if (!item.startTime) return result;
      if (!result[item.date]) result[item.date] = { total: 0, completed: 0 };
      result[item.date].total += 1;
      if (item.completed) result[item.date].completed += 1;
      return result;
    }, {});
    let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let count = 0;
    if (!daily[dateKey(cursor)] || daily[dateKey(cursor)].completed / daily[dateKey(cursor)].total < 0.8) cursor.setDate(cursor.getDate() - 1);
    while (daily[dateKey(cursor)] && daily[dateKey(cursor)].completed / daily[dateKey(cursor)].total >= 0.8) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }, [streakItems, now]);

  async function runAction(action, successMessage) {
    setError(""); setNotice("");
    try { await action(); await refreshSelected(); await refreshCalendar(); if (successMessage) setNotice(successMessage); }
    catch (e) { const message = getErrorMessage(e); setError(message); throw new Error(message); }
  }
  async function createTask(task) { await runAction(() => api.post("/schedule", task)); }
  async function savePlan(tasks) {
    setError(""); setNotice("");
    let saved = 0;
    try {
      for (const task of tasks) {
        const { estimatedMinutes, ...scheduleItem } = task;
        await api.post("/schedule", scheduleItem);
        saved += 1;
      }
      await refreshSelected();
      await refreshCalendar();
      setNotice(`${saved} AI-planned block${saved === 1 ? "" : "s"} added to your schedule.`);
    } catch (requestError) {
      const message = getErrorMessage(requestError);
      const detail = saved ? `${saved} block${saved === 1 ? " was" : "s were"} saved before this error: ${message}` : message;
      setError(detail);
      throw new Error(detail);
    }
  }
  async function applyRebalance(suggestions) {
    setError(""); setNotice("");
    let updated = 0;
    try {
      for (const suggestion of suggestions) {
        await api.patch(`/schedule/${suggestion.itemId}`, {
          date: suggestion.date,
          endDate: suggestion.endDate || suggestion.date,
          startTime: suggestion.startTime,
          endTime: suggestion.endTime,
          endsNextDay: suggestion.endsNextDay,
          notified: false,
        });
        updated += 1;
      }
      await refreshSelected();
      await refreshCalendar();
      setNotice(`${updated} missed block${updated === 1 ? "" : "s"} rescheduled.`);
    } catch (requestError) {
      const message = getErrorMessage(requestError);
      const detail = updated ? `${updated} block${updated === 1 ? " was" : "s were"} moved before this error: ${message}` : message;
      setError(detail);
      throw new Error(detail);
    }
  }
  async function setBlockStatus(item, status) {
    const isCompleted = status === "completed";
    const isDiverted = status === "diverted";
    await runAction(
      () => api.patch(`/schedule/${item._id}`, { completed: isCompleted, diverted: isDiverted }),
      isCompleted ? `"${item.title}" completed.` : `"${item.title}" marked as diverted.`
    );
  }

  async function updateNotes(item, notes) { await runAction(() => api.patch(`/schedule/${item._id}`, { notes }), "Block notes saved."); }
  async function deleteTask(item) {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    await runAction(() => api.delete(`/schedule/${item._id}`), "Task deleted.");
  }
  async function autoSlot(itemId) { await runAction(() => api.post("/schedule/auto-slot", { itemId, date: dayKey }), "Task added to today's timeline."); }
  async function pushRemaining(minutes) { await runAction(() => api.post("/schedule/push", { date: dayKey, minutes }), `Remaining blocks shifted by ${minutes} minutes.`); }
  async function createRoutine(payload) {
    const { data } = await api.post("/routines", payload);
    await refreshSelected();
    await refreshCalendar();
    await refreshRoutines();
    setNotice(`Routine generated: ${data.items.length} blocks added${data.skipped.length ? `, ${data.skipped.length} conflicting slots skipped` : ""}.`);
    return data;
  }
  async function deleteRoutine(batch) {
    if (!window.confirm(`Delete "${batch.name}" and all of its schedule blocks?`)) return;
    await runAction(async () => {
      await api.delete(`/routines/${batch._id}`);
      await refreshRoutines();
    }, `Routine "${batch.name}" deleted.`);
  }
  async function refreshAfterBatchDelete() {
    await refreshSelected();
    await refreshCalendar();
    await refreshRoutines();
  }
  function selectDate(date) {
    setSelectedDate(date);
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    const url = new URL(window.location.href);
    url.searchParams.set("date", dateKey(date));
    window.history.replaceState({}, "", url);
  }

  return (
    <div className="app-shell">
      <TopBar activeTab={activeTab} onTabChange={setActiveTab} now={now} onQuickAdd={() => setQuickAddOpen(true)} />
      {(error || notice) && <div className={`app-toast ${error ? "error-toast" : ""}`}>{error || notice}<button onClick={() => { setError(""); setNotice(""); }}>×</button></div>}
      <main className="workspace">
        {activeTab === "planner" && <>
          <aside className="left-rail">
            <CalendarTracker selectedDate={selectedDate} onSelectDate={selectDate} month={month} onMonthChange={(delta) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1))} completionByDate={completionByDate} streak={streak} />
            <section className="panel focus-card"><div className="panel-eyebrow">TODAY'S SIGNAL</div>            <div className="focus-number">{items.filter((item) => item.completed && item.startTime && item.date === dayKey).length}<span> / {items.filter((item) => item.startTime && item.date === dayKey).length}</span></div><div className="muted small">blocks completed for this day</div><div className="focus-progress"><i style={{ width: `${items.filter((item) => item.startTime && item.date === dayKey).length ? (items.filter((item) => item.completed && item.startTime && item.date === dayKey).length / items.filter((item) => item.startTime && item.date === dayKey).length) * 100 : 0}%` }} /></div><div className="focus-tip"><Layers3 size={15} /> Consistency over intensity.</div></section>
            <div className="rail-footer"><CalendarDays size={14} /> PERSONAL COMMAND CENTER <ChevronRight size={13} /></div>
          </aside>
          <DynamicPlanner date={selectedDate} items={items} routines={routines} onCreate={createTask} onSetStatus={setBlockStatus} onUpdateNotes={updateNotes} onDelete={deleteTask} onDeleteRoutine={deleteRoutine} onAutoSlot={autoSlot} onPush={pushRemaining} onOpenRoutine={() => setRoutineOpen(true)} now={now} />
        </>}
        {activeTab === "performance" && <PerformanceWindow />}
        {activeTab === "whatsapp" && <WhatsAppSettings />}
      </main>
      {routineOpen && <TimeDateFixerModal startDate={dayKey} onClose={() => setRoutineOpen(false)} onSubmit={createRoutine} onBatchDelete={refreshAfterBatchDelete} />}
      {quickAddOpen && <QuickAdd onClose={() => setQuickAddOpen(false)} onCreate={createTask} onSavePlan={savePlan} onApplyRebalance={applyRebalance} />}
      <footer className="app-footer"><span>ANA <b>v1.0</b> / AGENDA, NAVIGATION & ANALYTICS</span><span><Clock3 size={12} /> YOUR TIME, INTENTIONALLY DESIGNED</span></footer>
    </div>
  );
}

export default function App() {
  const [unlocked, setUnlocked] = useState(false);
  return unlocked ? <PlannerApp /> : <DeviceUnlockGate onUnlock={() => setUnlocked(true)} />;
}

import { useEffect, useState } from "react";
import { Activity, Clock3, Coins, Target, TrendingDown } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api, { getErrorMessage } from "../api";
import { dateKey, formatTime12, parseDate } from "../utils";

const COLORS = ["#64d9ed", "#9d8aff", "#f7b76b", "#78d9a8", "#ec85b5"];
const dailyCompletionAmount = 303;
const currencyFormatter = new Intl.NumberFormat("en-IN");

function presetDates(days) {
  const today = new Date();
  const from = new Date(today);
  from.setDate(today.getDate() - days + 1);
  return { from: dateKey(from), to: dateKey(today) };
}

export default function PerformanceWindow() {
  const [preset, setPreset] = useState(7);
  const [range, setRange] = useState(() => presetDates(7));
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get("/performance", { params: range }).then(({ data: result }) => { if (active) { setData(result); setError(""); } })
      .catch((e) => { if (active) setError(getErrorMessage(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [range]);
  function choosePreset(days) {
    setPreset(days);
    setRange(presetDates(days));
  }
  function updateRange(key, value) {
    setPreset(null);
    setRange((current) => ({ ...current, [key]: value }));
  }
  const daily = (data?.daily || []).map((day) => ({ ...day, label: parseDate(day.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) }));
  const completedRewardDays = daily.filter((day) => day.moneyUsed > 0).length;
  return (
    <section className="performance-view">
      <div className="page-heading"><div><div className="panel-eyebrow">SIGNAL OVER NOISE / ANALYTICS</div><h1>Performance Window</h1><p className="muted">See where your time went — and where your system can improve.</p></div><div className="window-selector">{[[7, "Last 7 days"], [14, "Last 14 days"], [30, "Last 30 days"]].map(([days, label]) => <button key={days} className={preset === days ? "active" : ""} onClick={() => choosePreset(days)}>{label}</button>)}<label>From<input type="date" value={range.from} onChange={(e) => updateRange("from", e.target.value)} /></label><label>To<input type="date" value={range.to} onChange={(e) => updateRange("to", e.target.value)} /></label></div></div>
      {error && <div className="conflict-alert">{error}</div>}
      {loading && !data ? <div className="panel loading-panel">Loading performance data…</div> : <>
        <div className="metric-grid">
          <article className="panel metric-card"><div className="metric-icon cyan-icon"><Target size={18} /></div><div className="metric-label">EXECUTION SCORE</div><div className="metric-value">{data?.executionScore || 0}<span>%</span></div><div className="muted small">{data?.completedBlocks || 0} of {data?.totalBlocks || 0} blocks completed</div></article>
          <article className="panel metric-card"><div className="metric-icon purple-icon"><Clock3 size={18} /></div><div className="metric-label">TIME COMMITTED</div><div className="metric-value">{data?.scheduledHours || 0}<span> hrs</span></div><div className="muted small">Total scheduled in this window</div></article>
          <article className="panel metric-card"><div className="metric-icon green-icon"><Activity size={18} /></div><div className="metric-label">TIME COMPLETED</div><div className="metric-value">{data?.completedHours || 0}<span> hrs</span></div><div className="muted small">{data?.scheduledHours ? Math.round((data.completedHours / data.scheduledHours) * 100) : 0}% of planned hours</div></article>
          <article className="panel metric-card"><div className="metric-icon amber-icon"><TrendingDown size={18} /></div><div className="metric-label">MOST SKIPPED SLOT</div><div className="metric-value slot-value">{data?.mostSkippedSlot ? formatTime12(data.mostSkippedSlot.time) : "—"}</div><div className="muted small">{data?.mostSkippedSlot ? `${data.mostSkippedSlot.skipped} blocks dropped` : "No missed blocks in range"}</div></article>
          <article className="panel metric-card"><div className="metric-icon green-icon"><Coins size={18} /></div><div className="metric-label">MONEY USED</div><div className="metric-value money-value">₹{currencyFormatter.format(data?.moneyUsed || 0)}</div><div className="muted small">{completedRewardDays} fully completed day{completedRewardDays === 1 ? "" : "s"} × ₹{dailyCompletionAmount}</div></article>
        </div>
        <div className="analytics-grid">
          <article className="panel chart-panel chart-wide"><div className="chart-heading"><div><div className="panel-eyebrow">DAILY EXECUTION</div><h3>Planned vs. completed hours</h3></div><span className="chart-legend"><i className="planned-key" /> Planned <i className="completed-key" /> Completed</span></div>
            <div className="chart-area">{daily.length ? <ResponsiveContainer width="100%" height="100%"><ComposedChart data={daily} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}><CartesianGrid stroke="#253143" vertical={false} /><XAxis dataKey="label" stroke="#718096" tickLine={false} axisLine={false} /><YAxis stroke="#718096" tickLine={false} axisLine={false} /><Tooltip contentStyle={{ background: "#111a28", border: "1px solid #29374a", borderRadius: 8 }} /><Bar dataKey="plannedHours" name="Planned" fill="#33475c" radius={[4, 4, 0, 0]} /><Line dataKey="completedHours" name="Completed" stroke="#64d9ed" strokeWidth={2.5} dot={{ fill: "#64d9ed", r: 3 }} /></ComposedChart></ResponsiveContainer> : <div className="empty-chart">No scheduled blocks in this date range.</div>}</div>
          </article>
          <article className="panel chart-panel"><div className="chart-heading"><div><div className="panel-eyebrow">CATEGORY MIX</div><h3>Scheduled hours</h3></div></div>
            <div className="donut-wrap">{data?.categories?.length ? <><div className="donut-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.categories} dataKey="hours" nameKey="name" innerRadius={58} outerRadius={83} paddingAngle={3} stroke="none">{data.categories.map((entry, index) => <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip contentStyle={{ background: "#111a28", border: "1px solid #29374a", borderRadius: 8 }} /></PieChart></ResponsiveContainer></div><div className="category-legend">{data.categories.map((entry, index) => <div key={entry.name}><span><i style={{ background: COLORS[index % COLORS.length] }} />{entry.name}</span><strong>{entry.hours}h</strong></div>)}</div></> : <div className="empty-chart">Complete blocks to see your category mix.</div>}</div>
          </article>
        </div>
        <article className="panel daily-money-panel">
          <div className="chart-heading"><div><div className="panel-eyebrow">DAILY COMPLETION COUNTER</div><h3>Money used by day</h3></div><span className="daily-money-rate">₹{dailyCompletionAmount} / fully completed day</span></div>
          {daily.length ? <div className="daily-money-list">
            {daily.map((day) => <div className="daily-money-row" key={day.date}>
              <strong>{day.label}</strong>
              <span>{day.completed === day.total ? "All blocks complete" : `${day.completed} of ${day.total} blocks complete`}</span>
              <b className={day.moneyUsed ? "earned" : ""}>₹{currencyFormatter.format(day.moneyUsed)}</b>
            </div>)}
          </div> : <div className="daily-money-empty">Schedule blocks to start the daily counter.</div>}
        </article>
      </>}
    </section>
  );
}

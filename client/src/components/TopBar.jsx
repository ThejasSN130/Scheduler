import { Activity, CalendarDays, MessageCircle, Radio, Sparkles, WandSparkles } from "lucide-react";

const tabs = [
  { id: "planner", label: "Planner", icon: CalendarDays },
  { id: "performance", label: "Performance Window", icon: Activity },
  { id: "whatsapp", label: "WhatsApp Plugin", icon: MessageCircle },
];

export default function TopBar({ activeTab, onTabChange, now, onQuickAdd }) {
  return (
    <header className="topbar">
      <a className="brand" href="/" onClick={(event) => event.preventDefault()}>
        <div className="brand-mark"><Sparkles size={20} /></div>
        <div><div className="brand-name">ANA<span className="brand-dot">.</span></div><div className="brand-sub">AGENDA · NAVIGATION · ANALYTICS</div></div>
      </a>
      <nav className="top-tabs" aria-label="Main navigation">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => onTabChange(id)} className={`top-tab ${activeTab === id ? "active" : ""}`}>
            <Icon size={15} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <button className="copilot-trigger" onClick={onQuickAdd}><WandSparkles size={14} /><span>AI Quick Add</span><kbd>⌘K</kbd></button>
      <div className="system-status">
        <span className="online-dot" /><span>ANA <b>•</b> ONLINE</span>
        <span className="status-divider" />
        <Radio size={14} className="text-cyan" />
        <span className="clock-readout">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })}</span>
      </div>
    </header>
  );
}

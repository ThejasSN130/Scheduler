import { useEffect, useState } from "react";
import { Bell, CheckCircle2, MessageCircle, Send, ShieldCheck } from "lucide-react";
import api, { getErrorMessage } from "../api";
import WhatsAppDashboard from "./WhatsAppDashboard";
import TimeInput from "./TimeInput";

const defaults = { recipientNumber: "", remindersEnabled: true, morningBriefingEnabled: false, morningBriefingTime: "08:00", nightlySummaryEnabled: false, nightlySummaryTime: "21:00" };

export default function WhatsAppSettings() {
  const [view, setView] = useState("reminders");
  const [settings, setSettings] = useState(defaults);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    api.get("/whatsapp/settings").then(({ data }) => setSettings({ ...defaults, ...data })).catch((e) => setError(getErrorMessage(e)));
  }, []);
  function update(key, value) { setSettings((current) => ({ ...current, [key]: value })); setMessage(""); }
  async function save() {
    setBusy(true); setError(""); setMessage("");
    try { const { data } = await api.put("/whatsapp/settings", settings); setSettings({ ...defaults, ...data }); setMessage("Settings saved."); }
    catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  }
  async function testPing() {
    setBusy(true); setError(""); setMessage("");
    try { const { data } = await api.post("/whatsapp/test", { recipientNumber: settings.recipientNumber }); setMessage(data.message); }
    catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  }
  return (
    <section className="whatsapp-view">
      <div className="page-heading"><div><div className="panel-eyebrow">AUTOMATION / NOTIFICATIONS</div><h1>WhatsApp Plugin</h1><p className="muted">Stay connected to your plan with intentional, lightweight nudges.</p></div><div className="integration-status"><span className="online-dot" /> MOCK / CLOUD READY</div></div>
      <div className="wa-view-tabs" role="tablist" aria-label="WhatsApp tools">
        <button role="tab" aria-selected={view === "reminders"} className={view === "reminders" ? "active" : ""} onClick={() => setView("reminders")}>Reminder settings</button>
        <button role="tab" aria-selected={view === "chatbot"} className={view === "chatbot" ? "active" : ""} onClick={() => setView("chatbot")}>Web chatbot dashboard</button>
      </div>
      {view === "reminders" ? (
        <div className="whatsapp-layout">
          <div className="panel settings-card">
            <div className="settings-title"><div className="settings-symbol"><MessageCircle size={20} /></div><div><h2>Reminder preferences</h2><p className="muted small">Choose what ANA should send and when.</p></div></div>
            <label className="field-label">Recipient phone number<input type="tel" placeholder="+1 555 123 4567" value={settings.recipientNumber} onChange={(e) => update("recipientNumber", e.target.value)} /><span className="field-note">Include your country code. Stored in your local ANA workspace.</span></label>
            <div className="setting-row"><div className="setting-icon"><Bell size={17} /></div><div className="setting-copy"><strong>10-minute block reminders</strong><span>Get a nudge before an uncompleted block begins.</span></div><input className="toggle" type="checkbox" checked={settings.remindersEnabled} onChange={(e) => update("remindersEnabled", e.target.checked)} /></div>
            <div className="setting-row"><div className="setting-icon"><MessageCircle size={17} /></div><div className="setting-copy"><strong>Morning briefing</strong><span>A compact overview of today's scheduled blocks.</span></div><input className="toggle" type="checkbox" checked={settings.morningBriefingEnabled} onChange={(e) => update("morningBriefingEnabled", e.target.checked)} /></div>
            {settings.morningBriefingEnabled && <div className="time-setting">Briefing time<TimeInput required ariaLabel="Morning briefing time" value={settings.morningBriefingTime} onChange={(value) => update("morningBriefingTime", value)} /></div>}
            <div className="setting-row"><div className="setting-icon"><CheckCircle2 size={17} /></div><div className="setting-copy"><strong>Nightly summary</strong><span>Close out the day with completed vs. planned blocks.</span></div><input className="toggle" type="checkbox" checked={settings.nightlySummaryEnabled} onChange={(e) => update("nightlySummaryEnabled", e.target.checked)} /></div>
            {settings.nightlySummaryEnabled && <div className="time-setting">Summary time<TimeInput required ariaLabel="Nightly summary time" value={settings.nightlySummaryTime} onChange={(value) => update("nightlySummaryTime", value)} /></div>}
            {error && <div className="conflict-alert">{error}</div>}{message && <div className="success-alert"><CheckCircle2 size={16} />{message}</div>}
            <div className="settings-actions"><button className="button-outline" disabled={busy} onClick={testPing}><Send size={15} /> Send Test WhatsApp Ping</button><button className="button-primary" disabled={busy} onClick={save}>{busy ? "Working..." : "Save settings"}</button></div>
          </div>
          <aside className="panel integration-card"><div className="panel-eyebrow">INTEGRATION STATUS</div><div className="integration-visual"><div className="integration-orbit"><MessageCircle size={30} /></div><div className="orbit-dot" /></div><h3>Ready when you are.</h3><p className="muted">Without Cloud API credentials, test and scheduled messages are written to the server log. Add the WhatsApp credentials in <code>server/.env</code> to enable delivery.</p><div className="secure-note"><ShieldCheck size={16} /><span>Single-user workspace · no authentication</span></div><div className="code-keys"><span>WHATSAPP_PHONE_NUMBER_ID</span><span>WHATSAPP_ACCESS_TOKEN</span><span>MY_WHATSAPP_NUMBER</span></div></aside>
        </div>
      ) : <WhatsAppDashboard />}
    </section>
  );
}

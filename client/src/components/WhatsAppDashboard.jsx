import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, MessageCircle, RefreshCw, Send } from "lucide-react";
import api, { getErrorMessage } from "../api";

const statusLabels = {
  INITIALIZING: "Starting WhatsApp Web",
  QR_READY: "Waiting for QR Scan in Terminal",
  CONNECTED: "Connected",
  DISCONNECTED: "Disconnected",
};

function formatTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unknown time"
    : date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
}

export default function WhatsAppDashboard() {
  const [status, setStatus] = useState("INITIALIZING");
  const [logs, setLogs] = useState([]);
  const [phone, setPhone] = useState("");
  const [filterPhone, setFilterPhone] = useState("");
  const [message, setMessage] = useState("");
  const [previewMessage, setPreviewMessage] = useState("");
  const [previewReply, setPreviewReply] = useState("");
  const [websiteMessage, setWebsiteMessage] = useState("");
  const [websiteReply, setWebsiteReply] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [sending, setSending] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [askingAna, setAskingAna] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refreshStatus = useCallback(async () => {
    try {
      const { data } = await api.get("/whatsapp/status");
      setStatus(data.status);
    } catch (requestError) {
      setStatus("DISCONNECTED");
      setError(getErrorMessage(requestError));
    }
  }, []);

  const refreshLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const params = filterPhone.trim() ? { phone: filterPhone.trim() } : {};
      const { data } = await api.get("/whatsapp/logs", { params });
      setLogs(data);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoadingLogs(false);
    }
  }, [filterPhone]);

  useEffect(() => {
    refreshStatus();
    const timer = setInterval(refreshStatus, 5000);
    return () => clearInterval(timer);
  }, [refreshStatus]);

  useEffect(() => {
    refreshLogs();
    if (!autoRefresh) return undefined;
    const timer = setInterval(refreshLogs, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, refreshLogs]);

  async function sendMessage(event) {
    event.preventDefault();
    setSending(true);
    setError("");
    setNotice("");
    try {
      await api.post("/whatsapp/send", { phone, message });
      setMessage("");
      setNotice("WhatsApp message sent.");
      await refreshLogs();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSending(false);
    }
  }

  async function askAna(event) {
    event.preventDefault();
    setAskingAna(true);
    setError("");
    setNotice("");
    setWebsiteReply("");
    try {
      const { data } = await api.post("/whatsapp/website-chat", { phone, message: websiteMessage });
      setWebsiteReply(data.reply);
      setWebsiteMessage("");
      setNotice("ANA's reply was sent from your linked WhatsApp number.");
      await refreshLogs();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setAskingAna(false);
    }
  }

  async function previewAna(event) {
    event.preventDefault();
    setPreviewing(true);
    setError("");
    setNotice("");
    setPreviewReply("");
    try {
      const { data } = await api.post("/whatsapp/website-chat/preview", { message: previewMessage });
      setPreviewReply(data.reply);
      setPreviewMessage("");
      await refreshLogs();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPreviewing(false);
    }
  }

  const statusClass = status === "CONNECTED" ? "connected" : status === "QR_READY" || status === "INITIALIZING" ? "waiting" : "disconnected";

  return (
    <div className="wa-dashboard">
      <section className={`wa-connection-banner ${statusClass}`}>
        <div className="wa-connection-copy">
          <span className="wa-status-dot" />
          <div><strong>{statusLabels[status] || "Disconnected"}</strong><span>WhatsApp Web chatbot session</span></div>
        </div>
        <button className="button-outline compact" onClick={refreshStatus}><RefreshCw size={13} /> Check status</button>
      </section>
      <p className="wa-security-note">Scan the QR code shown in the backend terminal. The session stays on this machine; never share the QR code. This unofficial WhatsApp Web integration may be subject to WhatsApp account restrictions.</p>

      <div className="wa-dashboard-grid">
        <section className="panel wa-send-panel">
          <div className="wa-panel-heading"><div><div className="panel-eyebrow">CHAT WITH ANA</div><h2>Try ANA on this website</h2></div><MessageCircle size={17} /></div>
          <p className="wa-mode-note">No second number needed. Type a message and ANA will reply here without sending anything on WhatsApp.</p>
          <form onSubmit={previewAna} className="wa-send-form">
            <label className="field-label">Message to ANA<textarea required maxLength="4096" rows="3" value={previewMessage} onChange={(event) => setPreviewMessage(event.target.value)} placeholder="Try: hey ana" /></label>
            <button className="button-primary" disabled={previewing || !previewMessage.trim()}>{previewing ? <LoaderCircle className="spin-icon" size={14} /> : <MessageCircle size={14} />}{previewing ? "Asking ANA..." : "Ask ANA"}</button>
          </form>
          {previewReply && <div className="wa-website-reply"><strong>ANA replied</strong><p>{previewReply}</p></div>}
          <div className="wa-manual-send">
            <h3>Send ANA's reply through WhatsApp</h3>
            <p className="wa-mode-note">This requires a recipient number. The message is sent from your linked WhatsApp account.</p>
          <form onSubmit={askAna} className="wa-send-form">
            <label className="field-label">Recipient phone number<input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="919876543210 or +14155552671" /><span className="field-note">Include the country code. ANA's response will be sent from your linked number.</span></label>
            <label className="field-label">Message to ANA<textarea required maxLength="4096" rows="3" value={websiteMessage} onChange={(event) => setWebsiteMessage(event.target.value)} placeholder="Try: hey ana" /></label>
            <button className="button-primary" disabled={askingAna || status !== "CONNECTED" || !phone.trim() || !websiteMessage.trim()}>{askingAna ? <LoaderCircle className="spin-icon" size={14} /> : <Send size={14} />}{askingAna ? "Asking ANA..." : "Ask ANA & send reply"}</button>
          </form>
          {websiteReply && <div className="wa-website-reply"><strong>ANA replied</strong><p>{websiteReply}</p></div>}
          </div>
          <div className="wa-manual-send">
            <h3>Send a manual message</h3>
            <form onSubmit={sendMessage} className="wa-send-form">
              <label className="field-label">Message<textarea required maxLength="4096" rows="3" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write your own WhatsApp message..." /></label>
              <button className="button-outline compact" disabled={sending || status !== "CONNECTED" || !phone.trim() || !message.trim()}>{sending ? <LoaderCircle className="spin-icon" size={14} /> : <Send size={14} />}{sending ? "Sending..." : "Send manually"}</button>
            </form>
          </div>
          {error && <div className="conflict-alert">{error}</div>}
          {notice && <div className="success-alert"><MessageCircle size={15} />{notice}</div>}
        </section>

        <section className="panel wa-logs-panel">
          <div className="wa-panel-heading">
            <div><div className="panel-eyebrow">CHAT HISTORY</div><h2>Recent messages</h2></div>
            <button className="icon-button" onClick={refreshLogs} disabled={loadingLogs} aria-label="Refresh chat logs" title="Refresh chat logs">{loadingLogs ? <LoaderCircle className="spin-icon" size={16} /> : <RefreshCw size={16} />}</button>
          </div>
          <div className="wa-log-controls">
            <input aria-label="Filter logs by phone" type="tel" value={filterPhone} onChange={(event) => setFilterPhone(event.target.value)} placeholder="Filter by phone number" />
            <label><input type="checkbox" checked={autoRefresh} onChange={(event) => setAutoRefresh(event.target.checked)} /> Auto-refresh</label>
          </div>
          <div className="wa-log-list">
            {logs.map((entry) => (
              <article className={`wa-log-entry ${entry.direction}`} key={entry._id}>
                <div className="wa-log-entry-meta"><strong>{entry.senderName || "User"}</strong><span>{entry.source === "website" && entry.direction === "inbound" ? "WEBSITE PROMPT" : entry.direction === "inbound" ? "INBOUND" : "OUTBOUND"} · {formatTimestamp(entry.timestamp)}</span></div>
                <div className="wa-message-bubble">{entry.message}</div>
                {entry.direction === "inbound" && entry.reply && <div className="wa-message-bubble bot-reply"><strong>ANA reply</strong>{entry.reply}</div>}
                <span className="wa-log-status">{entry.status}</span>
              </article>
            ))}
            {!logs.length && !loadingLogs && <div className="empty-state"><MessageCircle size={22} /><div>No chat messages yet</div><span>Inbound messages and website sends appear here.</span></div>}
          </div>
        </section>
      </div>
    </div>
  );
}

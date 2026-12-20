import { useState } from "react";
import { LockKeyhole, Sparkles } from "lucide-react";

const ACCESS_PIN = "0987";

export default function DeviceUnlockGate({ onUnlock }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    if (pin === ACCESS_PIN) {
      onUnlock();
      return;
    }
    setPin("");
    setError("That PIN is incorrect. Try again.");
  }

  return (
    <main className="device-gate">
      <section className="device-gate-card">
        <div className="device-gate-mark"><Sparkles size={24} /></div>
        <div className="panel-eyebrow">ANA / PERSONAL COMMAND CENTER</div>
        <h1>Unlock ANA</h1>
        <p className="device-gate-copy">Enter your 4-digit PIN to open your planner.</p>
        <form className="device-gate-form" onSubmit={submit}>
          <label className="device-gate-pin-label" htmlFor="ana-access-pin">Access PIN</label>
          <input
            id="ana-access-pin"
            className="device-gate-pin"
            type="password"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            autoComplete="off"
            value={pin}
            onChange={(event) => {
              setPin(event.target.value.replace(/\D/g, "").slice(0, 4));
              setError("");
            }}
            aria-describedby={error ? "ana-pin-error" : "ana-pin-note"}
            aria-invalid={Boolean(error)}
            required
          />
          <button className="button-primary device-gate-button" type="submit" disabled={pin.length !== 4}>
            <LockKeyhole size={17} />
            Unlock
          </button>
        </form>
        {error && <p id="ana-pin-error" className="device-gate-error" role="alert">{error}</p>}
        <p id="ana-pin-note" className="device-gate-note">
          This simple PIN is a local browser convenience lock, not secure authentication. It does not protect the app&apos;s API or database.
        </p>
      </section>
    </main>
  );
}

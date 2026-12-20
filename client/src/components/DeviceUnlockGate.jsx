import { useRef, useState } from "react";
import { LockKeyhole, Sparkles } from "lucide-react";

const ACCESS_PATTERN = ["3", "5", "6", "8", "7"];
const GRID_SIZE = 3;

function dotAtPosition(event, element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const column = Math.round(((event.clientX - left) / width) * (GRID_SIZE - 1));
  const row = Math.round(((event.clientY - top) / height) * (GRID_SIZE - 1));
  if (column < 0 || column >= GRID_SIZE || row < 0 || row >= GRID_SIZE) return null;

  const centerX = ((column + 0.5) / GRID_SIZE) * width;
  const centerY = ((row + 0.5) / GRID_SIZE) * height;
  const radius = Math.min(width, height) / GRID_SIZE * 0.55;
  if (Math.hypot(event.clientX - left - centerX, event.clientY - top - centerY) > radius) return null;
  return String(row * GRID_SIZE + column + 1);
}

export default function DeviceUnlockGate({ onUnlock }) {
  const gridRef = useRef(null);
  const activePointer = useRef(null);
  const patternRef = useRef([]);
  const [pattern, setPattern] = useState([]);
  const [error, setError] = useState("");

  function addDot(event) {
    const dot = dotAtPosition(event, gridRef.current);
    if (!dot || patternRef.current.includes(dot)) return;
    const nextPattern = [...patternRef.current, dot];
    patternRef.current = nextPattern;
    setPattern(nextPattern);
  }

  function startPattern(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    activePointer.current = event.pointerId;
    patternRef.current = [];
    setPattern([]);
    setError("");
    event.currentTarget.setPointerCapture(event.pointerId);
    addDot(event);
  }

  function continuePattern(event) {
    if (activePointer.current !== event.pointerId) return;
    addDot(event);
  }

  function finishPattern(event) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    if (patternRef.current.join("") === ACCESS_PATTERN.join("")) {
      onUnlock();
      return;
    }
    setError("That pattern is incorrect. Try again.");
  }

  function cancelPattern(event) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    patternRef.current = [];
    setPattern([]);
  }

  const points = pattern.map((dot) => {
    const index = Number(dot) - 1;
    return `${((index % GRID_SIZE) + 0.5) * 100},${(Math.floor(index / GRID_SIZE) + 0.5) * 100}`;
  }).join(" ");

  return (
    <main className="device-gate">
      <section className="device-gate-card">
        <div className="device-gate-mark"><Sparkles size={24} /></div>
        <div className="panel-eyebrow">ANA / PERSONAL COMMAND CENTER</div>
        <h1>Unlock ANA</h1>
        <p className="device-gate-copy">Draw your pattern to open your planner.</p>
        <div
          ref={gridRef}
          className={`device-pattern-grid ${error ? "has-error" : ""}`}
          role="group"
          aria-label="Draw your unlock pattern on the 3 by 3 dot grid"
          onPointerDown={startPattern}
          onPointerMove={continuePattern}
          onPointerUp={finishPattern}
          onPointerCancel={cancelPattern}
        >
          <svg className="device-pattern-lines" viewBox="0 0 300 300" aria-hidden="true">
            {points && <polyline points={points} />}
          </svg>
          {Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => {
            const dot = String(index + 1);
            return (
              <span
                key={dot}
                className={`device-pattern-dot ${pattern.includes(dot) ? "selected" : ""}`}
                style={{ gridRow: Math.floor(index / GRID_SIZE) + 1, gridColumn: (index % GRID_SIZE) + 1 }}
              />
            );
          })}
        </div>
        {error && <p className="device-gate-error" role="alert">{error}</p>}
        <p className="device-gate-note">
          This pattern is a local browser convenience lock, not secure authentication. It does not protect the app&apos;s API or database.
        </p>
      </section>
    </main>
  );
}

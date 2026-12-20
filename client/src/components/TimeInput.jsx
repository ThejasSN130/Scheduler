import { from12HourParts, pad, to12HourParts } from "../utils";

const HOURS = Array.from({ length: 12 }, (_, index) => String(index + 1));
const MINUTES = Array.from({ length: 60 }, (_, index) => pad(index));

export default function TimeInput({
  value = "",
  onChange,
  required = false,
  disabled = false,
  allowEmpty = false,
  ariaLabel = "Time",
}) {
  const parts = to12HourParts(value);
  const isEmpty = !value;

  function update(nextHour, nextMinute, nextPeriod) {
    if (!nextHour || nextMinute === "") {
      onChange("");
      return;
    }
    onChange(from12HourParts(nextHour, nextMinute, nextPeriod));
  }

  function handleHourChange(event) {
    const nextHour = event.target.value;
    if (!nextHour) {
      onChange("");
      return;
    }
    update(nextHour, parts.minute || "00", parts.period || "AM");
  }

  function handleMinuteChange(event) {
    const nextMinute = event.target.value;
    if (nextMinute === "") {
      onChange("");
      return;
    }
    update(parts.hour || "9", nextMinute, parts.period || "AM");
  }

  function handlePeriodChange(event) {
    const nextPeriod = event.target.value;
    if (isEmpty && allowEmpty) return;
    update(parts.hour || "9", parts.minute || "00", nextPeriod);
  }

  return (
    <div className={`time-input-group${disabled ? " disabled" : ""}`} role="group" aria-label={ariaLabel}>
      <select
        aria-label={`${ariaLabel} hour`}
        required={required}
        disabled={disabled}
        value={parts.hour}
        onChange={handleHourChange}
      >
        {allowEmpty && <option value="">--</option>}
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>{hour}</option>
        ))}
      </select>
      <span className="time-input-sep" aria-hidden="true">:</span>
      <select
        aria-label={`${ariaLabel} minute`}
        required={required}
        disabled={disabled}
        value={parts.minute}
        onChange={handleMinuteChange}
      >
        {allowEmpty && <option value="">--</option>}
        {MINUTES.map((minute) => (
          <option key={minute} value={minute}>{minute}</option>
        ))}
      </select>
      <select
        className="time-input-period"
        aria-label={`${ariaLabel} AM/PM`}
        disabled={disabled || (allowEmpty && isEmpty)}
        value={parts.period}
        onChange={handlePeriodChange}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

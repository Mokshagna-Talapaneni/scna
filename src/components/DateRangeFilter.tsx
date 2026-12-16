"use client";
import { useId } from "react";
import { dateInputValue, parseDateInput, filterDateError, isFilterDate } from "@/lib/date-range";
export function DateRangeFilter({ start, end, onStartChange, onEndChange }: {
  start: string; end: string; onStartChange: (value: string) => void; onEndChange: (value: string) => void;
}) {
  const id = useId(); const error = filterDateError(start, end);
  return <fieldset className="date-range-filter"><legend>Date range <span>(MM/DD/YYYY)</span></legend>
    <div className="date-range-fields">
      <label htmlFor={`${id}-from`}>From<input id={`${id}-from`} type="text" inputMode="numeric" autoComplete="off" placeholder="MM/DD/YYYY" maxLength={10} value={dateInputValue(start)} onChange={(e) => onStartChange(parseDateInput(e.target.value))} aria-invalid={!!start && !isFilterDate(start)} aria-describedby={error ? `${id}-error` : undefined} /></label>
      <label htmlFor={`${id}-to`}>To<input id={`${id}-to`} type="text" inputMode="numeric" autoComplete="off" placeholder="MM/DD/YYYY" maxLength={10} value={dateInputValue(end)} onChange={(e) => onEndChange(parseDateInput(e.target.value))} aria-invalid={!!end && !isFilterDate(end)} aria-describedby={error ? `${id}-error` : undefined} /></label>
      <button type="button" className="btn btn-outline date-range-clear" disabled={!start && !end} onClick={() => { onStartChange(""); onEndChange(""); }}>Clear dates</button>
    </div>{error && <p id={`${id}-error`} className="form-error" role="status">{error}</p>}
  </fieldset>;
}

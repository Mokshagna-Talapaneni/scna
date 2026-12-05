"use client";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function DateOfBirthSelect({ value, onChange, label = "Date of Birth", required = true, futureYears = 0 }: {
  value: string; onChange: (value: string) => void; label?: string; required?: boolean; futureYears?: number;
}) {
  const [year = "", month = "", day = ""] = value.split("-");
  const currentYear = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Phoenix", year: "numeric" }).format(new Date()));
  const maximumYear = currentYear + futureYears;
  const update = (part: string, next: string) => onChange(`${part === "year" ? next : year}-${part === "month" ? next : month}-${part === "day" ? next : day}`);
  return <fieldset className="dob-select"><legend>{label}</legend><div className="dob-select-row">
    <label>Month<select required={required} value={month} onChange={(e) => update("month", e.target.value)}><option value="">Month</option>{MONTHS.map((name, i) => <option key={name} value={String(i + 1).padStart(2, "0")}>{name}</option>)}</select></label>
    <label>Day<select required={required} value={day} onChange={(e) => update("day", e.target.value)}><option value="">Day</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{i + 1}</option>)}</select></label>
    <label>Year<select required={required} value={year} onChange={(e) => update("year", e.target.value)}><option value="">Year</option>{Array.from({ length: maximumYear - 1899 }, (_, i) => <option key={i} value={maximumYear - i}>{maximumYear - i}</option>)}</select></label>
  </div></fieldset>;
}

export function requireString(value: unknown, name: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${name} is required`);
  }
  return value.trim();
}

export function parseDate(value: string, name: string) {
  const d = new Date(value);
  if (isNaN(d.getTime())) {
    throw new Error(`${name} is invalid`);
  }
  return d;
}

export function requirePin(pin: string) {
  const cleaned = pin.trim();
  if (!/^\d{4}$/.test(cleaned)) {
    throw new Error("PIN must be 4 digits");
  }
  return cleaned;
}

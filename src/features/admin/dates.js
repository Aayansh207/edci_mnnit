export function localDate(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const indiaTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "medium",
});

export function formatIST(value) {
  return indiaTime.format(new Date(value)) + " IST";
}

/** @param {Date|string} [value] */
export function istDay(value = new Date()) {
  const date = new Date(value);
  return new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

// A datetime-local input has no offset. Treat its wall clock as institute time.
export function istInput(value) {
  if (!value) return "";
  return new Date(new Date(value).getTime() + 330 * 60000).toISOString().slice(0, 16);
}

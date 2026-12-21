import { istToday } from "@/lib/format";

const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "") && !Number.isNaN(Date.parse(s!));

/** The chosen period, in order; the last `days` days when none is chosen. */
export function rangeOrRecent(sp: { from?: string; to?: string }, days = 7) {
  const today = istToday();
  const back = new Date(`${today}T00:00:00.000Z`);
  back.setUTCDate(back.getUTCDate() - (days - 1));
  const from = isDate(sp.from) ? sp.from! : back.toISOString().slice(0, 10);
  const to = isDate(sp.to) ? sp.to! : today;
  return from <= to ? { lo: from, hi: to } : { lo: to, hi: from };
}

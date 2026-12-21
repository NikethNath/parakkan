import AutoSubmitDate from "@/components/AutoSubmitDate";

/** From/To pickers that reload the page when changed. */
export default function DateRangeForm({ from, to, max }: { from: string; to: string; max: string }) {
  const cls = "rounded-lg border border-border px-3 py-1.5";
  return (
    <form className="flex flex-wrap items-end gap-3 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border print:hidden">
      <label className="text-sm">
        <span className="mb-1 block font-medium text-foreground">From</span>
        <AutoSubmitDate type="date" name="from" defaultValue={from} max={max} className={cls} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-foreground">To</span>
        <AutoSubmitDate type="date" name="to" defaultValue={to} max={max} className={cls} />
      </label>
    </form>
  );
}

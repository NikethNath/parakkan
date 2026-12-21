"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Admin: accept or decline one change request. */
export default function RequestDecision({ id }: { id: number }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function decide(approve: boolean) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve, note }),
      });
      const d = await res.json().catch(() => ({}));
      // A refused request can vanish from the list on refresh, so say why first.
      if (!res.ok) {
        setErr(d.error ?? "Could not save");
        if (res.status === 409) alert(d.error);
      }
      router.refresh();
    } catch {
      setErr("Network error — please try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        placeholder="Note to the manager (optional)"
        aria-label="Note to the manager"
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => decide(true)}
          disabled={busy}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-60"
        >
          Accept and change the sheet
        </button>
        <button
          type="button"
          onClick={() => decide(false)}
          disabled={busy}
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-2 disabled:opacity-60"
        >
          Decline
        </button>
      </div>
      {err && <p className="text-sm text-red-600 dark:text-red-400">{err}</p>}
    </div>
  );
}

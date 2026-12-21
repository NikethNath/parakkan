"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { withStoredQuery } from "@/lib/adminNavQuery";

/** Admin-only: take a submission out of the books, keeping a copy and the reason. */
export default function DeleteEntryButton({
  entryId,
  label,
}: {
  entryId: number;
  label: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function del() {
    if (reason.trim().length < 3) {
      setErr("Say why this sheet is being deleted.");
      return;
    }
    const ok = window.confirm(
      `Delete this submission?\n\n${label}\n\n` +
        "The sheet leaves every total and the auto-marked attendance for that shift is " +
        "cleared. A copy with its history and your reason is kept under Submissions. " +
        "It can't be put back.",
    );
    if (!ok) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/entries/${entryId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(d.error ?? "Could not delete");
        setBusy(false);
        return;
      }
      router.replace(withStoredQuery("/admin"));
      router.refresh();
    } catch {
      setErr("Network error");
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-4">
      <h2 className="text-sm font-semibold text-red-800 dark:text-red-300">
        Delete submission
      </h2>
      <p className="mt-1 text-xs text-red-700 dark:text-red-400">
        Use this to remove a bogus sheet (e.g. a staff test run). It also clears the
        auto-marked attendance for that shift. A copy is kept with your reason.
      </p>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        // Enter would submit the surrounding edit form.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        maxLength={300}
        placeholder="Reason for deleting"
        aria-label="Reason for deleting"
        className="mt-2 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
      />
      {err && <p className="mt-2 text-sm text-red-700 dark:text-red-300">{err}</p>}
      <button
        type="button"
        onClick={del}
        disabled={busy}
        className="mt-3 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
      >
        {busy ? "Deleting…" : "Delete this submission"}
      </button>
    </div>
  );
}

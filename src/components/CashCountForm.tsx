"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { inr } from "@/lib/format";

/** Manager: enter the counted cash (once), which verifies the sheet if it matches. */
export function CashCountForm({ id }: { id: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (amount.trim() === "" || !Number.isFinite(value) || value < 0) {
      setErr("Enter the cash you counted.");
      return;
    }
    if (!confirm(`You counted ${inr(value)}.\n\nYou can only enter this once. Is it right?`)) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/entries/${id}/cash-count`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: value }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setErr(d.error ?? "Could not save the count");
      else router.refresh();
    } catch {
      setErr("Network error — please try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-2">
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-foreground">Cash you counted (₹)</span>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-base tabular-nums"
        />
      </label>
      <p className="text-xs text-muted">
        Count all the notes and coins first. The sheet&apos;s own cash figure appears after you save,
        and you can&apos;t change your count afterwards.
      </p>
      {err && <p className="text-sm text-red-600 dark:text-red-400">{err}</p>}
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-strong disabled:opacity-60"
      >
        {busy ? "Checking…" : "Verify cash"}
      </button>
    </form>
  );
}

/** Manager: verify after the staff member corrected the sheet to match. */
export function VerifyCountButton({ id }: { id: number }) {
  return (
    <PostButton
      url={`/api/entries/${id}/verify`}
      method="PATCH"
      body={{ verified: true }}
      label="Verify cash"
      primary
    />
  );
}

/** Admin: throw away a miscount so the manager can count again. */
export function ClearCountButton({ id }: { id: number }) {
  return (
    <PostButton
      url={`/api/entries/${id}/cash-count`}
      method="DELETE"
      label="Let the manager count again"
      confirmText="Clear this count so the manager can count again? The old figure stays in the edit history."
    />
  );
}

function PostButton({
  url,
  method,
  body,
  label,
  confirmText,
  primary,
}: {
  url: string;
  method: string;
  body?: unknown;
  label: string;
  confirmText?: string;
  primary?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setErr(d.error ?? "Could not save");
      router.refresh();
    } catch {
      setErr("Network error — please try again");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className={
          "rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 " +
          (primary
            ? "bg-accent text-white hover:bg-accent-strong"
            : "border border-border text-foreground hover:bg-surface-2")
        }
      >
        {busy ? "Saving…" : label}
      </button>
      {err && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{err}</p>}
    </div>
  );
}

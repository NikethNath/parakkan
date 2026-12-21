"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const blank = { name: "", username: "", password: "", phone: "" };

/** Manager: create an employee login. Editing and removing stay with admins. */
export default function AddEmployee() {
  const router = useRouter();
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setAdded(null);
    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setErr(d.error ?? "Could not add the employee");
      setAdded(form.name.trim());
      setForm(blank);
      router.refresh();
    } catch {
      setErr("Network error — please try again");
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof blank, label: string, props: React.ComponentProps<"input"> = {}) => (
    <label className="block min-w-0 text-sm">
      <span className="mb-1 block font-medium text-foreground">{label}</span>
      <input
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        autoComplete="off"
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-base"
        {...props}
      />
    </label>
  );

  return (
    <form onSubmit={save} className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Add an employee</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field("name", "Name", { required: true })}
        {field("username", "Username", { required: true, autoCapitalize: "none" })}
        {field("password", "Password", { required: true, minLength: 4 })}
        {field("phone", "Phone (optional)", { inputMode: "tel" })}
      </div>
      {err && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{err}</p>}
      {added && (
        <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{added} can log in now.</p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="mt-4 rounded-lg bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-strong disabled:opacity-60"
      >
        {busy ? "Adding…" : "Add employee"}
      </button>
    </form>
  );
}

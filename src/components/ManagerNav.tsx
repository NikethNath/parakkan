"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/manager", label: "Submissions" },
  { href: "/manager/requests", label: "My requests" },
  { href: "/manager/meter", label: "Meter" },
  { href: "/manager/attendance", label: "Attendance" },
];

export default function ManagerNav() {
  const path = usePathname();
  const active = (href: string) =>
    href === "/manager"
      ? path === href || path.startsWith("/manager/entries")
      : path.startsWith(href);
  return (
    <nav className="border-b border-border bg-surface print:hidden">
      <div className="no-scrollbar mx-auto flex max-w-4xl gap-1 overflow-x-auto px-4">
        {items.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={
              "shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition " +
              (active(i.href)
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-foreground")
            }
          >
            {i.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

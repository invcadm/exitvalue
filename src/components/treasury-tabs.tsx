"use client";

import { QueryLink } from "@/components/query-link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "", label: "Overview" },
  { href: "/liquidity", label: "Liquidity map" },
  { href: "/stress", label: "Stress lab" },
  { href: "/validation", label: "Validation" },
  { href: "/memo", label: "Risk memo" },
];

export function TreasuryTabs({ id }: { id: string }) {
  const pathname = usePathname();
  const base = `/t/${id}`;
  return (
    <nav className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto" aria-label="Treasury sections">
      {TABS.map((tab) => {
        const href = `${base}${tab.href}`;
        const active = tab.href === "" ? pathname === base : pathname.startsWith(href);
        return (
          <QueryLink
            key={tab.href}
            href={href}
            className={`relative flex h-10 shrink-0 items-center px-3 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
              active ? "text-ink" : "text-faint hover:text-muted"
            }`}
          >
            {tab.label}
            {active ? <span className="absolute inset-x-2 bottom-0 h-px bg-orange" /> : null}
          </QueryLink>
        );
      })}
    </nav>
  );
}

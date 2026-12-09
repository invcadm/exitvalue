"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/** Preserve the current assumptions/token query string across navigation. */
export function QueryLink({
  href,
  children,
  className,
  target,
  prefetch,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  target?: string;
  prefetch?: boolean;
}) {
  const search = useSearchParams();
  const qs = search.toString();
  const [path, existing] = href.split("?");
  const merged = new URLSearchParams(existing ?? "");
  for (const [key, value] of new URLSearchParams(qs)) {
    if (!merged.has(key)) merged.set(key, value);
  }
  const query = merged.toString();
  return (
    <Link
      href={`${path}${query ? `?${query}` : ""}`}
      className={className}
      target={target}
      prefetch={prefetch}
    >
      {children}
    </Link>
  );
}

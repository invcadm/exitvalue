export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden>
      <rect x="1" y="1" width="26" height="26" rx="5" stroke="currentColor" strokeOpacity="0.22" />
      <path d="M8 20L20 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <path d="M12 8H20V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <rect x="4" y="21" width="4" height="3" fill="var(--accent)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-ink">
      <LogoMark className="size-7 text-ink" />
      <span className="font-display text-[17px] font-semibold tracking-[-0.035em]">
        ExitValue
      </span>
    </span>
  );
}

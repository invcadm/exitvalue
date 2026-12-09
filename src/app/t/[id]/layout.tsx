import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssumptionsDrawer } from "@/components/assumptions-drawer";
import { TreasuryHeader } from "@/components/treasury-header";
import { TreasuryTabs } from "@/components/treasury-tabs";
import { loadTreasury, TreasuryNotFoundError } from "@/lib/treasury";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const treasury = await loadTreasury(id);
    return {
      title: `${treasury.name} — exit risk`,
      description: treasury.description,
    };
  } catch {
    return { title: "Treasury not found" };
  }
}

export default async function TreasuryLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let treasury;
  try {
    treasury = await loadTreasury(id);
  } catch (err) {
    if (err instanceof TreasuryNotFoundError) {
      if (err.code === "upstream") throw err;
      notFound();
    }
    throw err;
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6">
      <TreasuryHeader treasury={treasury} />
      <div className="sticky top-16 z-30 -mx-4 border-b border-line bg-white/95 px-4 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <TreasuryTabs id={treasury.id} />
          <AssumptionsDrawer
            participation={treasury.assumptions.participationPct}
            burnUsd={treasury.burnUsd}
            paths={treasury.assumptions.bootstrapPaths}
          />
        </div>
      </div>
      <div className="py-6">{children}</div>
    </div>
  );
}

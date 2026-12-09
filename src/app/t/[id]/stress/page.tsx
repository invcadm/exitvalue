import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StressLab } from "@/components/treasury/stress-lab";
import { SectionTitle } from "@/components/ui";
import { loadTreasury, queryToParams, TreasuryNotFoundError } from "@/lib/treasury";
import { riskFor } from "@/lib/risk";
import { buildStressModel } from "@/lib/engine/portfolio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Stress lab" };

export default async function StressPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const q = queryToParams(sp);
  let treasury;
  try {
    treasury = await loadTreasury(id, q.participation, q.burn, q.paths);
  } catch (err) {
    if (err instanceof TreasuryNotFoundError) {
      if (err.code === "upstream") throw err;
      notFound();
    }
    throw err;
  }
  const report = riskFor(treasury);
  const model = buildStressModel(treasury, report);

  return (
    <div className="space-y-4">
      <SectionTitle
        eyebrow="Stress lab"
        title="What breaks the runway"
        sub="Explicit shocks, not probabilities. Every slider recomputes the exit, the haircut, and the deterministic runway in the browser from the same snapshot."
      />
      <StressLab model={model} report={report} />
    </div>
  );
}

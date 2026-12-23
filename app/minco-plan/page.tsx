import { MincoPlan, type Query } from "../../components/minco-plan.tsx";
import { Shell } from "../../components/shell.tsx";

export const metadata = { title: "Minco Plan" };

export default async function MincoPlanPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <Shell path="/minco-plan">
      <MincoPlan query={query} />
    </Shell>
  );
}

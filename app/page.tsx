import { Overview } from "../components/overview.tsx";
import { Shell } from "../components/shell.tsx";

export const metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <Shell path="/">
      <Overview />
    </Shell>
  );
}

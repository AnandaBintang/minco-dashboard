import { ChatbotTabs } from "../../../components/chatbot-analytics.tsx";
import { Unrecognized } from "../../../components/conversations.tsx";
import type { Query } from "../../../components/select.tsx";
import { Shell } from "../../../components/shell.tsx";

export const metadata = { title: "Pesan tidak dikenali" };

export default async function UnrecognizedPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <Shell path="/chatbot-analytics" title="Pesan tidak dikenali" tabs={<ChatbotTabs current="/unrecognized" />}>
      <Unrecognized query={query} />
    </Shell>
  );
}

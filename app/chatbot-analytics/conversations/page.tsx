import { ChatbotTabs } from "../../../components/chatbot-analytics.tsx";
import { Conversations } from "../../../components/conversations.tsx";
import type { Query } from "../../../components/select.tsx";
import { Shell } from "../../../components/shell.tsx";

export const metadata = { title: "Riwayat percakapan" };

export default async function ConversationsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <Shell path="/chatbot-analytics" title="Riwayat percakapan" tabs={<ChatbotTabs current="/conversations" />}>
      <Conversations query={query} />
    </Shell>
  );
}

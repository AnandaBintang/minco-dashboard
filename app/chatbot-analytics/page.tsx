import { ChatbotAnalytics, ChatbotTabs } from "../../components/chatbot-analytics.tsx";
import type { Query } from "../../components/select.tsx";
import { Shell } from "../../components/shell.tsx";

export const metadata = { title: "Chatbot Analytics" };

export default async function ChatbotAnalyticsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <Shell path="/chatbot-analytics" tabs={<ChatbotTabs current="" />}>
      <ChatbotAnalytics query={query} />
    </Shell>
  );
}

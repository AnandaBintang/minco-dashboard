import { ChatbotAnalytics } from "../../components/chatbot-analytics.tsx";
import type { Query } from "../../components/select.tsx";
import { Shell } from "../../components/shell.tsx";

export const metadata = { title: "Chatbot Analytics" };

export default async function ChatbotAnalyticsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <Shell path="/chatbot-analytics">
      <p className="links">
        <a href="/chatbot-analytics/conversations">Riwayat percakapan</a>
        <a href="/chatbot-analytics/unrecognized">Pesan tidak dikenali</a>
      </p>
      <ChatbotAnalytics query={query} />
    </Shell>
  );
}

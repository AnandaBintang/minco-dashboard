import Link from "next/link";
import { Pager } from "./pager.tsx";
import type { Query } from "./select.tsx";
import { Avatar } from "./ui.tsx";
import { readChatbot } from "../lib/chatbot.ts";
import { longDate } from "../lib/format.ts";
import { listChats, listUnrecognized, thread, type Contact } from "../lib/conversations.ts";

const base = "/chatbot-analytics/conversations";
const senders = { creator: "Kreator", bot: "Chatbot", minco: "Minco" };
const time = (at: string) => new Date(at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
/** Name and number, or the chat id when the gateway could not resolve them. */
const who = (contact: Contact) => [contact.name, contact.phone].filter(Boolean).join(" ") || contact.chat;
const chatLink = (chat: string) => `${base}?chat=${encodeURIComponent(chat)}`;
const body = (message: { text: string | null; media: number }) =>
  message.media ? <em>Media (tidak disimpan)</em> : message.text === null ? <em>Teks sudah kedaluwarsa</em> : message.text;
const empty = <p className="card empty">Belum ada data.</p>;

export function Conversations({ query }: { query: Query }) {
  const asked = Number(query.page);
  const chat = typeof query.chat === "string" ? query.chat : "";
  return chat ? <Thread chat={chat} asked={asked} message={Number(query.message) || undefined} /> : <Chats asked={asked} />;
}

async function Chats({ asked }: { asked: number }) {
  const data = await readChatbot((db) => listChats(db, asked));
  if (!data) return empty;
  return (
    <>
      <div className="card scroll">
        <table className="stack">
          <thead>
            <tr>
              <th scope="col">Kreator</th>
              <th scope="col">Pesan terakhir (WIB)</th>
              <th scope="col">Jumlah pesan</th>
            </tr>
          </thead>
          <tbody>
            {data.chats.map((chat) => (
              <tr key={chat.chat}>
                <th scope="row"><Link className="person" href={chatLink(chat.chat)}><Avatar name={chat.name ?? ""} /> {who(chat)}</Link></th>
                <td data-label="Pesan terakhir (WIB)">{time(chat.last)}</td>
                <td data-label="Jumlah pesan">{chat.messages}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={data.page} pages={data.pages} link={(page) => `?page=${page}`} />
    </>
  );
}

async function Thread({ chat, asked, message: target }: { chat: string; asked: number; message?: number }) {
  const data = await readChatbot((db) => thread(db, chat, asked, target));
  if (!data) return <p className="card empty">Percakapan tidak ditemukan.</p>;
  return (
    <>
      <p><Link href={base}>← Semua percakapan</Link></p>
      <h2 className="person"><Avatar name={data.contact.name ?? ""} /> {who(data.contact)}</h2>
      {/* Page 1 is the newest, so "older" goes up. */}
      <Pager page={data.page} pages={data.pages} link={(page) => `${chatLink(chat)}&page=${page}`} previous="Lebih baru" next="Lebih lama" />
      <ol className="thread">
        {data.messages.map((message, i) => (
          <li key={i} className={message.direction}>
            <p className="note">{senders[message.direction]} · {time(message.at)}</p>
            <p className="text">{body(message)}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

export async function Unrecognized({ query }: { query: Query }) {
  const data = await readChatbot((db) => listUnrecognized(db, Number(query.page)));
  if (!data) return empty;
  if (data.total === 0) return <p className="card empty">Belum ada pesan yang tidak dikenali.</p>;
  return (
    <>
      <p className="note">{data.total.toLocaleString("id-ID")} pesan dijawab dengan balasan "pilihan belum tersedia" · sejak {longDate(new Date(data.since).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }))}</p>
      <div className="card scroll">
        <table className="stack">
          <thead>
            <tr>
              <th scope="col">Waktu (WIB)</th>
              <th scope="col">Pesan</th>
              <th scope="col">Percakapan</th>
            </tr>
          </thead>
          <tbody>
            {data.messages.map((message, i) => (
              <tr key={i}>
                <td data-label="Waktu (WIB)">{time(message.at)}</td>
                <td data-label="Pesan" className="text">{body(message)}</td>
                <td data-label="Percakapan"><Link href={`${chatLink(message.chat)}&message=${message.id}`}>{who(message)}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={data.page} pages={data.pages} link={(page) => `?page=${page}`} />
    </>
  );
}

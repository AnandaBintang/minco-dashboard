import { MemberDirectory } from "../../components/member-directory.tsx";
import { PASMembers } from "../../components/pas-members.tsx";
import type { Query } from "../../components/select.tsx";
import { Shell } from "../../components/shell.tsx";

export const metadata = { title: "PAS Members" };

export default async function PASMembersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <Shell path="/pas-members">
      <PASMembers />
      <MemberDirectory query={query} />
    </Shell>
  );
}

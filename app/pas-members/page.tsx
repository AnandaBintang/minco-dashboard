import { PASMembers } from "../../components/pas-members.tsx";
import { Shell } from "../../components/shell.tsx";

export const metadata = { title: "PAS Members" };

export default function PASMembersPage() {
  return (
    <Shell path="/pas-members">
      <PASMembers />
    </Shell>
  );
}

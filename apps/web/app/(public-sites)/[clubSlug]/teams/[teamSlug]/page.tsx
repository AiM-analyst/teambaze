import { ClubSite } from "../../ClubSite";

export const dynamic = "force-dynamic";

export default function PublicTeam({ params }: { params: { clubSlug: string; teamSlug: string } }) {
  return <ClubSite clubSlug={params.clubSlug} teamSlug={params.teamSlug} />;
}

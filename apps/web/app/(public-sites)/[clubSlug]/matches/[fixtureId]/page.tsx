import { ClubSite } from "../../ClubSite";

export const dynamic = "force-dynamic";

export default function PublicMatch({ params }: { params: { clubSlug: string; fixtureId: string } }) {
  return <ClubSite clubSlug={params.clubSlug} fixtureId={params.fixtureId} />;
}

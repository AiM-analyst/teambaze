import { ClubSite } from "../ClubSite";

export const dynamic = "force-dynamic";

export default function ClubPage({ params }: { params: { clubSlug: string; pageSlug: string } }) {
  return <ClubSite clubSlug={params.clubSlug} pageSlug={params.pageSlug} />;
}

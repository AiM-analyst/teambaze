import { ClubSite } from "./ClubSite";

export const dynamic = "force-dynamic";

export default function ClubHome({ params }: { params: { clubSlug: string } }) {
  return <ClubSite clubSlug={params.clubSlug} />;
}

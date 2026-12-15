import { ClubSite } from "../../ClubSite";

export const dynamic = "force-dynamic";

export default function NewsArticle({ params }: { params: { clubSlug: string; articleSlug: string } }) {
  return <ClubSite clubSlug={params.clubSlug} articleSlug={params.articleSlug} />;
}

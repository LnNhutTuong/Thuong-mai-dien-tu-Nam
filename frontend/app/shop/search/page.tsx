import { SearchResultsView } from "@/features/storefront/components/SearchResultsView";

export default async function ShopSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  return <SearchResultsView query={q ?? ""} />;
}

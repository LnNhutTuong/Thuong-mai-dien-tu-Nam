import { CatalogGrid } from "@/features/storefront/components/CatalogGrid";

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  return <CatalogGrid initialCategoryCode={category ?? ""} />;
}

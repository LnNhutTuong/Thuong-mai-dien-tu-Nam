import { OrderResultView } from "@/features/checkout/components/OrderResultView";
import { StoreFooter } from "@/features/storefront/components/StoreFooter";
import { StoreHeader } from "@/features/storefront/components/StoreHeader";

export default async function ShopOrderResultPage({
  params,
}: {
  params: Promise<{ orderNo: string }>;
}) {
  const { orderNo } = await params;
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader />
      <div className="flex-1">
        <OrderResultView orderCode={decodeURIComponent(orderNo)} />
      </div>
      <StoreFooter />
    </div>
  );
}

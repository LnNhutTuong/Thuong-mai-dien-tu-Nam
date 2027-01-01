import { TrackOrderView } from "@/features/checkout/components/TrackOrderView";
import { StoreFooter } from "@/features/storefront/components/StoreFooter";
import { StoreHeader } from "@/features/storefront/components/StoreHeader";

export default function ShopTrackOrderPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader />
      <div className="flex-1">
        <TrackOrderView />
      </div>
      <StoreFooter />
    </div>
  );
}

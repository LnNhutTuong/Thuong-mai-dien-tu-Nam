import { ShopLoginView } from "@/features/customer-account/components/ShopLoginView";
import { StoreFooter } from "@/features/storefront/components/StoreFooter";
import { StoreHeader } from "@/features/storefront/components/StoreHeader";

export default function ShopLoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader />
      <div className="flex-1">
        <ShopLoginView />
      </div>
      <StoreFooter />
    </div>
  );
}

import { CheckoutView } from "@/features/checkout/components/CheckoutView";
import { StoreFooter } from "@/features/storefront/components/StoreFooter";
import { StoreHeader } from "@/features/storefront/components/StoreHeader";

export default function ShopCheckoutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader />
      <div className="flex-1">
        <CheckoutView />
      </div>
      <StoreFooter />
    </div>
  );
}

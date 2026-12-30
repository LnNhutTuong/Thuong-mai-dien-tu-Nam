import { Suspense } from "react";
import { CustomerAccountView } from "@/features/customer-account/components/CustomerAccountView";
import { StoreFooter } from "@/features/storefront/components/StoreFooter";
import { StoreHeader } from "@/features/storefront/components/StoreHeader";

export default function ShopAccountPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <StoreHeader />
      <div className="flex-1">
        <Suspense fallback={null}>
          <CustomerAccountView />
        </Suspense>
      </div>
      <StoreFooter />
    </div>
  );
}

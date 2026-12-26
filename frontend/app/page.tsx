import { CartDrawer } from "@/features/cart/components/CartDrawer";
import { StorefrontHomeView } from "@/features/storefront/components/StorefrontHomeView";

export default function Home() {
  return (
    <>
      <StorefrontHomeView />
      <CartDrawer />
    </>
  );
}

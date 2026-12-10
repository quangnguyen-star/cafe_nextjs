import { OrdersList } from "@/components/orders/OrdersList";
import { LoyaltyPanel } from "@/components/loyalty/LoyaltyPanel";

export default function OrdersPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">My Orders</h1>
      <LoyaltyPanel />
      <OrdersList />
    </div>
  );
}

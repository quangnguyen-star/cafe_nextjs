import { OrdersList } from "@/components/orders/OrdersList";

export default function OrdersPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">My Orders</h1>
      <OrdersList />
    </div>
  );
}

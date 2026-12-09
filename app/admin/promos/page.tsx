import { listPromos } from "@/lib/promo-admin";
import PromoManager from "./PromoManager";

export const dynamic = "force-dynamic";

export default async function AdminPromosPage() {
  const promos = await listPromos();
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Promo codes</h2>
      <PromoManager promos={promos} />
    </div>
  );
}

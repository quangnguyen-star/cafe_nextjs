import { getLoyaltyConfig } from "@/lib/loyalty";
import LoyaltyManager from "./LoyaltyManager";

export const dynamic = "force-dynamic";

export default async function AdminLoyaltyPage() {
  const config = await getLoyaltyConfig();
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Loyalty points</h2>
      <LoyaltyManager config={config} />
    </div>
  );
}

import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { ItemCustomizer } from "@/components/menu/ItemCustomizer";
import { ItemBadges } from "@/components/menu/ItemBadges";
import { getItemBadges } from "@/lib/item-metrics";
import Image from "next/image";

type Props = {
  params: { slug: string };
};

export default async function ItemDetailPage({ params }: Props) {
  let decodeUrl = params.slug;
  try {
    decodeUrl = decodeURIComponent(params.slug);
  } catch {
    notFound();
  }
  const item = await prisma.item.findUnique({
    where: { slug: decodeUrl },
  });

  if (!item) {
    notFound();
  }

  const { topSellers, hot } = await getItemBadges();
  const badges = {
    topSeller: topSellers.includes(item.id),
    hot: hot.includes(item.id),
  };

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="relative aspect-[4/3] bg-slate-200 rounded-xl flex items-center justify-center text-sm text-slate-700">
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt={item.name} fill />
        ) : (
          <span>No image available</span>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <ItemBadges badges={badges} />
          <h1 className="text-2xl font-semibold">{item.name}</h1>
          {item.description && (
            <p className="text-slate-600 text-sm mt-1">
              {item.description}
            </p>
          )}
          <p className="font-semibold mt-2">
            Base price: ${item.basePrice ? item.basePrice.toFixed(2) : 0}
          </p>
        </div>

        {/* All the customisation & Add to Cart lives here */}
        <ItemCustomizer
          item={item}
        />
      </div>
    </div>
  );
}

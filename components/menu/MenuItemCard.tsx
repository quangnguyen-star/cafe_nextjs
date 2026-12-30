'use client';

import Link from "next/link";
import Image from "next/image";
import { ItemType } from "@/types/item/item";
import { ItemBadges } from "@/components/menu/ItemBadges";

type Props = {
  item: ItemType;
};

export function MenuItemCard({ item }: Props) {

  return (
    <article className="bg-white border rounded-xl p-3 flex flex-col gap-2">
      <Link href={`/menu/${item.slug}`} className="aspect-video rounded-lg bg-slate-200 flex items-center justify-center text-xs text-slate-500">
        {item.imageUrl ? <Image src={item.imageUrl}
                                alt={item.name}
                                height={400}
                                width={400}
                                sizes="100%" /> 
                        : null}
      </Link>
      <div className="flex-1 space-y-1">
        <ItemBadges badges={item.badges} />
        <h2 className="font-medium text-sm">{item.name}</h2>
        {item.description && (
          <p className="text-xs text-slate-600 line-clamp-2">
            {item.description}
          </p>
        )}
        <p className="text-sm font-semibold">${item.basePrice}</p>
      </div>
      <div className="flex items-center justify-between mt-2">
        {/* <Link
          href={`/menu/${item.slug}`}
          className="text-xs text-primary hover:underline"
        >
          Customise
        </Link> */}
        <button className=" w-full h-10 text-xs rounded-sm bg-primary text-white px-3 py-1 hover:bg-primary-hover">
          Add to Cart
        </button>
      </div>
    </article>
  );
}

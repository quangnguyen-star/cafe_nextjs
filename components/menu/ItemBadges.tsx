import { ItemBadgesType } from "@/types/item/item";

type Props = {
  badges?: Partial<ItemBadgesType> | null;
};

export function ItemBadges({ badges }: Props) {
  const topSeller = badges?.topSeller === true;
  const hot = badges?.hot === true;

  if (!topSeller && !hot) return null;

  return (
    <ul className="flex flex-wrap gap-1.5">
      {topSeller && (
        <li
          data-testid="badge-top-seller"
          className="rounded-full bg-primary text-primary-foreground px-2 py-0.5 text-xs font-medium"
        >
          Top seller
        </li>
      )}
      {hot && (
        <li
          data-testid="badge-hot"
          className="rounded-full border border-primary text-primary px-2 py-0.5 text-xs font-medium"
        >
          Hot
        </li>
      )}
    </ul>
  );
}

import { Coins, Megaphone, ShoppingBag, Store, Utensils, X } from 'lucide-react';
import { MARKET_ITEMS } from '../data/jalgaonData';
import type { InventoryEntry, MarketItem, StreetSeller } from '../types/game';

interface StreetSellerModalProps {
  seller: StreetSeller;
  wallet: number;
  inventory: InventoryEntry[];
  onBuy: (item: MarketItem) => void;
  onBuyAndEat: (item: MarketItem) => void;
  onHearCall: () => void;
  onOpenFullMarket: () => void;
  onClose: () => void;
}

export function StreetSellerModal({
  seller,
  wallet,
  inventory,
  onBuy,
  onBuyAndEat,
  onHearCall,
  onOpenFullMarket,
  onClose,
}: StreetSellerModalProps) {
  const items = MARKET_ITEMS.filter((it) => seller.itemIds.includes(it.id));
  const owned = (id: string) => inventory.find((e) => e.item.id === id)?.quantity ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-3">
      <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-white/15 bg-zinc-900/95 text-zinc-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-white/10">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold">{seller.stallTitle}</div>
            <div className="text-lg font-bold">{seller.sellerName}</div>
            <div className="text-sm text-zinc-300">{seller.marathi}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex items-center justify-between px-4 py-2 text-sm">
          <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
            <Coins size={15} /> ₹{wallet}
          </span>
          <button
            type="button"
            onClick={onHearCall}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <Megaphone size={13} /> Hear call
          </button>
        </div>

        <div className="px-4 pb-2 text-xs text-zinc-400 italic">“{seller.callEnglish}”</div>

        <div className="px-4 pb-4 space-y-2">
          {items.length === 0 && <div className="text-sm text-zinc-400">Nothing for sale right now.</div>}
          {items.map((item) => {
            const canAfford = wallet >= item.price;
            const isFood = item.category === 'street_food';
            return (
              <div key={item.id} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm">{item.name}</div>
                    <div className="text-xs text-zinc-400">{item.marathi}</div>
                  </div>
                  <div className="text-sm font-bold text-amber-300">₹{item.price}</div>
                </div>
                <div className="mt-1 text-xs text-zinc-400">{item.description}</div>
                {owned(item.id) > 0 && <div className="mt-1 text-[11px] text-emerald-400">In bag: {owned(item.id)}</div>}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuy(item)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ShoppingBag size={13} /> Buy
                  </button>
                  {isFood && (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyAndEat(item)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Utensils size={13} /> Buy & eat
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-white/10">
          <button
            type="button"
            onClick={onOpenFullMarket}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/15 cursor-pointer"
          >
            <Store size={15} /> Open full market
          </button>
        </div>
      </div>
    </div>
  );
}

import type { PantryItem, ProductMemory, PurchaseEvent, ShoppingItem } from "../../domain/types";
import { getCanonicalProductName } from "../../store/useShoppingStore";

export type Dismissal = { name: string; until: number; count: number };
const day = 86_400_000;

export function suggestProducts(
  memory: ProductMemory[],
  events: PurchaseEvent[],
  items: ShoppingItem[],
  pantry: PantryItem[],
  dismissed: Dismissal[],
  now: number,
) {
  const listed = new Set(items.map((item) => getCanonicalProductName(item.name)));
  const excluded = new Set([
    ...listed,
    ...dismissed.filter((entry) => entry.until > now).map((entry) => entry.name),
  ]);
  const atHome = new Map(pantry.map((item) => [item.canonicalName, item]));
  const active = new Set(
    items.filter((item) => !item.isBought).map((item) => getCanonicalProductName(item.name)),
  );
  const baskets = new Map<string, Set<string>>();
  const weekday = new Date(now).getDay();
  const weekdays = new Map<string, number>();
  for (const event of events) {
    const name = getCanonicalProductName(event.itemName);
    const basket = baskets.get(event.shoppingListId) ?? new Set<string>();
    basket.add(name);
    baskets.set(event.shoppingListId, basket);
    if (new Date(event.boughtAt).getDay() === weekday) {
      weekdays.set(name, (weekdays.get(name) ?? 0) + 1);
    }
  }
  const together = new Map<string, number>();
  for (const basket of baskets.values()) {
    if (![...basket].some((name) => active.has(name))) continue;
    for (const name of basket) together.set(name, (together.get(name) ?? 0) + 1);
  }
  const suggestions = [];
  for (const product of memory) {
    const name = getCanonicalProductName(product.name);
    if (excluded.has(name) || !product.lastBoughtAt || product.buyCount < 2) continue;
    const days = Math.floor((now - product.lastBoughtAt) / day);
    const interval = Math.max(1, Math.round(product.averageIntervalDays ?? 7));
    const stock = atHome.get(name);
    if (stock && (!stock.lastPurchasedAt || now - stock.updatedAt < interval * day)) continue;
    const paired = (together.get(name) ?? 0) >= 2;
    const habitual = (weekdays.get(name) ?? 0) >= 2;
    if (days < 1 || (active.size && !paired) || (!paired && days < interval * (habitual ? 0.6 : 0.85)))
      continue;
    const score =
      Math.min(days / interval, 2) - (stock ? 0.5 : 0) + (habitual ? 1 : 0) + (together.get(name) ?? 0);
    const amount = product.defaultQuantity;
    const quantity = ["pcs", "pack"].includes(product.defaultUnit)
      ? Math.max(1, Math.round(amount))
      : Math.max(0.01, Math.round(amount * 100) / 100);
    suggestions.push({
      name: product.name,
      unit: product.defaultUnit,
      quantity,
      days,
      paired,
      interval,
      score,
    });
    excluded.add(name);
  }
  return suggestions.sort((first, second) => second.score - first.score).slice(0, active.size ? 3 : 6);
}

export function summarizeMonth(events: PurchaseEvent[], month: Date) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1).getTime();
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime();
  const purchases = events.filter((event) => event.boughtAt >= start && event.boughtAt < end);
  const groups = new Map<string, { name: string; count: number; category: string }>();
  const totals = new Map<string, number>();
  const categories = new Map<string, number>();
  const pairs = new Map<string, number>();
  const baskets = new Map<string, Set<string>>();
  const prices = new Map<string, { first: PurchaseEvent; last: PurchaseEvent }>();
  let priced = 0;
  for (const event of purchases) {
    const key = getCanonicalProductName(event.itemName);
    const product = groups.get(key) ?? { name: event.itemName, category: event.categoryId, count: 0 };
    product.count++;
    groups.set(key, product);
    const basket = baskets.get(event.shoppingListId) ?? new Set<string>();
    basket.add(product.name);
    baskets.set(event.shoppingListId, basket);
    if (event.actualCurrency && event.actualAmountMinor !== undefined) {
      const currency = event.actualCurrency;
      const category = event.categoryId + " " + currency;
      totals.set(currency, (totals.get(currency) ?? 0) + event.actualAmountMinor);
      categories.set(category, (categories.get(category) ?? 0) + event.actualAmountMinor);
      if (event.quantity > 0) {
        const priceKey = JSON.stringify([key, event.unit, currency]);
        const range = prices.get(priceKey) ?? { first: event, last: event };
        if (event.boughtAt < range.first.boughtAt) range.first = event;
        if (event.boughtAt > range.last.boughtAt) range.last = event;
        prices.set(priceKey, range);
      }
      priced++;
    }
  }
  for (const basket of baskets.values()) {
    const names = [...basket].slice(0, 40).sort();
    names.forEach((name, index) => {
      for (const other of names.slice(index + 1)) {
        const pair = name + " + " + other;
        pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
      }
    });
  }
  return {
    month: month.getFullYear() + "-" + String(month.getMonth() + 1).padStart(2, "0"),
    lists: baskets.size,
    count: purchases.length,
    priced,
    changes: [...prices.values()]
      .flatMap(({ first, last }) => {
        if (!first.actualAmountMinor || last.actualAmountMinor === undefined) return [];
        const percent = Math.round(
          100 *
            (last.actualAmountMinor / last.quantity / (first.actualAmountMinor / first.quantity) - 1),
        );
        return percent
          ? [{ name: last.itemName, currency: last.actualCurrency, unit: last.unit, percent }]
          : [];
      })
      .sort((first, second) => Math.abs(second.percent) - Math.abs(first.percent))
      .slice(0, 5),
    totals: [...totals].map(([currency, amount]) => ({ currency, amount: amount / 100 })),
    categories: [...categories].map(([category, amount]) => ({ category, amount: amount / 100 })),
    frequent: [...groups.values()].sort((first, second) => second.count - first.count).slice(0, 12),
    pairs: [...pairs]
      .filter(([, count]) => count > 1)
      .sort((first, second) => second[1] - first[1])
      .slice(0, 4),
  };
}

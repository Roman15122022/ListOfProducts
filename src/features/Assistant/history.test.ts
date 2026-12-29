import { describe, expect, it } from "vitest";
import type { ProductMemory, ShoppingItem, PurchaseEvent } from "../../domain/types";
import { suggestProducts, summarizeMonth } from "./history";

const day = 86400000;
const now = new Date(2026, 11, 21, 12).getTime();
const product: ProductMemory = {
  id: "tea",
  name: "tea",
  normalizedName: "tea",
  categoryId: "drinks",
  defaultQuantity: 1,
  defaultUnit: "pack",
  buyCount: 3,
  averageIntervalDays: 7,
  lastBoughtAt: now - 7 * day,
  relatedItems: {},
};
function purchase(itemName: string, days: number): PurchaseEvent {
  return {
    id: itemName + days,
    shoppingListId: String(days),
    itemId: itemName,
    itemName,
    normalizedName: itemName,
    categoryId: "drinks",
    quantity: 1,
    unit: "pack",
    boughtAt: now - days * day,
  };
}
const listed: ShoppingItem = {
  id: "milk",
  name: "milk",
  normalizedName: "milk",
  shoppingListId: "today",
  quantity: 1,
  unit: "l",
  categoryId: "dairy",
  isBought: false,
  necessity: "required",
  createdAt: now,
  updatedAt: now,
};

describe("restocking suggestions", () => {
  it("uses the interval and skips snoozed, listed or manually stocked products", () => {
    const pantry = {
      id: "tea",
      name: "tea",
      normalizedName: "tea",
      canonicalName: "tea",
      categoryId: "drinks",
      createdAt: now,
      updatedAt: now,
    };
    expect(suggestProducts([product], [], [], [], [], now)).toMatchObject([{ name: "tea", days: 7 }]);
    expect(suggestProducts([product], [], [], [], [], now - 4 * day)).toEqual([]);
    expect(
      suggestProducts([product], [], [], [], [{ name: "tea", count: 1, until: now + day }], now),
    ).toEqual([]);
    expect(suggestProducts([product], [], [], [pantry], [], now)).toEqual([]);
    expect(suggestProducts([product], [], [{ ...listed, name: "tea" }], [], [], now)).toEqual([]);
  });
  it("only suggests repeated basket pairs for an active list", () => {
    const purchases = [
      purchase("tea", 7),
      purchase("milk", 7),
      purchase("tea", 14),
      purchase("milk", 14),
    ];
    expect(suggestProducts([product], purchases.slice(0, 3), [listed], [], [], now)).toEqual([]);
    expect(suggestProducts([product], purchases, [listed], [], [], now)).toMatchObject([
      { name: "tea", paired: true },
    ]);
  });
});
it("compares unit prices chronologically within one month and currency", () => {
  const summary = summarizeMonth(
    [
      { ...purchase("tea", 1), actualAmountMinor: 300, quantity: 2, actualCurrency: "USD" },
      { ...purchase("tea", 4), actualAmountMinor: 100, actualCurrency: "USD" },
      { ...purchase("tea", 5), actualAmountMinor: 450, actualCurrency: "EUR" },
      purchase("milk", 1),
      purchase("milk", 4),
      purchase("coffee", 30),
    ],
    new Date(now),
  );
  expect(summary).toMatchObject({
    count: 5,
    priced: 3,
    lists: 3,
    totals: [
      { currency: "USD", amount: 4 },
      { currency: "EUR", amount: 4.5 },
    ],
    changes: [{ percent: 50, unit: "pack", currency: "USD" }],
    pairs: [["milk + tea", 2]],
  });
});

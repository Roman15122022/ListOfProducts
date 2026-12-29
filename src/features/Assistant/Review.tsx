import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import { useLocalization } from "../../contexts/LocalizationContext/useLocalization";
import { shoppingUnits, type ShoppingItem } from "../../domain/types";
import { formatCurrency, formatQuantity, getUnitLabel } from "../../lib/format";
import { getProductPriceStats } from "../../pricing";
import { getCanonicalProductName, useShoppingStore } from "../../store/useShoppingStore";
import { labels } from "./labels";
import type { ChatEntry, Product } from "./model";

export type ReviewActions = {
  items: ShoppingItem[];
  target?: ShoppingItem;
  onAdd: (products: Product[]) => Promise<void>;
  onStock: (products: string) => Promise<void>;
  onReplace: (target: ShoppingItem, product: Product) => Promise<void>;
  onOpen: (screen: "list" | "pantry") => void;
};

export function Review({
  entry,
  items,
  target,
  onAdd,
  onStock,
  onReplace,
  onOpen,
}: ReviewActions & { entry: ChatEntry }) {
  const { language } = useLocalization();
  const copy = labels[language];
  const pantry = useShoppingStore((state) => state.pantryItems);
  const prices = useShoppingStore((state) => state.priceObservations);
  const settings = useShoppingStore((state) => state.settings);
  const listed = new Set(
    items.filter((item) => !item.isBought).map((item) => getCanonicalProductName(item.name)),
  );
  const home = new Set(pantry.map((item) => item.canonicalName));
  const stock = entry.task === "fridge";
  const swap = entry.task === "swap";
  const replacing = swap && target;
  const [rows, setRows] = useState(() => {
    const seen = new Set<string>();
    return entry.answer.products.map((product) => {
      const key = getCanonicalProductName(product.name);
      const checked = !swap && !home.has(key) && (stock || !listed.has(key)) && !seen.has(key);
      seen.add(key);
      return { ...product, checked, amount: String(product.quantity) };
    });
  });
  const [editing, setEditing] = useState<number>();
  const [status, setStatus] = useState<"pending" | "done" | "failed" | null>(null);
  const blocked = (name: string) => (stock ? home : listed).has(getCanonicalProductName(name));
  const selected = rows
    .filter((row) => row.checked && !blocked(row.name))
    .map((row) => ({
      name: row.name.trim(),
      quantity: Number(row.amount.replace(",", ".")),
      unit: row.unit,
      note: row.note,
    }));
  const valid =
    selected.length > 0 &&
    selected.every(
      (product) =>
        getCanonicalProductName(product.name) &&
        Number.isFinite(product.quantity) &&
        product.quantity > 0 &&
        product.quantity <= 100000,
    );
  const estimates =
    settings.showPrices && valid && !stock
      ? selected.flatMap((product) => {
          const stats = getProductPriceStats(
            { ...product, normalizedName: product.name },
            prices,
            settings.currency,
          );
          return stats ? [stats.lastAmountMinor] : [];
        })
      : [];
  const change = (index: number, values: Partial<(typeof rows)[number]>) => {
    setRows((current) =>
      current.map((row, position) => {
        if (index === position) return { ...row, ...values };
        return swap && values.checked ? { ...row, checked: false } : row;
      }),
    );
  };
  const apply = async () => {
    if (!valid || status === "pending") return;
    setStatus("pending");
    try {
      if (stock) await onStock(selected.map((product) => product.name).join("\n"));
      else if (replacing) await onReplace(target, selected[0]);
      else await onAdd(selected);
      setStatus("done");
    } catch {
      setStatus("failed");
    }
  };
  if (!rows.length) return null;
  if (status === "done")
    return (
      <button className="button button-secondary" onClick={() => onOpen(stock ? "pantry" : "list")}>
        <Check size={18} />
        {copy.done} · {stock ? copy.openPantry : copy.open}
      </button>
    );
  const action = stock ? copy.stock : replacing ? copy.replace : copy.add;
  const allSelected = rows.every((row) => row.checked || blocked(row.name));
  return (
    <section className="assistant-review">
      <header>
        <h3>{copy.review}</h3>
        {!swap && (
          <button
            className="button-quiet"
            onClick={() => setRows(rows.map((row) => ({ ...row, checked: !allSelected })))}
          >
            {allSelected ? copy.clearAll : copy.selectAll}
          </button>
        )}
      </header>
      {rows.map((row, index) => {
        const key = getCanonicalProductName(row.name);
        const available = home.has(key);
        const locked = blocked(row.name);
        return (
          <div className="assistant-product" key={index}>
            <label>
              <input
                type={swap ? "radio" : "checkbox"}
                checked={row.checked && !locked}
                disabled={locked}
                onChange={(event) => change(index, { checked: event.target.checked })}
              />
              <span>
                <strong>{row.name}</strong>
                {!stock && (
                  <span>
                    {" "}
                    · {row.amount} {getUnitLabel(row.unit, language)}
                  </span>
                )}
                {(locked || available) && <small>{locked && !stock ? copy.listed : copy.home}</small>}
                {row.note && <small>{row.note}</small>}
              </span>
            </label>
            <button
              className="icon-button"
              aria-label={copy.edit + " " + row.name}
              aria-expanded={editing === index}
              onClick={() => setEditing(editing === index ? undefined : index)}
            >
              <Pencil size={16} />
            </button>
            {editing === index && (
              <div className="assistant-edit">
                <input
                  className="field-input"
                  aria-label={copy.edit}
                  maxLength={120}
                  value={row.name}
                  onChange={(event) => change(index, { name: event.target.value })}
                />
                {!stock && (
                  <>
                    <input
                      className="field-input"
                      inputMode="decimal"
                      aria-label={copy.amount}
                      value={row.amount}
                      onChange={(event) => change(index, { amount: event.target.value })}
                    />
                    <select
                      className="field-select"
                      value={row.unit}
                      aria-label={copy.unit}
                      onChange={(event) =>
                        change(index, { unit: event.target.value as Product["unit"] })
                      }
                    >
                      {shoppingUnits.map((unit) => (
                        <option key={unit} value={unit}>
                          {getUnitLabel(unit, language)}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
      {replacing && (
        <p>
          {target.name} · {formatQuantity(target.quantity, target.unit, language)} →{" "}
          {selected[0]?.name ?? "…"}
        </p>
      )}
      {estimates.length > 0 && (
        <p>
          {copy.estimate} ·{" "}
          {formatCurrency(
            estimates.reduce((sum, amount) => sum + amount, 0) / 100,
            settings.currency,
            language,
          )}{" "}
          ({estimates.length}/{selected.length})
        </p>
      )}
      {status === "failed" && <p role="alert">{replacing ? copy.updated : copy.storage}</p>}
      <button
        className="button button-primary"
        disabled={!valid || status === "pending"}
        onClick={() => void apply()}
      >
        {status === "pending" ? copy.wait : action + " · " + selected.length}
      </button>
    </section>
  );
}

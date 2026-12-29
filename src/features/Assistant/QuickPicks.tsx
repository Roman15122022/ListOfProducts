import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { useLocalization } from "../../contexts/LocalizationContext/useLocalization";
import { shoppingDatabase } from "../../db/database";
import type { ShoppingItem, ShoppingItemInput } from "../../domain/types";
import { getProductPriceStats } from "../../pricing";
import { formatCurrency, formatQuantity } from "../../lib/format";
import { getCanonicalProductName, useShoppingStore } from "../../store/useShoppingStore";
import { suggestProducts, type Dismissal } from "./history";

export function QuickPicks({
  items,
  onAdd,
}: {
  items: ShoppingItem[];
  onAdd: (products: ShoppingItemInput[]) => Promise<void>;
}) {
  const { language } = useLocalization();
  const ukrainian = language === "uk";
  const prices = useShoppingStore((state) => state.priceObservations);
  const settings = useShoppingStore((state) => state.settings);
  const memory = useShoppingStore((state) => state.productMemory);
  const events = useShoppingStore((state) => state.purchaseEvents);
  const pantry = useShoppingStore((state) => state.pantryItems);
  const [dismissed, setDismissed] = useState<Dismissal[]>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void shoppingDatabase.dismissals
      .toArray()
      .then(setDismissed)
      .catch(() => setFailed(true));
  }, []);
  const picks = useMemo(
    () => (dismissed ? suggestProducts(memory, events, items, pantry, dismissed, Date.now()) : []),
    [memory, events, items, pantry, dismissed],
  );

  const dismiss = async (product: string) => {
    const name = getCanonicalProductName(product);
    const count = (dismissed?.find((entry) => entry.name === name)?.count ?? 0) + 1;
    const entry = { name, count, until: Date.now() + Math.min(30, 3 * count) * 86400000 };
    try {
      await shoppingDatabase.dismissals.put(entry);
      setDismissed((current) => [...(current ?? []).filter((item) => item.name !== name), entry]);
    } catch {
      setFailed(true);
    }
  };
  const add = async (products: ShoppingItemInput[]) => {
    setBusy(true);
    try {
      await onAdd(products);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  if (failed)
    return (
      <p role="alert">{ukrainian ? "Не вдалося оновити підказки" : "Could not update suggestions"}</p>
    );
  if (!picks.length) return null;
  const estimates = settings.showPrices
    ? picks.map((product) =>
        getProductPriceStats({ ...product, normalizedName: product.name }, prices, settings.currency),
      )
    : [];
  const total =
    estimates.length && estimates.every(Boolean)
      ? estimates.reduce((sum, stats) => sum + (stats?.lastAmountMinor ?? 0), 0)
      : undefined;
  return (
    <section className="panel quick-picks">
      <header>
        <h2>
          {picks[0].paired
            ? ukrainian
              ? "Часто купуєте разом"
              : "Often bought together"
            : ukrainian
              ? "Час поповнити запаси?"
              : "Time to restock?"}
        </h2>
        {picks.length > 1 && (
          <button className="small-button" disabled={busy} onClick={() => void add(picks)}>
            {ukrainian ? "Додати всі" : "Add all"}
          </button>
        )}
      </header>
      {total !== undefined && (
        <small>≈ {formatCurrency(total / 100, settings.currency, language)}</small>
      )}
      {picks.map((product) => (
        <div key={product.name}>
          <button disabled={busy} onClick={() => void add([product])}>
            <Plus size={18} />
            <span>
              {product.name} · {formatQuantity(product.quantity, product.unit, language)}
              <small>
                {ukrainian
                  ? `Купували ${product.days} дн. тому · зазвичай кожні ${product.interval} дн.`
                  : `Bought ${product.days}d ago · usually every ${product.interval}d`}
              </small>
            </span>
          </button>
          <button
            aria-label={(ukrainian ? "Відкласти " : "Snooze ") + product.name}
            onClick={() => void dismiss(product.name)}
          >
            <X size={17} />
          </button>
        </div>
      ))}
    </section>
  );
}

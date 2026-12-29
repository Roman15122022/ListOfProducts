import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Apple,
  ArchiveRestore,
  Beef,
  Carrot,
  Check,
  ClipboardList,
  Coffee,
  Cookie,
  Copy,
  Egg,
  Fish,
  Heart,
  Mic,
  Milk,
  Square,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Snowflake,
  SprayCan,
  Ellipsis,
  Trash2,
  Utensils,
  Wallet,
  Wheat,
  type LucideIcon,
} from "lucide-react";

import { useLocalization } from "../../contexts/LocalizationContext/useLocalization";
import type {
  ShoppingCategory,
  ShoppingItem,
  ShoppingItemInput,
  ShoppingListMeta,
  PriceObservation,
  ShoppingSettings,
} from "../../domain/types";
import { formatQuantity, getLocaleForLanguage } from "../../lib/format";
import { isIosDevice } from "../../lib/isIosDevice";
import {
  getProductPriceStats,
  groupPriceObservationsByProduct,
  type BudgetStatus,
  type BudgetSummary,
} from "../../pricing";
import {
  formatMinorCurrency,
  formatMinorRange,
  getPriceReferenceUnit,
  groupItems,
  runAsyncAction,
} from "../../utils/shopping";

import { QuickPicks } from "../Assistant/QuickPicks";
import { useVoiceInput } from "./useVoiceInput";
import { appendVoiceInput, prepareKeyboardDraft } from "./voiceInput";

const categoryIcons: Record<string, LucideIcon> = {
  vegetables: Carrot,
  fruits: Apple,
  dairy: Milk,
  eggs: Egg,
  meat: Beef,
  fish: Fish,
  grains: Wheat,
  pasta: Utensils,
  bread: Wheat,
  drinks: Coffee,
  sweets: Cookie,
  frozen: Snowflake,
  canned: Package,
  household: SprayCan,
  hygiene: Heart,
  other: Package,
};

const getCategoryIcon = (categoryId: string): LucideIcon =>
  categoryIcons[categoryId] ?? Package;

export const ShoppingListScreen = ({
  items,
  categories,
  settings,
  listMeta,
  priceObservations,
  budgetSummary,
  onAddText,
  onAddPicks,
  onAssistant,
  onToggleItem,
  onClearBought,
  onClearList,
  onCopyList,
  onOpenShoppingMode,
  onOpenCategory,
  onOpenBudget,
  onReviewBudget,
}: {
  items: ShoppingItem[];
  categories: ShoppingCategory[];
  settings: ShoppingSettings;
  listMeta?: ShoppingListMeta;
  priceObservations: PriceObservation[];
  budgetSummary: BudgetSummary | null;
  onAddPicks: (products: ShoppingItemInput[]) => Promise<void>;
  onAssistant: () => void;
  onAddText: (input: string) => Promise<void>;
  onToggleItem: (itemId: string) => Promise<unknown>;
  onClearBought: () => void;
  onClearList: () => void;
  onCopyList: () => Promise<void>;
  onOpenShoppingMode: () => void;
  onOpenCategory: (item: ShoppingItem) => void;
  onOpenBudget: () => void;
  onReviewBudget: () => void;
}) => {
  const { copy, language } = useLocalization();
  const [actionsOpen, setActionsOpen] = useState(false);
  const runListAction = (action: () => void) => {
    setActionsOpen(false);
    action();
  };
  const boughtItemsCount = items.filter((item) => item.isBought).length;
  const activeItems = settings.hideBoughtItems
    ? items.filter((item) => !item.isBought)
    : items;
  const groupedItems = groupItems(
    activeItems,
    settings.groupByCategory,
    language,
    categories,
  );
  const priceObservationsByProduct = useMemo(
    () => groupPriceObservationsByProduct(priceObservations),
    [priceObservations],
  );
  const progress = items.length > 0 ? Math.round((boughtItemsCount / items.length) * 100) : 0;
  const arePurchasedItemsHidden =
    settings.hideBoughtItems && items.length > 0 && boughtItemsCount === items.length;

  return (
    <div className="list-screen">
      <section className="overview-panel panel">
        <div className="page-title-row">
          <h1 className="page-title">{copy.list.title}</h1>
          {items.length > 0 && (
            <button
              className="icon-button"
              type="button"
              aria-label={copy.list.actions}
              aria-expanded={actionsOpen}
              onClick={() => setActionsOpen(!actionsOpen)}
            >
              <Ellipsis size={21} />
            </button>
          )}
        </div>
        {actionsOpen && items.length > 0 && (
          <div className="list-actions">
            <button type="button" onClick={() => runListAction(() => runAsyncAction(onCopyList()))}>
              <Copy size={18} />
              {copy.list.copyList}
            </button>
            {listMeta && listMeta.budgetAmountMinor === undefined && (
              <button type="button" onClick={() => runListAction(onOpenBudget)}>
                <Wallet size={18} />
                {copy.budget.addBudget}
              </button>
            )}
            {boughtItemsCount > 0 && (
              <button type="button" onClick={() => runListAction(onClearBought)}>
                <ArchiveRestore size={18} />
                {copy.list.clearPurchased}
              </button>
            )}
            <button className="clear-list" type="button" onClick={() => runListAction(onClearList)}>
              <Trash2 size={18} />
              {copy.list.clearList}
            </button>
          </div>
        )}
        {items.length > 0 && (
          <>
            <div className="progress-block">
              <div className="progress-label-row">
                <span>{copy.list.done}</span>
                <span className="progress-value">
                  {copy.list.progress(boughtItemsCount, items.length)}
                </span>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-label={copy.list.progressAria(progress)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div className="progress-fill" style={{ transform: `scaleX(${progress / 100})` }} />
              </div>
            </div>
            {listMeta?.budgetAmountMinor !== undefined && budgetSummary && (
              <BudgetSummaryBar
                meta={listMeta}
                summary={budgetSummary}
                onEdit={onOpenBudget}
                onReview={onReviewBudget}
              />
            )}
            <button
              className="button button-primary shopping-start"
              type="button"
              onClick={onOpenShoppingMode}
            >
              <ShoppingBasket size={19} />
              {copy.app.shoppingMode}
            </button>
          </>
        )}
      </section>
      <AddItemBar onAddText={onAddText} />
      {settings.enableAiSuggestions && <QuickPicks items={items} onAdd={onAddPicks} />}
      <section className="section-panel panel">
        {activeItems.length === 0 ? (
          arePurchasedItemsHidden ? (
            <PurchasedListState />
          ) : (
            <EmptyList onAssistant={onAssistant} />
          )
        ) : (
          groupedItems.map((group) => (
            <CategorySection
              key={group.category.id}
              category={group.category}
              items={group.items}
              listMeta={listMeta}
              priceObservationsByProduct={priceObservationsByProduct}
              onToggleItem={onToggleItem}
              onOpenCategory={onOpenCategory}
            />
          ))
        )}
      </section>
    </div>
  );
};

const PurchasedListState = () => {
  const { copy } = useLocalization();

  return (
    <div className="empty-state">
      <div className="empty-state-inner">
        <div className="empty-icon">
          <Check size={28} />
        </div>
        <h2>{copy.list.allPurchasedTitle}</h2>
        <p>{copy.list.allPurchasedDescription}</p>
      </div>
    </div>
  );
};

export const BudgetSummaryBar = ({
  meta,
  summary,
  onEdit,
  onReview,
  compact = false,
  allowReview = true,
}: {
  meta: ShoppingListMeta;
  summary: BudgetSummary;
  onEdit?: () => void;
  onReview: () => void;
  compact?: boolean;
  allowReview?: boolean;
}) => {
  const { copy, language } = useLocalization();
  const statusCopy: Record<BudgetStatus, string> = {
    within: copy.budget.within,
    risk: copy.budget.risk,
    over: copy.budget.over,
    partial: copy.budget.partial,
    unavailable: copy.budget.partial,
  };
  const shouldReview =
    allowReview && (summary.status === "risk" || summary.status === "over");
  const statusClass =
    summary.status === "over"
      ? "is-over"
      : summary.status === "risk"
        ? "is-risk"
        : "";

  return (
    <div className={`budget-summary ${statusClass} ${compact ? "compact" : ""} ${summary.pricedCount === 0 ? "no-estimate" : ""}`}>
      <div className="budget-summary-head">
        <strong>{copy.budget.budget}</strong>
        <span className="budget-status">
          {summary.pricedCount === 0 ? copy.budget.noPrices : statusCopy[summary.status]}
        </span>
      </div>
      <div className="budget-values">
        {summary.pricedCount > 0 && (
          <div className="budget-value">
            <span>{copy.budget.expected}</span>
            <strong>
              {formatMinorRange(
                summary.lowAmountMinor,
                summary.highAmountMinor,
                summary.currency,
                language,
              )}
            </strong>
          </div>
        )}
        <div className="budget-value">
          <span>{copy.budget.budget}</span>
          <strong>
            {formatMinorCurrency(meta.budgetAmountMinor ?? 0, meta.currency, language)}
          </strong>
        </div>
      </div>
      <div className="budget-summary-meta">
        <span>{copy.budget.coverage(summary.pricedCount, summary.totalCount)}</span>
        <div className="budget-summary-actions">
          {onEdit && (
            <button
              className="small-button"
              type="button"
              aria-label={copy.budget.editBudget}
              title={copy.budget.editBudget}
              onClick={onEdit}
            >
              <Pencil size={14} />
            </button>
          )}
          {shouldReview && (
            <button className="small-button" type="button" onClick={onReview}>
              <AlertTriangle size={14} />
              {copy.budget.review}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const EmptyList = ({ onAssistant }: { onAssistant: () => void }) => {
  const { copy, language } = useLocalization();

  return (
    <div className="empty-state">
      <div className="empty-state-inner">
        <div className="empty-icon">
          <ClipboardList size={28} />
        </div>
        <h2>{copy.list.emptyTitle}</h2>
        <p>{copy.list.emptyDescription}</p>
        <button className="button button-secondary" onClick={onAssistant}>
          {language === "uk" ? "Скласти список з AI" : "Plan with AI"}
        </button>
      </div>
    </div>
  );
};

export const AddItemBar = ({
  onAddText,
}: {
  onAddText: (input: string) => Promise<void>;
}) => {
  const { copy, language } = useLocalization();
  const [input, setInput] = useState("");
  const [isAdding, setAdding] = useState(false);

  const inputReference = useRef<HTMLInputElement>(null);
  const [keyboardDraft, setKeyboardDraft] = useState<string | null>(null);
  const inputLocale = getLocaleForLanguage(language);
  const voice = useVoiceInput((products) => {
    setInput((currentInput) => appendVoiceInput(currentInput, products));
  });
  const preferKeyboard = isIosDevice() && !voice.listening && voice.status !== "retryRussian";
  const startLabel = preferKeyboard ? copy.list.voice.keyboard : copy.list.voice.start;
  const voiceLabel = voice.listening ? copy.list.voice.stop : startLabel;
  const showKeyboardHint = keyboardDraft === input && !voice.status;

  const startDirectDictation = () => {
    inputReference.current?.blur();
    setKeyboardDraft(null);
    voice.toggle(inputLocale);
  };

  const handleMicrophone = () => {
    if (!preferKeyboard) {
      startDirectDictation();
      return;
    }
    voice.clearError();
    const draft = prepareKeyboardDraft(input, keyboardDraft);
    setInput(draft);
    setKeyboardDraft(draft);
    inputReference.current?.focus();
    inputReference.current?.setSelectionRange(input.length, input.length);
  };

  const submit = async () => {
    if (!input.trim() || isAdding || voice.listening) {
      return;
    }

    setAdding(true);

    try {
      await onAddText(prepareKeyboardDraft(input, keyboardDraft));
      setKeyboardDraft(null);
      setInput("");
      voice.clearError();
    } catch {
      return;
    } finally {
      setAdding(false);
    }
  };

  return (
    <form
      className="add-bar"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="add-input-wrap">
        {voice.supported || preferKeyboard ? (
          <button
            className="voice-button"
            type="button"
            aria-label={voiceLabel}
            title={voiceLabel}
            aria-pressed={voice.listening}
            disabled={isAdding}
            onClick={handleMicrophone}
          >
            {voice.listening ? <Square size={18} fill="currentColor" /> : <Mic size={21} />}
          </button>
        ) : (
          <ShoppingBasket size={19} aria-hidden="true" />
        )}
        <input
          ref={inputReference}
          className="add-input"
          lang={inputLocale}
          value={input}
          onChange={(event) => {
            voice.clearError();
            setInput(event.target.value);
          }}
          placeholder={copy.list.addItems}
          aria-label={copy.list.addItems}
          autoComplete="off"
        />
      </div>
      <button
        className="add-submit"
        type="submit"
        aria-label={copy.list.addItems}
        disabled={!input.trim() || isAdding || voice.listening}
      >
        {isAdding ? <RefreshCw size={20} className="spin" /> : <Plus size={23} />}
      </button>
      <div className="voice-feedback">
        <span className="voice-status" role="status">
          {voice.status && copy.list.voice[voice.status]}
          {showKeyboardHint && copy.list.voice.keyboardHint}
        </span>
        {showKeyboardHint && voice.supported && (
          <button
            className="small-button voice-direct"
            type="button"
            disabled={isAdding}
            onClick={startDirectDictation}
          >
            {copy.list.voice.direct}
          </button>
        )}
      </div>
    </form>
  );
};

export const CategorySection = ({
  category,
  items,
  listMeta,
  priceObservationsByProduct,
  onToggleItem,
  onOpenCategory,
  isShoppingMode = false,
}: {
  category: ShoppingCategory;
  items: ShoppingItem[];
  listMeta?: ShoppingListMeta;
  priceObservationsByProduct: ReadonlyMap<string, PriceObservation[]>;
  onToggleItem: (itemId: string) => Promise<unknown>;
  onOpenCategory: (item: ShoppingItem) => void;
  isShoppingMode?: boolean;
}) => {
  const Icon = getCategoryIcon(category.id);

  return (
    <section className="category-section">
      <div className="category-heading">
        <div className="category-name">
          <span className="category-icon" data-category={category.id}>
            <Icon size={15} />
          </span>
          {category.name}
        </div>
        <span className="category-count">{items.length}</span>
      </div>
      <div className="items-stack">
        {items.map((item) => (
          <ShoppingItemRow
            key={item.id}
            item={item}
            listMeta={listMeta}
            priceObservations={
              priceObservationsByProduct.get(item.normalizedName) ?? []
            }
            isShoppingMode={isShoppingMode}
            onToggleItem={onToggleItem}
            onOpenCategory={onOpenCategory}
          />
        ))}
      </div>
    </section>
  );
};

export const ShoppingItemRow = ({
  item,
  listMeta,
  priceObservations,
  isShoppingMode,
  onToggleItem,
  onOpenCategory,
}: {
  item: ShoppingItem;
  listMeta?: ShoppingListMeta;
  priceObservations: PriceObservation[];
  isShoppingMode: boolean;
  onToggleItem: (itemId: string) => Promise<unknown>;
  onOpenCategory: (item: ShoppingItem) => void;
}) => {
  const { copy, language } = useLocalization();
  const priceStats = listMeta
    ? getProductPriceStats(
        {
          normalizedName: item.normalizedName,
          quantity: 1,
          unit: getPriceReferenceUnit(item.unit),
        },
        priceObservations,
        listMeta.currency,
        listMeta.countryCode,
      )
    : null;

  return (
    <article
      className={`item-row ${item.isBought ? "is-bought" : ""} ${isShoppingMode ? "shop-item" : ""}`}
    >
      <button
        className="item-toggle-area"
        type="button"
        aria-label={
          item.isBought ? copy.list.moveBack(item.name) : copy.list.markPurchased(item.name)
        }
        aria-pressed={item.isBought}
        onClick={() => runAsyncAction(onToggleItem(item.id))}
      >
        <span
          className={`item-checkbox ${item.isBought ? "is-checked" : ""}`}
          aria-hidden="true"
        >
          <Check size={isShoppingMode ? 24 : 20} strokeWidth={3} />
        </span>
        <span className="item-copy">
          <span className="item-name">{item.name}</span>
          <span className="item-meta">
            {formatQuantity(item.quantity, item.unit, language)}
          </span>
          {priceStats && (
            <span className="item-price">
              {formatMinorCurrency(priceStats.lastAmountMinor, listMeta?.currency ?? "UAH", language)} /{" "}
              {formatQuantity(
                priceStats.referenceQuantity,
                priceStats.referenceUnit,
                language,
              )}
            </span>
          )}
        </span>
      </button>
      <button
        className="item-category-button"
        type="button"
        aria-label={copy.list.editItem(item.name)}
        title={copy.list.editItem(item.name)}
        onClick={() => onOpenCategory(item)}
      >
        <Pencil size={isShoppingMode ? 19 : 17} />
      </button>
    </article>
  );
};

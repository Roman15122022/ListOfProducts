import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocalization } from "../../contexts/LocalizationContext/useLocalization";
import { getLocaleForLanguage, getUnitLabel } from "../../lib/format";
import { labels } from "./labels";
import type { summarizeMonth } from "./history";

export function Insights({
  summary,
  month,
  onChange,
}: {
  summary: ReturnType<typeof summarizeMonth>;
  month: Date;
  onChange: (month: Date) => void;
}) {
  const { language } = useLocalization();
  const copy = labels[language];
  const locale = getLocaleForLanguage(language);
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  return (
    <section className="panel assistant-insights">
      <header>
        <button
          className="icon-button"
          aria-label={copy.previous}
          onClick={() => onChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        >
          <ChevronLeft size={18} />
        </button>
        <h2>{month.toLocaleDateString(locale, { month: "long", year: "numeric" })}</h2>
        <button
          className="icon-button"
          aria-label={copy.next}
          disabled={next > new Date()}
          onClick={() => onChange(next)}
        >
          <ChevronRight size={18} />
        </button>
      </header>
      {!summary.count ? (
        <p>{copy.empty}</p>
      ) : (
        <>
          <div className="assistant-figures">
            <span>
              {copy.trips}
              <strong>{summary.lists}</strong>
            </span>
            <span>
              {copy.products}
              <strong>{summary.count}</strong>
            </span>
            <span>
              {copy.prices}
              <strong>{summary.priced}</strong>
            </span>
          </div>
          {summary.totals.length > 0 && (
            <p>
              {copy.total} ·{" "}
              {summary.totals
                .map((total) =>
                  new Intl.NumberFormat(locale, { style: "currency", currency: total.currency }).format(
                    total.amount,
                  ),
                )
                .join(" · ")}
            </p>
          )}
          <h3>{copy.frequent}</h3>
          {summary.frequent.slice(0, 5).map((product) => (
            <div className="assistant-rank" key={product.name}>
              <span>{product.name}</span>
              <meter
                min={0}
                max={summary.frequent[0].count}
                value={product.count}
                aria-label={product.name}
              />
              <b>{product.count}</b>
            </div>
          ))}
          {summary.changes.length > 0 && (
            <>
              <h3>{copy.changes}</h3>
              {summary.changes.map((change) => (
                <p key={change.name + change.unit + change.currency}>
                  {change.name} · {change.currency}/{getUnitLabel(change.unit, language)} ·{" "}
                  {change.percent > 0 ? "+" : ""}
                  {change.percent}%
                </p>
              ))}
            </>
          )}
          {summary.pairs.length > 0 && (
            <>
              <h3>{copy.pairs}</h3>
              {summary.pairs.map(([pair, count]) => (
                <p key={pair}>
                  {pair} · {count}
                </p>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}

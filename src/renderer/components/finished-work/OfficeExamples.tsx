import { useState } from "react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";
import cover from "./samples/april-order-1.webp";
import breakdown from "./samples/april-order-2.webp";
import action from "./samples/april-order-3.webp";
import handover from "./samples/door-team-1.webp";
import transcript from "./samples/door-team.txt?raw";

const slides = [
  {
    image: cover,
    alt: "Maré Studio. Keep the April order on hold. Set a €12 limit for delivery. The supplier’s hold ends Friday.",
  },
  {
    image: breakdown,
    alt: "Four linen rolls at €36 cost €144. Three boxes of buttons at €28 cost €84. Goods total €228. The €240 budget includes delivery, leaving €12. An €18 quote would put the order €6 over budget.",
  },
  {
    image: action,
    alt: "Ask for a delivery quote by Thursday. Get the full price in writing. The director can confirm if delivery is at most €12 and the total at most €240. If the quote is higher or late, ask for a cheaper option or more time. If neither comes through by Friday, let the hold expire.",
  },
];

export function Presentation() {
  const [page, setPage] = useState(0);
  const { t } = useI18n();
  return (
    <div className="fw-slides">
      <img src={slides[page].image} alt={slides[page].alt} />
      <div className="fw-pagination">
        <button
          type="button"
          aria-label={t("zl15.fw.previousSlide", "Previous slide")}
          onClick={() => setPage((page + slides.length - 1) % slides.length)}
        >
          <CaretLeftIcon size={16} aria-hidden="true" />
        </button>
        <span aria-live="polite" aria-atomic="true">
          {page + 1} / {slides.length}
          <span className="fw-sr">{slides[page].alt}</span>
        </span>
        <button
          type="button"
          aria-label={t("zl15.fw.nextSlide", "Next slide")}
          onClick={() => setPage((page + 1) % slides.length)}
        >
          <CaretRightIcon size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function Document() {
  const [text, setText] = useState(false);
  const { t } = useI18n();
  return (
    <div className="fw-document">
      <button type="button" aria-pressed={text} onClick={() => setText(!text)}>
        {t("zl15.fw.textView", "Text view")}
      </button>
      {text ? (
        <p>{transcript}</p>
      ) : (
        <img src={handover} alt="Door team handover. Select Text view for the full text." />
      )}
    </div>
  );
}

const sales: [string, number, number][] = [
  ["Linen", 12860, 16620],
  ["Ceramics", 9340, 9510],
  ["Glass", 6820, 6080],
];

const euros = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const delta = new Intl.NumberFormat("en-IE", { signDisplay: "exceptZero" });

export function Spreadsheet() {
  const [includeLinen, setIncludeLinen] = useState(true);
  const { t } = useI18n();
  const rows = includeLinen ? sales : sales.slice(1);
  const march = rows.reduce((total, [, value]) => total + value, 0);
  const april = rows.reduce((total, [, , value]) => total + value, 0);
  const change = april - march;
  return (
    <section className="fw-sheet" aria-label={t("zl15.fw.salesComparison", "Sales comparison")}>
      <p className="fw-kicker">Maré Studio · April sales</p>
      <h4 aria-live="polite">
        {includeLinen
          ? t("zl15.fw.overallSales", "Overall, sales ")
          : t("zl15.fw.withoutLinenSales", "Without linen, sales ")}
        {change > 0 ? t("zl15.fw.salesRose", "rose ") : t("zl15.fw.salesFell", "fell ")}
        {((Math.abs(change) / march) * 100).toFixed(1)}%
      </h4>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("zl15.fw.line", "Line")}</th>
            <th scope="col">{t("zl15.fw.march", "March")}</th>
            <th scope="col">{t("zl15.fw.april", "April")}</th>
            <th scope="col">{t("zl15.fw.change", "Change")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([line, before, after]) => (
            <tr key={line}>
              <th scope="row">{line}</th>
              <td>{euros.format(before)}</td>
              <td>{euros.format(after)}</td>
              <td>{delta.format(after - before)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t("zl15.fw.total", "Total")}</th>
            <td>{euros.format(march)}</td>
            <td>{euros.format(april)}</td>
            <td>{delta.format(change)}</td>
          </tr>
        </tfoot>
      </table>
      <label>
        <input
          type="checkbox"
          checked={includeLinen}
          onChange={(event) => setIncludeLinen(event.target.checked)}
        />
        {t("zl15.fw.includeLinen", "Include linen")}
      </label>
      <p>{t("zl15.fw.changeNote", "Change in euros · Percentage based on March sales.")}</p>
    </section>
  );
}

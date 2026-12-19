import { useId, useState } from "react";
import { ArrowClockwiseIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";
import { splitBill } from "./samples/split-bill";
import { recordNight, type Report } from "./samples/door-log";

const euros = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

export function Software() {
  const [amount, setAmount] = useState("128.05");
  const { t } = useI18n();
  const [people, setPeople] = useState(3);
  const id = useId();
  const result = splitBill(amount, people);
  const error = result.error;

  return (
    <section className="fw-bill" aria-label={t("zl15.fw.billCalculator", "Bill calculator")}>
      <h4>{t("zl15.fw.splitBill", "Split the bill")}</h4>
      <div className="fw-fields">
        <label>
          {t("zl15.fw.billInEuros", "Bill in euros")}
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? id : undefined}
          />
        </label>
        <label>
          {t("zl15.fw.people", "People")}
          <select value={people} onChange={(event) => setPeople(Number(event.target.value))}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
        </label>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {error ? (
          <p className="fw-error" id={id}>
            {error}
          </p>
        ) : (
          <>
            <dl>
              {result.shares.map((share, seat) => (
                <div key={seat}>
                  <dt>{t("zl15.fw.seat", "Seat {n}", { n: seat + 1 })}</dt>
                  <dd>{money(share)}</dd>
                </div>
              ))}
              <div>
                <dt>{t("zl15.fw.total", "Total")}</dt>
                <dd>{money(result.shares.reduce((total, share) => total + share, 0))}</dd>
              </div>
            </dl>
            <p>
              {result.extra === 0
                ? t("zl15.fw.exactSplit", "An exact split.")
                : result.extra === 1
                  ? t("zl15.fw.firstSeatExtraCent", "The first seat takes the extra cent.")
                  : t("zl15.fw.nSeatsExtraCent", "The first {n} seats each take one extra cent.", {
                      n: result.extra,
                    })}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

const friday = { night: "2027-04-16", first: 29, second: 34 };
const saturday = { night: "2027-04-17", first: 36, second: null };
const nightLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const complete = { ...saturday, second: 31 };
const reports: { action: string; report: Report }[] = [
  { action: "File Friday", report: friday },
  { action: "Replay Friday", report: friday },
  { action: "Check Saturday", report: saturday },
  { action: "Add the second count", report: complete },
  { action: "Replay Saturday", report: complete },
  { action: "Try a conflicting count", report: { ...complete, second: 30 } },
];
const explanations = {
  filed: "Both counts are valid. One entry filed for this night.",
  replay: "Same report received again. No change to the log.",
  waiting: "Ask the door team for the second count. Keep the entry open.",
  conflict:
    "The new report says 30, the log says 31. Keep the original and ask the door team to check.",
  invalid: "Check the date and counts. Each set can have up to 36 guests.",
};

export function Automation() {
  const [step, setStep] = useState(0);
  const { t } = useI18n();
  // Replaying the prefix uses the same pure transition as the downloaded code.
  const current = reports
    .slice(0, step + 1)
    .reduce((previous, { report }) => recordNight(previous.log, report), {
      log: new Map(),
      outcome: "replay",
    } as ReturnType<typeof recordNight>);
  const next = reports[step + 1];
  return (
    <section className="fw-log" aria-label={t("zl15.fw.doorLogDryRun", "Door log dry run")}>
      <p className="fw-kicker">
        {t("zl15.fw.localSimulationStep", "Local simulation · Step {n} of {total}", {
          n: step + 1,
          total: reports.length,
        })}
      </p>
      <h4>{t("zl15.fw.doorLog", "Door log")}</h4>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("zl15.fw.night", "Night")}</th>
            <th scope="col">{t("zl15.fw.set1", "Set 1")}</th>
            <th scope="col">{t("zl15.fw.set2", "Set 2")}</th>
            <th scope="col">{t("zl15.fw.status", "Status")}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from(current.log.values(), ({ night, first, second }) => (
            <tr key={night}>
              <th scope="row">{nightLabel.format(new Date(night))}</th>
              <td>{first ?? "—"}</td>
              <td>{second ?? "—"}</td>
              <td>
                {first === null || second === null
                  ? t("zl15.fw.waiting", "Waiting")
                  : t("zl15.fw.filed", "Filed")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div role="status" aria-atomic="true">
        <strong>{reports[step].action}</strong>
        <p>{explanations[current.outcome]}</p>
      </div>
      <div className="fw-log-actions">
        <button type="button" onClick={() => setStep(next ? step + 1 : 0)}>
          {next ? (
            <>
              {next.action}
              <ArrowRightIcon aria-hidden="true" size={16} />
            </>
          ) : (
            <>
              <ArrowClockwiseIcon aria-hidden="true" size={16} />
              {t("zl15.fw.reset", "Reset")}
            </>
          )}
        </button>
      </div>
    </section>
  );
}

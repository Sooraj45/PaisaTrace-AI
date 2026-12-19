import React, { useEffect, useRef, useState } from "react";
import {
  ArrowDownLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Landmark,
  ReceiptText,
  X,
} from "lucide-react";

export const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

// Keep the readout available to assistive technology while each column rolls.
export function Amount({ n }: { n: number }) {
  const value = n.toLocaleString("en-IN");
  return (
    <span className="amount" aria-label={"₹" + value}>
      <span aria-hidden="true" className="unit">
        ₹
      </span>
      {Array.from(value, (digit, i) =>
        /\d/.test(digit) ? (
          <span className="reel" aria-hidden="true" key={value.length - i}>
            <span
              className="digits"
              style={{
                transform: "translateY(-" + Number(digit) * 10 + "%)",
                transitionDelay: i * 28 + "ms",
              }}
            >
              {Array.from("0123456789", (x) => (
                <span key={x}>{x}</span>
              ))}
            </span>
          </span>
        ) : (
          <span aria-hidden="true" key={"s" + i}>
            {digit}
          </span>
        ),
      )}
    </span>
  );
}

export function Orb() {
  return (
    <span className="orb" aria-hidden="true">
      <span />
      <svg viewBox="0 0 40 40" fill="white">
        <path d="M19 5C21 14 24 18 33 20C24 22 21 25 19 35C17 25 14 22 5 20C14 18 17 14 19 5Z" />
        <path d="M31 2Q32 8 37 8Q32 9 31 14Q30 9 25 8Q30 7 31 2" />
      </svg>
    </span>
  );
}

export function Storefront() {
  return (
    <svg className="storefront" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="#E8E5FF" />
      <rect x="11" y="18" width="26" height="19" rx="3" fill="#8170F3" />
      <path fill="#5142BA" d="M12 20h24v6H12z" />
      <rect x="15" y="25" width="9" height="8" rx="1" fill="#C7F1FF" />
      <path stroke="white" strokeWidth="1.5" d="m16 30 4-4m-1 6 4-4" />
      <path fill="#393579" d="M27 37V26q0-1 1-1h5q1 0 1 1v11" />
      <rect x="28" y="30" rx=".65" width="1.3" height="2.5" fill="#FFD092" />
      <path
        d="M9 18L13 11H35L39 18V19A3 3 0 0 1 33 19A3 3 0 0 1 27 19A3 3 0 0 1 21 19A3 3 0 0 1 15 19A3 3 0 0 1 9 19Z"
        fill="#FF8256"
      />
      <path
        d="M15 19L18 11H22L21 19A3 3 0 0 1 15 19M27 19L26 11H30L33 19A3 3 0 0 1 27 19"
        fill="#FFF9E5"
      />
      <rect x="13" y="10" width="22" height="2.4" rx="1.2" fill="#FAAD6B" />
      <path
        stroke="#4C41AC"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M10 37H38"
      />
    </svg>
  );
}

export function Initials({
  name,
  received = false,
}: {
  name: string;
  received?: boolean;
}) {
  const words = String(name).trim().split(/\s+/);
  const letters = words
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span
      className="initials"
      data-color={(letters.charCodeAt(0) || 0) % 5}
      aria-hidden="true"
    >
      {letters}
      {received && (
        <i>
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.65"
          >
            <path d="M9 3 3 9m0-5v5h5" />
          </svg>
        </i>
      )}
    </span>
  );
}

export function CodeField({ label, name, type, options }: any) {
  const [value, setValue] = useState("");
  return (
    <label>
      {label}
      <span className="codeField">
        <input
          type={type}
          name={name}
          required
          {...options}
          maxLength={4}
          autoComplete={type === "password" ? "off" : "one-time-code"}
          value={value}
          onChange={(e) =>
            setValue(e.target.value.replace(/\D/g, "").slice(0, 4))
          }
        />
        {[0, 1, 2, 3].map((n) => (
          <span key={n} data-current={n === value.length} aria-hidden="true">
            {value[n] && (type === "password" ? "•" : value[n])}
          </span>
        ))}
      </span>
    </label>
  );
}

// Web equivalent of the touch sheet. Only the grip captures drag gestures,
// leaving native scrolling, date pickers, form selection and QR taps intact.
export function Sheet({ children, onClose, label, className = "" }: any) {
  const box = useRef<HTMLElement>(null);
  const start = useRef<number | null>(null);
  const [closing, setClosing] = useState(false);
  const close = () => {
    if (closing) return;
    if (reducedMotion()) return onClose();
    setClosing(true);
    setTimeout(onClose, 155);
  };
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const node = box.current!;
    const target = node.querySelector<HTMLElement>(
      "input:not([readonly]), select, .close",
    );
    target?.focus({ preventScroll: true });
    return () => {
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);
  function keys(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
    if (e.key !== "Tab") return;
    const focusable = Array.from(
      box.current!.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input, select, textarea, a[href], summary",
      ),
    );
    const first = focusable[0],
      last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }
  function reset() {
    start.current = null;
    if (box.current) {
      box.current.style.transition = "";
      box.current.style.transform = "";
    }
  }
  return (
    <div
      className={"veil topLayer " + className + (closing ? " closing" : "")}
      onClick={close}
      onKeyDown={keys}
    >
      <article
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="grip"
          aria-hidden="true"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = e.clientY;
          }}
          onPointerMove={(e) => {
            if (start.current === null || !box.current) return;
            box.current.style.transition = "none";
            box.current.style.transform =
              "translateY(" + Math.max(0, e.clientY - start.current) + "px)";
          }}
          onPointerUp={(e) => {
            if (start.current !== null && e.clientY - start.current > 80)
              close();
            else reset();
          }}
          onPointerCancel={reset}
        />
        <button aria-label="Close" className="close" onClick={close}>
          <X size={19} />
        </button>
        {children}
      </article>
    </div>
  );
}

export function Steps({ index, labels }: { index: number; labels: string[] }) {
  return (
    <ol className="steps">
      {labels.map((label, i) => (
        <li
          key={label}
          data-reached={index >= i}
          aria-current={i === index ? "step" : undefined}
        >
          <i>{index > i ? <Check size={14} /> : i + 1}</i>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

const accents = ["var(--accent)", "var(--teal)", "var(--orange)"];
export function paymentCount(count: number, t: (key: string) => string) {
  const label = t("Payments");
  return (
    count + " " + (count === 1 && label === "Payments" ? "Payment" : label)
  );
}

export function MixChart({ methods, volume, t, money, count }: any) {
  const [picked, choose] = useState<string | null>(null);
  const focus = methods.find((m: any) => m.name === picked);
  const total = focus?.amount ?? volume;
  const pick = (name: string) => choose(picked === name ? null : name);
  let offset = 0;
  return (
    <div className="mixChart">
      <div className="mixRing">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r="86"
            fill="none"
            stroke="var(--well)"
            strokeWidth="16"
          />
          {methods.map((m: any, i: number) => {
            const piece = volume ? (100 * m.amount) / volume : 0;
            const start = offset;
            offset += piece;
            if (piece <= 0) return null;
            return (
              <circle
                key={m.name}
                cx="100"
                cy="100"
                r="86"
                fill="none"
                pathLength={100}
                stroke={accents[i]}
                strokeWidth={picked === m.name ? 22 : 16}
                opacity={picked && m.name !== picked ? 0.32 : 1}
                transform="rotate(-90 100 100)"
                strokeDasharray={
                  Math.max(piece * 0.62, piece - (piece === 100 ? 0 : 0.8)) +
                  " 100"
                }
                strokeDashoffset={-start}
                onClick={() => pick(m.name)}
              />
            );
          })}
        </svg>
        <div key={picked || "total"}>
          {focus && <small>{t(focus.name)}</small>}
          <b>{money(total)}</b>
          <small>{paymentCount(focus?.count ?? count, t)}</small>
        </div>
      </div>
      {methods.map((m: any, i: number) => (
        <button
          type="button"
          key={m.name}
          className="methodRow"
          aria-pressed={picked === m.name}
          onClick={() => pick(m.name)}
          style={{ "--tone": accents[i] } as React.CSSProperties}
        >
          <i />
          <span>
            {t(m.name)}
            <small>{paymentCount(m.count, t)}</small>
          </span>
          <span>
            {money(m.amount)}
            <small>{m.share}%</small>
          </span>
        </button>
      ))}
    </div>
  );
}

type Translate = (key: string) => string;
type PaymentWeekProps = {
  payments: { createdAt: string; amount: number }[];
  today: string;
  selected: string;
  onSelect: (day: string) => void;
  analytics: boolean;
  money: (amount: number) => string;
  locale: string;
  t: Translate;
};

const dayMs = 86400000;
const dayTime = (day: string) => Date.parse(day + "T00:00:00Z");
const shiftDay = (day: string, delta: number) =>
  new Date(dayTime(day) + delta * dayMs).toISOString().slice(0, 10);

// Group dates in seven-day windows ending today. Selecting a different bar in
// the current window leaves all seven columns in place.
export function PaymentWeek({
  payments,
  today,
  selected,
  onSelect,
  analytics,
  money,
  locale,
  t,
}: PaymentWeekProps) {
  const weeksBack = Math.floor(
    (dayTime(today) - dayTime(selected)) / (7 * dayMs),
  );
  const weekEnd = shiftDay(today, -7 * weeksBack);
  const rows = Array.from({ length: 7 }, (_, i) => ({
    date: shiftDay(weekEnd, i - 6),
    count: 0,
    amount: 0,
  }));
  const daysByDate = new Map(rows.map((row) => [row.date, row]));
  for (const payment of payments) {
    const day = daysByDate.get(payment.createdAt);
    if (day) {
      day.amount += payment.amount;
      day.count++;
    }
  }
  const current = daysByDate.get(selected)!;
  const peak = Math.max(1, ...rows.map((row) => row.amount));
  const language = (locale === "mix" ? "en" : locale) + "-IN";
  const fmt = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, { timeZone: "UTC", ...options });
  const weekday = fmt({ weekday: "short" });
  const fullDate = fmt({
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const calendarDate = fmt({
    day: "numeric",
    month: "short",
    year: selected.slice(0, 4) !== today.slice(0, 4) ? "numeric" : undefined,
  });
  const dayLabel =
    selected === today
      ? t("Today")
      : selected === shiftDay(today, -1)
        ? t("Yesterday")
        : weekday.format(dayTime(selected));
  const shortMoney = (amount: number) => {
    // Keep labels legible in seven narrow columns. The summary stays exact.
    if (amount < 10000) return money(Math.round(amount));
    const [scale, unit] =
      amount >= 1e7 ? [1e7, "Cr"] : amount >= 1e5 ? [1e5, "L"] : [1e3, "k"];
    const n = amount / scale;
    return "₹" + Number(n.toFixed(n >= 10 ? 0 : 1)) + unit;
  };
  return (
    <div className="paymentWeek">
      {analytics && (
        <div className="dayControls">
          <label className="datePicker">
            <CalendarDays size={17} />
            {dayLabel} · {calendarDate.format(dayTime(selected))}
            <ChevronDown size={15} />
            <input
              type="date"
              value={selected}
              max={today}
              aria-label={t("Payment date")}
              onChange={(e) => {
                const day = e.currentTarget.value;
                if (day && day <= today && e.currentTarget.validity.valid)
                  onSelect(day);
              }}
            />
          </label>
          <button
            type="button"
            aria-label={t("Previous day")}
            onClick={() => onSelect(shiftDay(selected, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label={t("Next day")}
            disabled={selected >= today}
            onClick={() => onSelect(shiftDay(selected, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
      <div className="totals" aria-live="polite" aria-atomic="true">
        <span className="paymentCount">
          <small>
            <ReceiptText size={15} />
            {!analytics && t("Today") + " · "}
            {t("Payments")}
          </small>
          <b key={current.date}>{current.count}</b>
        </span>
        <span className="paymentAmount">
          <small>
            <ArrowDownLeft size={16} />
            {t("Received")}
          </small>
          <b key={current.date}>{money(current.amount)}</b>
        </span>
      </div>
      {analytics && (
        <div className="week" role="group" aria-label={t("Weekly summary")}>
          {rows.map(({ date, amount, count }, i) => {
            const description = [
              fullDate.format(dayTime(date)),
              paymentCount(count, t),
              t("Received") + " " + money(amount),
            ].join(" · ");
            const name = weekday.format(dayTime(date));
            return (
              <button
                key={date}
                type="button"
                className="weekDay"
                aria-pressed={selected === date}
                onClick={() => onSelect(date)}
                title={description}
                aria-label={description}
                data-empty={count === 0}
                style={
                  {
                    "--height":
                      (amount ? Math.max(4, (100 * amount) / peak) : 0) + "%",
                    "--delay": i * 38 + "ms",
                  } as React.CSSProperties
                }
              >
                <span className="barPlot" aria-hidden="true">
                  <b>{shortMoney(amount)}</b>
                  <i />
                </span>
                <span className="dayName" aria-hidden="true">
                  {name}
                </span>
                <span className="dayCount" aria-hidden="true">
                  <ReceiptText size={12} />
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Only store a demo option ID. The prototype never needs real account details.
export const demoBanks = [
  { id: "hdfc", name: "HDFC Bank", last4: "2345" },
  { id: "icici", name: "ICICI Bank", last4: "6812" },
  { id: "sbi", name: "State Bank of India", last4: "9048" },
] as const;

type BankId = (typeof demoBanks)[number]["id"];
type BankPickerProps = {
  current: BankId;
  onSave: (bank: BankId) => void;
  onCancel: () => void;
  t: Translate;
};
export function BankPicker({ current, onSave, onCancel, t }: BankPickerProps) {
  const [choice, choose] = useState<BankId>(current);
  return (
    <form
      className="bankForm"
      onSubmit={(event) => {
        event.preventDefault();
        if (choice !== current) onSave(choice);
      }}
    >
      <h2>{t("Change bank account")}</h2>
      <p>{t("Choose a demo account for future deposits.")}</p>
      <div
        className="bankChoices"
        role="radiogroup"
        aria-label={t("Change bank account")}
      >
        {demoBanks.map((bank) => (
          <label key={bank.id} data-bank={bank.id} className="bankOption">
            <input
              type="radio"
              name="depositBank"
              value={bank.id}
              checked={choice === bank.id}
              onChange={() => choose(bank.id)}
            />
            <i className="bankGlyph">
              <Landmark size={21} />
            </i>
            <span>
              <b>{bank.name}</b>
              <small>
                •••• {bank.last4}
                {current === bank.id && <em>{t("Current")}</em>}
              </small>
            </span>
            <i className="bankCheck">
              {choice === bank.id && <Check size={14} strokeWidth={3} />}
            </i>
          </label>
        ))}
      </div>
      <button className="primary" type="submit" disabled={current === choice}>
        {t("Save changes")}
      </button>
      <button type="button" className="link" onClick={onCancel}>
        {t("Cancel")}
      </button>
    </form>
  );
}

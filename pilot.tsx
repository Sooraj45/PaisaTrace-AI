import React, { useState } from "react";
type Volume = { pay: number; other: number };
type Member = {
  id: string;
  label: string;
  kind: "Merchant" | "First-time user";
  start: number;
  before: Volume | null;
  after: Volume | null;
  bill: number | null;
  visits: number[];
};
export function seedPilot() {
  const rows: Member[] = [
    {
      id: "s1",
      label: "Sample grocer",
      kind: "Merchant",
      start: 1,
      before: { pay: 3000, other: 7000 },
      after: { pay: 5000, other: 5000 },
      bill: null,
      visits: [23],
    },
    {
      id: "s2",
      label: "Sample repair shop",
      kind: "Merchant",
      start: 1,
      before: { pay: 4000, other: 4000 },
      after: { pay: 4200, other: 4200 },
      bill: null,
      visits: [],
    },
    {
      id: "s3",
      label: "Sample bill payer A",
      kind: "First-time user",
      start: 1,
      before: null,
      after: null,
      bill: 3,
      visits: [26],
    },
    {
      id: "s4",
      label: "Sample bill payer B",
      kind: "First-time user",
      start: 1,
      before: null,
      after: null,
      bill: null,
      visits: [],
    },
  ];
  return { enabled: false, anchor: Date.now(), offset: 28, rows };
}
export const pilotDay = (p: ReturnType<typeof seedPilot>) =>
  1 + p.offset + Math.floor((Date.now() - p.anchor) / 86400000);
export function pilotEvent(
  d: any,
  personal: boolean,
  event: "visit" | "bill" | "receipt",
  amount = 0,
) {
  const p = d.pilot;
  if (!p.enabled) return;
  const m: Member | undefined = p.rows.find(
    (r: Member) => r.id === (personal ? "active-user" : "active-shop"),
  );
  if (!m) return;
  const age = pilotDay(p) - m.start + 1;
  if (event === "visit" && !m.visits.includes(age)) m.visits.push(age);
  if (event === "bill" && personal && m.bill === null) m.bill = age;
  if (event === "receipt" && !personal && age >= 22 && age <= 28) {
    m.after ||= { pay: 0, other: 0 };
    m.after.pay += amount;
  }
}
export function pilotFigures(p: ReturnType<typeof seedPilot>) {
  const rows: Member[] = p.rows,
    day = pilotDay(p),
    mature = rows.filter((m) => day - m.start + 1 >= 29);
  const returned = (m: Member) => m.visits.some((v) => v >= 22 && v <= 28);
  const paired = mature.filter(
    (m) =>
      m.kind === "Merchant" &&
      m.before &&
      m.after &&
      m.before.pay + m.before.other > 0 &&
      m.after.pay + m.after.other > 0,
  );
  const users = rows.filter((m) => m.kind === "First-time user");
  const pct = (a: number, b: number) =>
    b ? ((100 * a) / b).toFixed(1) + "%" : "Pending";
  const volume = (k: "before" | "after") =>
    paired.reduce(
      (a, m) => ({ pay: a.pay + m[k]!.pay, other: a.other + m[k]!.other }),
      { pay: 0, other: 0 },
    );
  const before = volume("before"),
    after = volume("after"),
    total = (v: Volume) => v.pay + v.other;
  const change = (p1: Volume, p2: Volume) =>
    total(p1) && total(p2)
      ? (100 * (p2.pay / total(p2) - p1.pay / total(p1))).toFixed(1) +
        " percentage points"
      : "Pending";
  return { rows, day, mature, returned, paired, users, pct, before, after, total, change };
}
export function Pilot({ pilot: p, write }: any) {
  const [message, setMessage] = useState("");
  const { rows, day, mature, returned, paired, users, pct, before, after, total, change } = pilotFigures(p);
  const enroll = (personal: boolean) =>
    write("Enroll pilot persona", (d: any) => {
      const id = personal ? "active-user" : "active-shop";
      if (!d.pilot.rows.some((r: Member) => r.id === id))
        d.pilot.rows.push({
          id,
          label: personal ? "Interactive bill payer" : "Interactive merchant",
          kind: personal ? "First-time user" : "Merchant",
          start: pilotDay(d.pilot),
          before: null,
          after: null,
          bill: null,
          visits: [],
        });
    });
  return (
    <div className="pilot">
      <div className="judgeTitle"><h2>Pilot results</h2><strong>DEMO DATA ONLY</strong></div>
      <div className="judgeResults">
        <section className="shareChart"><h3>Merchant payment share</h3><small>Share of payment value through Saathi · {paired.length} matched merchants</small>
        {[["Before",before],["Week 4",after]].map(([label,v]:any)=><div className="shareLine" key={label}><div><b>{label}</b><strong>{pct(v.pay,total(v))}</strong></div><div className="shareTrack"><i style={{width:total(v)?pct(v.pay,total(v)):"0%"}}/></div><small>₹{v.pay.toLocaleString("en-IN")} of ₹{total(v).toLocaleString("en-IN")}</small></div>)}
        <b className="shareDelta">{total(before)&&total(after)&&after.pay/total(after)>before.pay/total(before)?"+":""}{change(before,after)}</b></section>
        <section className="judgeMetric"><h3>First bill completed</h3><strong>{pct(users.filter(m=>m.bill!==null).length,users.length)}</strong><p>{users.filter(m=>m.bill!==null).length} of {users.length} first-time users</p></section>
        <section className="judgeMetric"><h3>Week 4 returns</h3><strong>{pct(mature.filter(returned).length,mature.length)}</strong><p>{mature.filter(returned).length} of {mature.length} eligible participants</p></section>
      </div>
      <details className="pilotFold"><summary>Measurement details</summary><p>Before covers the seven days before enrollment. Week 4 covers days 22–28. Both chart bars use a 0–100% scale. The same merchants contribute to both periods.</p><p>First bill completion counts each enrolled bill payer once. A return counts a merchant reviewing payments or settlements, or a bill payer opening bills, during week four. {rows.length-mature.length} participants are awaiting a full window.</p></details>
      <details className="pilotFold"><summary>Demo controls and participant outcomes</summary>      <section>
        <h3>
          Capture {p.enabled ? "on" : "off"} · Demo day {day}
        </h3>
        <div className="chips">
          <button
            onClick={() =>
              write(
                "Pilot capture",
                (d: any) => (d.pilot.enabled = !d.pilot.enabled),
              )
            }
          >
            {p.enabled ? "Pause capture" : "Start capture"}
          </button>
          {p.enabled && (
            <>
              {[false, true].map((v) => (
                <button
                  key={String(v)}
                  disabled={rows.some(
                    (m) => m.id === (v ? "active-user" : "active-shop"),
                  )}
                  onClick={() => enroll(v)}
                >
                  Enroll {v ? "bill payer" : "merchant"}
                </button>
              ))}
              {[1, 7, 21].map((n) => (
                <button
                  key={n}
                  onClick={() =>
                    write(
                      "Advance pilot day",
                      (d: any) => (d.pilot.offset += n),
                    )
                  }
                >
                  +{n} days
                </button>
              ))}
            </>
          )}
        </div>
        <small>
          Day 1 starts at enrollment. Use the matching merchant or bills-only
          profile to generate events. The clock advances naturally and supports
          simulation.
        </small>
      </section>
      <section>
        <h3>Participant outcomes</h3>
        {rows.map((m) => (
          <p key={m.id}>
            <b>{m.label}</b> · {m.kind}
            <small>
              Enrollment day {m.start} ·{" "}
              {m.kind === "First-time user"
                ? (m.bill === null
                    ? "First bill pending"
                    : "First bill on day " + m.bill) + " · "
                : ""}
              {returned(m)
                ? "Returned on day " + m.visits.find((v) => v >= 22 && v <= 28)
                : mature.includes(m)
                  ? "No week-four return"
                  : "Window pending"}
            </small>
          </p>
        ))}
      </section>
      {p.enabled && rows.some((m) => m.id === "active-shop") && (
        <section>
          <h3>Record merchant volumes</h3>
          <small>
            Enter cumulative demo amounts. Saving replaces that window. Demo
            receipts in week four add to app volume. Enter other-provider volume
            manually.
          </small>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                k = String(f.get("window")),
                pay = Number(f.get("pay")),
                other = Number(f.get("other"));
              if (![pay, other].every((v) => Number.isFinite(v) && v >= 0))
                return;
              write("Record pilot volumes", (d: any) => {
                const m = d.pilot.rows.find(
                  (r: Member) => r.id === "active-shop",
                );
                m[k] = { pay, other };
              });
              setMessage("Volume recorded");
            }}
          >
            <label>
              Window
              <select name="window">
                <option value="before">Baseline</option>
                <option value="after">Week four</option>
              </select>
            </label>
            {["pay", "other"].map((k, i) => (
              <label key={k}>
                {i ? "Other providers" : "Through app"} (₹)
                <input required type="number" min="0" step=".01" name={k} />
              </label>
            ))}
            <button className="primary">Save volumes</button>
            <small role="status">{message}</small>
          </form>
        </section>
      )}
    </details></div>
  );
}

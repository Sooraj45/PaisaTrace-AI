import roster from "./ops-team.json" with {type:"json"};
export const date = (d = 0) =>
  new Date(Date.now() + 19800000 + d * 86400000).toISOString().slice(0, 10);
export const id = () => Date.now().toString(36);
export function seed(): any {
  const list = (n: number, f: any) => Array.from({ length: n }, (_, i) => f(i));
  const customers = [
    "Anita Patel",
    "Vijay Singh",
    "Meena Joshi",
    "Arjun Rao",
    "Kiran Shah",
  ].map((name, i) => ({
    name,
    id: "C" + i,
    phone: "900000000" + i,
    merchantId: "M0",
  }));
  const settlements = list(6, (i: number) => {
    let gross = 8450 - i * 375;
    return {
      id: "S" + i,
      date: date(-i),
      gross,
      mdr: i ? 0 : 50,
      gst: 0,
      refunds: i ? 0 : 100,
      chargebacks: 0,
      holds: 0,
      net: gross - (i ? 0 : 150),
      expected: gross,
      status: "Paid",
    };
  });
  const transactions = list(40, (i: number) => ({
    id: "TX" + (9301 - i),
    merchantId: "M0",
    amount:
      i < 23
        ? [650, 420, 180, 500, 300][i % 5] + (i === 22 ? 180 : 0)
        : 100 + i * 5,
    method: i % 4 ? "UPI" : "Card",
    status: [23, 24, 27].includes(i)
      ? "Pending"
      : i === 31
        ? "Refunded"
        : i === 33
          ? "Chargeback"
          : "Success",
    createdAt: date(i < 25 ? 0 : -1 - ((i - 25) % 6)),
    customerId: "C" + (i % 5),
    settlementId: "S" + (i < 25 ? 0 : 1 + ((i - 25) % 5)),
  }));
  transactions[22].amount +=
    8450 -
    transactions.slice(0, 23).reduce((a: number, b: any) => a + b.amount, 0);
  transactions[39].method = "Cash-in-khata";
  return {
    language: "hi",
    users: [
      {
        id: "M0",
        name: "Ramesh Sharma",
        phone: "9000000000",
        businessType: "Shop",
        store: "Sharma General Store",
        city: "Dadar, Mumbai",
        sales: true,
        khata: true,
        offers: true,
      },
    ],
    customers,
    transactions,
    settlements,
    entries: customers.map((c, i) => ({
      id: "E" + i,
      customerId: c.id,
      date: date(-i - 2),
      item: "Groceries",
      amount: 250 + i * 120,
      type: "Credit",
      note: "",
    })),
    bills: ["Electricity", "Phone", "Gas", "DTH"].map((type, i) => ({
      id: "B" + i,
      type,
      provider: ["BEST", "Jio", "Mahanagar Gas", "Tata Play"][i],
      amount: [1240, 399, 850, 320][i],
      dueDate: date(2 + i * 3),
      status: "Due",
      merchantId: "M0",
    })),
    savings: ["New fridge", "School fees"].map((name, i) => ({
      id: "G" + i,
      name,
      target: i ? 20000 : 10000,
      saved: i ? 7200 : 9500,
      deadline: date(30 + i * 60),
      userId: "M0",
    })),
    credit: [
      {
        id: "L1",
        amount: 50000,
        tenureMonths: 12,
        status: "Offered",
        rateNote: "12% flat / year",
        userId: "M0",
      },
    ],
    teamRosterVersion: 1,
    agents: roster.map((member,i)=>({id:"A"+i,...member})),
    tickets: list(25, (i: number) => ({
      id: "TKT-" + (24816 - i),
      merchantId: i < 3 ? "M0" : "M" + i,
      merchant:
        i < 3
          ? "Sharma General Store"
          : ["Gupta Mart", "Fresh Dairy", "Om Mobile"][i % 3],
      city: i < 3 ? "Mumbai" : ["Pune", "Delhi", "Surat"][i % 3],
      settlementId: "S" + ((i + 1) % 6),
      category: ["Settlement", "Refund", "Chargeback", "Other"][i % 4],
      reason: ["Amount short", "Missing payment", "Deduction unclear"][i % 3],
      note: "",
      status: ["Checking", "Received", "Resolved", "Closed", "Checking"][i % 5],
      amount: 100 + i * 10,
      priority: i % 2 ? "High" : "Normal",
      createdAt: Date.now() - ((i % 7) * 24 + i + 1) * 3600000,
      updatedAt: Date.now() - i * 60000,
      slaDueAt: Date.now() + (14 - i) * 3600000,
      assignedTo: ["Neha", "Amit", "Diya"][i % 3],
    })),
    messages: ["Checking", "Received", "Resolved"].map((text, i) => ({
      id: "R" + i,
      text,
      sender: "support",
      ticketId: "TKT-" + (24816 - i),
      createdAt: Date.now() - 600000,
    })),
    audit: [],
    chat: [],
    alerts: [],
  };
}

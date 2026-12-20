import http from "node:http";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import operations from "./api/operations.js";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const intents = [
  "transactions",
  "settlements",
  "bills",
  "khata",
  "savings",
  "tickets",
  "credit",
  "methods",
  "late",
  "unknown",
];
const server = http.createServer(async (req, res) => {
  const send = (code, data, type = "application/json") => {
    res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(data);
  };
  if (req.headers.host !== "127.0.0.1:4817") return send(403, "{}");
  const pathname = new URL(req.url, "http://127.0.0.1:4817").pathname;
  if (pathname === "/operations" || pathname === "/api/operations") return operations(req, res);
  if (
    req.url === "/ask" &&
    req.method === "POST" &&
    req.headers.origin === "http://127.0.0.1:4817"
  ) {
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1800) return send(400, "{}");
      }
      let { question, facts = {} } = JSON.parse(body);
      const sales = String(facts.sales || "").match(
        /^₹([0-9,]+) • (\d+) Payments • (\d+) Pending$/,
      );
      const choices = sales
        ? [
            "You received ₹" +
              sales[1] +
              " from " +
              sales[2] +
              " payments today. " +
              sales[3] +
              " are still pending.",
            sales[2] +
              " payments brought in ₹" +
              sales[1] +
              " today. " +
              sales[3] +
              " payments are pending.",
          ]
        : ["Summary"];
      let response = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(18000),
        body: JSON.stringify({
          model: "qwen3:1.7b",
          stream: false,
          think: false,
          options: { temperature: 0, num_predict: 120 },
          messages: [
            {
              role: "system",
              content:
                "You route questions to data. Choose methods for most money by payment method or payment mix. Choose transactions for daily sales including Aaj kitna bika. Choose late for overdue customers. Choose settlements for bank deductions. Choose tickets for help. Choose unknown only for unrelated queries. Use total for revenue questions, count for number of payments.",
            },
            {role:"user",content:"Aaj kitna bika?"},{role:"assistant",content:JSON.stringify({intent:"transactions",intro:"total"})},{role:"user",content:"Which payment method earns most?"},{role:"assistant",content:JSON.stringify({intent:"methods",intro:"total"})},{role:"user",content:question+"\nData: "+JSON.stringify(facts)},
          ],
          format: {
            type: "object",
            properties: {
              intent: { type: "string", enum: intents },
              intro: { type: "string", enum: ["total","count"] },
            },
            required: ["intent", "intro"],
          },
        }),
      });
      const result = JSON.parse((await response.json()).message.content);
      return send(
        200,
        JSON.stringify({
          intent: result.intent,
          intro: choices[result.intro==="count" ? 1 : 0] || null,
        }),
      );
    } catch {
      return send(503, "{}");
    }
  }
  if (req.url === "/favicon.ico") return send(204, "");
  if (pathname === "/saathi-icon.png" || pathname === "/dist/saathi-icon.png") {
    return send(200, fs.readFileSync("public/saathi-icon.png"), "image/png");
  }
  if (pathname === "/saathi-market.webp" || pathname === "/saathi-three.min.js") {
    return send(200, fs.readFileSync("public" + pathname), pathname.endsWith(".webp") ? "image/webp" : "text/javascript");
  }
  const path = {
    "/": "preview.html",
    "/preview.html": "preview.html",
    "/dist/index.html": "dist/index.html",
    "/app": "dist/index.html",
    "/saathi-login.html": "public/saathi-login.html",
  }[req.url.split("?")[0]];
  if (!path || !fs.existsSync(path)) return send(404, "{}");
  send(200, fs.readFileSync(path), "text/html; charset=utf-8");
});
server.listen(4817, "127.0.0.1", () => console.log("http://127.0.0.1:4817"));

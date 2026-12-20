const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

// Run: node chat-smoke.cjs [static-site-root]
// BASE supplies the default site root. BROWSER_CHANNEL selects the installed browser.
// All demo mutations are isolated inside a fresh browser context.
async function run(base) {
  if (!base.endsWith("/")) base += "/";
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  const failures = [];
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "en-IN",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(90000);
    page.on("pageerror", (e) => failures.push("App exception: " + e.message));
    const outgoing = [];
    page.on("request", (r) => {
      if (r.method() === "POST") outgoing.push(r.url());
    });
    const app = new URL("dist/index.html?preview", base).href;
    const visit = async (route) => {
      await page.goto(app + "#/" + route, { waitUntil: "domcontentloaded" });
    };
    const ask = async (s, check) => {
      const form = page.locator("#question");
      await form.fill(s);
      await form.press("Enter");
      const message = page.locator(".bubble").filter({ hasText: s }).first();
      await message.waitFor();
      const answer = message.locator("..").locator(".answer");
      const full = await answer.innerText();
      const words = await answer.evaluate((element) => {
        const clone = element.cloneNode(true);
        clone.querySelectorAll("button,small").forEach((x) => x.remove());
        return clone.textContent.trim();
      });
      const digits = words
        .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
        .replaceAll(",", "");
      console.log(JSON.stringify({ question: s, answer: full }));
      try {
        check(digits, full);
      } catch (e) {
        failures.push(s + ": " + e.message);
      }
    };
    const setLanguage = async (code) => {
      await page
        .locator('select[aria-label="Language"]')
        .first()
        .selectOption(code);
      await page.waitForFunction(
        (code) => document.documentElement.lang === code,
        code,
      );
    };
    await page.goto(new URL("?chat", base).href, {
      waitUntil: "domcontentloaded",
    });
    await page
      .frameLocator("iframe")
      .locator("#question")
      .waitFor({ timeout: 90000 });
    await visit("saathi");
    await ask("How much did my shop take in today?", (a) =>
      assert.match(a, /8450/),
    );
    await ask("बिजली का बिल कितने रुपये का है?", (a) => {
      assert.match(a, /1240/);
      assert.match(a, /[\u0900-\u097f]/);
    });
    await ask("आज माझ्या दुकानात किती विक्री झाली?", (a) => {
      assert.match(a, /8450/);
      assert.match(a, /झाल|विक्र|विक्|रक्कम|मिळाल|यशस्वी|पावती|आजच/);
    });
    await setLanguage("mr");
    await ask("फ्रिजसाठी अजून किती पैसे साठवायचे आहेत?", (a) => {
      assert.match(a, /500/);
      assert.match(a, /[\u0900-\u097f]/);
    });
    await setLanguage("hi");
    await ask("आज कितने सफल भुगतान मिले?", (a) => {
      assert.match(a, /23/);
      assert.match(a, /[\u0900-\u097f]/);
    });
    await setLanguage("en");
    await ask("Which planet has the most moons?", (a, full) => {
      assert.doesNotMatch(a, /saturn|jupiter|₹/i);
      assert.match(
        a,
        /demo|data|can answer|rephrase|questions about|try asking|have information|example/i,
      );
    });
    await page.reload();
    await page
      .getByText("Which planet has the most moons?", { exact: true })
      .waitFor();
    assert.ok(
      await page
        .getByText("How much did my shop take in today?", { exact: true })
        .isVisible(),
    );
    await page.setViewportSize({ width: 1240, height: 900 });
    await page.goto(new URL("preview.html", base).href, {
      waitUntil: "domcontentloaded",
    });
    const phone = page.frameLocator("iframe");
    await phone.getByRole("button", {name: "Saathi · Home", exact: true}).waitFor({timeout: 90000});
    await phone.getByRole("button", {name: /Sales today/}).waitFor({timeout: 3000});
    assert.equal(await phone.locator(".welcome").count(), 0);
    await page.getByRole("button", { name: "Demo +₹250" }).click();
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem("saathi-v1")).transactions.some(
        (t) => t.amount === 250 && t.clock,
      ),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await visit("saathi");
    await ask("What were my sales today?", (a) => assert.match(a, /8700/));
    await ask("How much did I collect by card today?", (a) =>
      assert.match(a, /card/i),
    );
    const cardYesterday = await page.evaluate(() => {
      const yesterday = new Date(Date.now() + 19800000 - 86400000).toISOString().slice(0, 10);
      return JSON.parse(localStorage.getItem("saathi-v1")).transactions
        .filter(payment => payment.createdAt === yesterday && payment.method === "Card" && payment.status === "Success")
        .reduce((total, payment) => total + payment.amount, 0);
    });
    await ask("And yesterday?", (a) => {
      assert.match(a, /yesterday/i);
      assert.match(a, /card/i);
      if (cardYesterday) assert.ok(a.replace(/,/g, "").includes("₹" + cardYesterday));
      else assert.match(a, /₹0|no (?:successful|matching) payments/i);
    });
    await visit("profile");
    await page.locator("summary").filter({ hasText: "Consent" }).click();
    const salesSwitch = page.getByRole("switch", { name: /read my sales/i });
    await salesSwitch.click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await page.waitForFunction(
      () => !JSON.parse(localStorage.getItem("saathi-v1")).users[0].sales,
    );
    await visit("saathi");
    assert.equal(
      await page
        .getByText("What were my sales today?", { exact: true })
        .count(),
      0,
    );
    await ask("How much was collected today?", (a, full) => {
      assert.doesNotMatch(a, /8700|8450/);
      assert.match(full, /consent|profile|permission|allow|access/i);
    });
    await page.goto(new URL("dist/index.html?judge#/paymentmix", base).href, {
      waitUntil: "domcontentloaded",
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await click("Start walkthrough");
    await click("Meet the bill payer");
    await click("Review bill");
    await page.locator("article .primary").click();
    await page.locator("input[type=password]").fill("1234");
    await page.locator("article .primary").click();
    await click("Done");
    await click("Simulate week 4");
    await click("Show Ops results");
    await page.locator(".judgeResults").waitFor();
    const displayed = await page.locator(".judgeResults").innerText();
    assert.match(displayed, /3 of 4/);
    await click("Ask Saathi");
    await page.locator("#question").waitFor();
    await ask(
      "How many people came back during week four of the pilot?",
      (a, full) => {
        assert.match(a, /75|3\D+4/);
        assert.match(full, /demo/i);
      },
    );
    assert.deepEqual(
      outgoing,
      [],
      "Question data should stay in the browser on Pages.",
    );
    if (failures.length) throw Error(failures.join("\n"));
    console.log(
      "PASS languages, free text, changed sales data, consent, history, off-topic abstention and browser-only execution.",
    );
  } finally {
    await browser.close();
  }
}
run(
  process.argv[2] ||
    process.env.BASE ||
    "https://sooraj45.github.io/PaisaTrace-AI/",
).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

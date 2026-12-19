import { useEffect, useState } from "react";
import directory from "./client-directory.json";
import { demoDirectoryStore, directoryKey } from "./shopActivity.mjs";
import type { OpsAssistantContext } from "./opsSupportAnswers";

type Customer = NonNullable<OpsAssistantContext["clients"]>[number];
type Result = Pick<OpsAssistantContext, "clients" | "directoryState">;
const loading: Result = { directoryState: "loading" };

function projectCustomers(rows: unknown): Customer[] {
  if (!Array.isArray(rows)) throw Error("Invalid customer directory.");
  return rows.map(({ name, shop, city, products }) => {
    if (![name, shop, city].every(value => typeof value === "string") ||
        !Array.isArray(products) || !products.every(product => typeof product === "string")) {
      throw Error("Invalid customer record.");
    }
    return { name, shop, city, products: products.includes("UPI Sticker") ? products : [...products, "UPI Sticker"] };
  });
}

export function useOpsAssistantDirectory(enabled: boolean, live: boolean): Result {
  const [state, setState] = useState<{live: boolean; result: Result} | null>(null);
  useEffect(() => {
    if (!enabled) { setState(null); return; }
    const controller = new AbortController();
    let reading = false;
    async function refresh() {
      if (reading || document.visibilityState === "hidden") return;
      reading = true;
      try {
        let rows: unknown;
        if (live) {
          const response = await fetch("/api/clients?view=assistant", {
            cache: "no-store", credentials: "same-origin", signal: controller.signal,
          });
          if (!response.ok) throw Error("Directory unavailable.");
          rows = (await response.json()).customers;
        } else {
          const stored = demoDirectoryStore().getItem(directoryKey);
          rows = stored ? JSON.parse(stored) : directory.customers;
        }
        const clients = projectCustomers(rows);
        if (!controller.signal.aborted) setState({ live, result: { directoryState: "ready", clients } });
      } catch {
        if (!controller.signal.aborted) setState({ live, result: { directoryState: "unavailable" } });
      } finally {
        reading = false;
      }
    }
    function onStorage(event: StorageEvent) {
      if (!live && (event.key === directoryKey || event.key === null)) void refresh();
    }
    void refresh();
    const interval = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [enabled, live]);
  return enabled && state?.live === live ? state.result : loading;
}

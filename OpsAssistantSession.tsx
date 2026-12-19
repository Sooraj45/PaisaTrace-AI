import React, { createContext, useCallback, useContext, useState } from "react";
import type { ReplyLanguage } from "./chatQuestion";
import type { answerOpsQuestion } from "./opsSupportAnswers";

export type SupportTurn = {
  id: number;
  askedAt: number;
  question: string;
  locale: ReplyLanguage;
  answer: ReturnType<typeof answerOpsQuestion>;
};
type Thread = { locale: ReplyLanguage; turns: SupportTurn[] };
type Threads = Record<string, Thread>;
const empty: Thread = { locale: "en", turns: [] };
const Memory = createContext<{
  threads: Threads;
  setThreads: React.Dispatch<React.SetStateAction<Threads>>;
} | null>(null);

export function OpsAssistantSession({ children }: { children: React.ReactNode }) {
  const [threads, setThreads] = useState<Threads>({});
  return <Memory.Provider value={{ threads, setThreads }}>{children}</Memory.Provider>;
}

export function useSupportConversation(agent: string) {
  const memory = useContext(Memory);
  if (!memory) throw new Error("OpsAssistant requires an authenticated OpsAssistantSession.");
  const key = "agent/" + agent;
  const setThreads = memory.setThreads;
  const finishPending = useCallback((answers: Map<SupportTurn, SupportTurn["answer"]>) => {
    setThreads(previous => {
      const current = previous[key];
      if (!current?.turns.some(turn => answers.has(turn))) return previous;
      // Match the turn object itself. A replacement chat can reuse the same numeric IDs.
      const turns = current.turns.map(turn => answers.has(turn) ? { ...turn, answer: answers.get(turn)! } : turn);
      return { ...previous, [key]: { ...current, turns } };
    });
  }, [key, setThreads]);
  const update = (change: (current: Thread) => Thread) => {
    memory.setThreads(previous => ({ ...previous, [key]: change(previous[key] || empty) }));
  };
  return {
    ...(memory.threads[key] || empty),
    finishPending,
    setLocale: (locale: ReplyLanguage) => update(thread => ({ ...thread, locale })),
    clear: () => update(thread => ({ ...thread, turns: [] })),
    add: (turn: Omit<SupportTurn, "id" | "askedAt">) => update(thread => {
      const id = (thread.turns.at(-1)?.id ?? 0) + 1;
      return { ...thread, turns: [...thread.turns.slice(-19), { ...turn, id, askedAt: Date.now() }] };
    }),
  };
}

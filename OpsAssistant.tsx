import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, ArrowUp, BookUser, ChevronDown, Clock3, CornerUpRight, Inbox, Languages, ListChecks, Mic, Plus, Repeat2, Square } from "lucide-react";
import { replyLanguage, type ReplyLanguage } from "./chatQuestion";
import { answerOpsQuestion, type OpsAnswer } from "./opsSupportAnswers";
import { useSupportConversation, type SupportTurn } from "./OpsAssistantSession";
import { useOpsAssistantDirectory } from "./useOpsAssistantDirectory";
import { SaathiSymbol } from "./ui";
import "./OpsAssistant.css";

const copy = {
  en: {
    hello: "Hello", intro: "What would you like to check in your support workspace?", myTickets:"My tickets", superAdmin:"Super admin",
    agentIntro:"Ask about your tickets, handoffs or the customer directory.",
    language: "Chat language", newChat: "New chat", prompts: "Suggested questions",
    labels: ["Ticket queue", "Overdue tickets", "My workload", "Handoffs", "Customer directory"],
    questions: ["How many tickets are open?", "Which tickets are overdue?", "What is my workload?", "Which handoffs need a response?", "Which customers are in Mumbai?"],
    input: "Ask Saathi a question…", send: "Send question", source: "Source", log: "Conversation",
    speak: "Dictate a question", stop: "Stop dictation", listening: "Listening…", voiceError: "Voice input is unavailable. You can type your question.",
  },
  hi: {
    hello: "नमस्ते", intro: "सहायता टीम के काम के बारे में क्या जानना चाहेंगे?", myTickets:"मेरे टिकट", superAdmin:"सुपर एडमिन",
    agentIntro:"अपने टिकट, हस्तांतरण या ग्राहक सूची के बारे में पूछें।",
    language: "चैट की भाषा", newChat: "नई चैट", prompts: "सुझाए गए सवाल",
    labels: ["टिकट सूची", "समय सीमा पार", "मेरा काम", "सौंपे गए टिकट", "ग्राहक सूची"],
    questions: ["कितने टिकट खुले हैं?", "किन टिकटों की समय सीमा पार हो गई है?", "मेरे पास कितने टिकट हैं?", "किन हैंडऑफ़ का जवाब बाकी है?", "मुंबई में कौन से ग्राहक हैं?"],
    input: "साथी से सवाल पूछें…", send: "सवाल भेजें", source: "स्रोत", log: "बातचीत",
    speak: "सवाल बोलें", stop: "सुनना बंद करें", listening: "सुन रहे हैं…", voiceError: "आवाज़ से सवाल लेना संभव नहीं है। आप अपना सवाल लिख सकते हैं।",
  },
  mr: {
    hello: "नमस्कार", intro: "सहाय्य टीमच्या कामाबद्दल काय जाणून घ्यायचे आहे?", myTickets:"माझी तिकिटे", superAdmin:"सुपर ॲडमिन",
    agentIntro:"तुमची तिकिटे, सोपवलेली प्रकरणे किंवा ग्राहक यादी याबद्दल विचारा.",
    language: "चॅटची भाषा", newChat: "नवीन चॅट", prompts: "सुचवलेले प्रश्न",
    labels: ["तिकीट यादी", "मुदत संपलेली तिकिटे", "माझे काम", "सोपवलेली तिकिटे", "ग्राहक यादी"],
    questions: ["किती तिकिटे उघडी आहेत?", "कोणत्या तिकिटांची मुदत संपली आहे?", "माझ्याकडे किती तिकिटे आहेत?", "कोणत्या हँडऑफला उत्तर द्यायचे आहे?", "मुंबईत कोणते ग्राहक आहेत?"],
    input: "साथीला प्रश्न विचारा…", send: "प्रश्न पाठवा", source: "स्रोत", log: "संवाद",
    speak: "प्रश्न बोला", stop: "ऐकणे थांबवा", listening: "ऐकत आहे…", voiceError: "आवाजातून प्रश्न घेता येत नाही. तुम्ही प्रश्न लिहू शकता.",
  },
};
const promptIcons = [Inbox, Clock3, ListChecks, Repeat2, BookUser];
const languageNames: Record<ReplyLanguage, string> = { en: "English", hi: "हिन्दी", mr: "मराठी" };
const maxLength = 500;
const dataWaitLimit = 30_000;
interface Recognition {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
type Props = { db: any; agent: string; superAdmin: boolean; live: boolean; go: (route: string) => void; inboxLoading?: boolean; inboxUnavailable?: boolean };

function sourceForRole(answer:OpsAnswer, superAdmin:boolean, locale:ReplyLanguage):OpsAnswer {
  if (superAdmin) return answer;
  const myTickets = copy[locale].myTickets;
  const links = answer.links.map(link=>/^ops\/(queue|team|refunds)(?:\?|$)/.test(link.route)
    ? {route:"ops/my-tickets",label:myTickets} : link);
  return {...answer,links,source:links.some(link=>link.route.startsWith("ops/clients")) ? answer.source : myTickets};
}

function AssistantThread({ db, agent, superAdmin, live, go, inboxLoading, inboxUnavailable }: Props) {
  const conversation = useSupportConversation(agent);
  const { turns, locale, finishPending } = conversation;
  const t = copy[locale];
  const { clients, directoryState } = useOpsAssistantDirectory(true, live);
  const [draft, setDraft] = useState("");
  const [voice, setVoice] = useState<"idle" | "listening" | "error">("idle");
  const transcript = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const recognition = useRef<Recognition | null>(null);
  const promptDetails = useRef<HTMLDetailsElement>(null);
  const id = useId();
  const recognitionWindow = window as SpeechWindow;
  const Speech = recognitionWindow.SpeechRecognition || recognitionWindow.webkitSpeechRecognition;
  const lastId = turns.at(-1)?.id;

  useEffect(() => {
    let timer: number | undefined;
    function finishAvailable() {
      const now = Date.now();
      const answers = new Map<SupportTurn, OpsAnswer>();
      let nextDeadline = Infinity;
      for (const turn of turns) {
        const source = turn.answer.pending;
        if (!source) continue;
        const loading = source === "directory" ? directoryState === "loading" : inboxLoading && !inboxUnavailable;
        const deadline = turn.askedAt + dataWaitLimit;
        if (loading && deadline > now) {
          nextDeadline = Math.min(nextDeadline, deadline);
          continue;
        }
        const answer = answerOpsQuestion(turn.question, {
          db, agent, locale: turn.locale, clients,
          directoryState: source === "directory" && loading ? "unavailable" : directoryState,
          inboxLoading: source === "inbox" ? false : inboxLoading,
          inboxUnavailable: inboxUnavailable || (source === "inbox" && Boolean(loading)),
        });
        answers.set(turn, sourceForRole(answer,superAdmin,turn.locale));
      }
      if (answers.size) finishPending(answers);
      if (Number.isFinite(nextDeadline)) timer = window.setTimeout(finishAvailable, Math.max(0, nextDeadline - Date.now()));
    }
    finishAvailable();
    return () => window.clearTimeout(timer);
  }, [turns, db, agent, superAdmin, clients, directoryState, inboxLoading, inboxUnavailable, finishPending]);

  useEffect(() => {
    const history = transcript.current;
    if (history) history.scrollTop = history.scrollHeight;
  }, [lastId]);
  useEffect(() => () => {
    const instance = recognition.current;
    if (instance) {
      instance.onend = instance.onerror = instance.onresult = null;
      instance.abort();
    }
  }, []);

  function stopVoice() {
    const instance = recognition.current;
    if (instance) {
      instance.onend = instance.onerror = instance.onresult = null;
      instance.abort();
      recognition.current = null;
    }
    setVoice("idle");
  }
  function dictate() {
    if (recognition.current) { recognition.current.stop(); return; }
    if (!Speech) return;
    try {
      const instance = new Speech();
      recognition.current = instance;
      instance.lang = locale + "-IN";
      instance.onresult = event => {
        const spoken = event.results[0]?.[0]?.transcript.trim();
        if (spoken) setDraft(current => (current.trim() ? current.trim() + " " + spoken : spoken).slice(0, maxLength));
        input.current?.focus();
      };
      instance.onerror = () => setVoice("error");
      instance.onend = () => { recognition.current = null; setVoice(state => state === "error" ? state : "idle"); };
      instance.start();
      setVoice("listening");
    } catch {
      recognition.current = null;
      setVoice("error");
    }
  }
  function submit(value: string, language = replyLanguage(value, locale)) {
    const question = value.trim().slice(0, maxLength);
    if (!question) return;
    stopVoice();
    const context = { db, agent, locale: language, clients, directoryState, inboxLoading, inboxUnavailable };
    conversation.add({ question, locale: language, answer: sourceForRole(answerOpsQuestion(question, context),superAdmin,language) });
    setDraft("");
    if (promptDetails.current) promptDetails.current.open = false;
  }
  function startChat() {
    stopVoice();
    conversation.clear();
    setDraft("");
    input.current?.focus();
  }
  const prompts = <div className="osa-prompts" role="group" aria-label={t.prompts}>
    {t.labels.map((label, i) => {
      const Icon = promptIcons[i];
      return <button key={i} type="button" onClick={() => submit(t.questions[i], locale)}>
        <span className="osa-prompt-icon"><Icon size={17} aria-hidden="true" /></span>
        <span>{!superAdmin && i===0 ? t.myTickets : label}</span><CornerUpRight size={14} aria-hidden="true" />
      </button>;
    })}
  </div>;

  return <div className="ops-assistant" lang={locale}>
    <div className="osa-toolbar">
      {turns.length > 0 && <button type="button" className="osa-new" onClick={startChat}><Plus size={16} aria-hidden="true" />{t.newChat}</button>}
      <label className="osa-locale"><Languages size={17} aria-hidden="true" />
        <select aria-label={t.language} value={locale} onChange={event => { stopVoice(); conversation.setLocale(event.target.value as ReplyLanguage); }}>
          {Object.entries(languageNames).map(([value, label]) => <option key={value} lang={value} value={value}>{label}</option>)}
        </select>
      </label>
    </div>
    {turns.length === 0 && <>
      <div className="osa-welcome">
        <div><h2>{t.hello}, {superAdmin ? t.superAdmin : agent}!</h2><p>{superAdmin ? t.intro : t.agentIntro}</p></div>
        <span className="osa-mark"><SaathiSymbol /></span>
      </div>
      {prompts}
    </>}
    <div ref={transcript} className="osa-history" role="log" aria-live="polite" aria-relevant="additions text" aria-label={t.log}
      tabIndex={turns.length ? 0 : undefined}>
      {turns.map(turn => <div className="osa-turn" key={turn.id} lang={turn.locale}>
        <p className="osa-question">{turn.question}</p>
        <div className="osa-reply">
          <span className="osa-answer-mark"><SaathiSymbol /></span>
          <div className="osa-answer-body">
            <p>{turn.answer.text}</p>
            <div className="osa-source">{copy[turn.locale].source} · {turn.answer.source}</div>
            {turn.answer.links.length > 0 && <div className="osa-links">{turn.answer.links.map(link =>
              <a key={link.route} href={"#/" + link.route} onClick={e => {
                if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                e.preventDefault(); go(link.route);
              }}>{link.label}<ArrowRight size={14} aria-hidden="true" /></a>
            )}</div>}
          </div>
        </div>
      </div>)}
    </div>
    {turns.length > 0 && <details ref={promptDetails} className="osa-more"><summary>{t.prompts}<ChevronDown size={16} aria-hidden="true" /></summary>{prompts}</details>}
    <form className="osa-composer" onSubmit={e => { e.preventDefault(); submit(draft); }}>
      <input ref={input} id={id} type="text" enterKeyHint="send" aria-label={t.input} placeholder={t.input}
        autoComplete="off" maxLength={maxLength} value={draft} onChange={e => setDraft(e.target.value)} />
      {Speech && <button type="button" className="osa-voice" aria-pressed={voice === "listening"}
        aria-label={voice === "listening" ? t.stop : t.speak} title={voice === "listening" ? t.stop : t.speak} onClick={dictate}>
        {voice === "listening" ? <Square size={16} /> : <Mic size={19} />}
      </button>}
      <button type="submit" className="osa-send" disabled={!draft.trim()} aria-label={t.send} title={t.send}><ArrowUp size={20} /></button>
    </form>
    <div className="osa-voice-status" role="status">{voice === "listening" ? t.listening : voice === "error" ? t.voiceError : ""}</div>
  </div>;
}

export default function OpsAssistant(props: Props) {
  return <AssistantThread key={props.agent} {...props} />;
}

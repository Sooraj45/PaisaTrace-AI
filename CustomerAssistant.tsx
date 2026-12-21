import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Volume2, VolumeX, X, Square } from "lucide-react";
import { MerchantMicrophone, primeVoice, speakReply, stopSpeaking, type VoiceStatus, type VoiceTurn } from "./merchantVoice";
import { chatPlan, formatRecord, languageHint, localCopy, type Action, type Exchange } from "./merchantAssistant";
import { langs } from "./translations";
import "./customerAssistant.css";

type Session = { scope: "guest"|"receipt"; access: string; turns: Exchange[]; pending?: { question:string; action: Action; id:string } };
const key = "saathi-customer-conversation-v1";
const fresh = (): Session => ({ scope: "guest", access: crypto.randomUUID(), turns: [] });
function openSession(): Session {
  const supplied = new URLSearchParams(location.hash.split("?")[1]).get("access");
  let previous: Session | null = null;
  try { previous = JSON.parse(sessionStorage.getItem(key) || "null"); } catch {}
  if (supplied) {
    const next: Session = previous?.access === supplied && previous.scope === "receipt" ? previous :
      { scope:"receipt", access:supplied, turns:[] };
    sessionStorage.setItem(key,JSON.stringify(next));
    history.replaceState(history.state,"",location.pathname+location.search+"#/customer");
    return next;
  }
  if (previous && ["guest","receipt"].includes(previous.scope) && previous.access && Array.isArray(previous.turns)) return previous;
  return fresh();
}
function fallbackAction(question: string): Action {
  if (/\bREQ-[\da-f-]{36}/i.test(question)) return "case_status";
  if (/deliver|tracking|courier|shipment|डिलीवरी|पार्सल|விநியோக|டெலிவரி|ಡೆಲಿವರಿ|ડિલિવરી|డెలివరీ|ডেলিভারি|ਡਿਲੀਵਰੀ/i.test(question)) return "delivery";
  if (/pay|paid|refund|भुगतान|पैसे|கட்டணம்|பணம்|ಪಾವತಿ|ચુકવણી|చెల్లింపు|পেমেন্ট|ਭੁਗਤਾਨ/i.test(question)) return "payment";
  if (/order|ऑर्डर|ஆர்டர்|ಆರ್ಡರ್|ઓર્ડર|ఆర్డర్|অর্ডার|ਆਰਡਰ/i.test(question)) return "order";
  return "conversation";
}

export default function CustomerAssistant() {
  const [session,setSession] = useState(openSession);
  const current = useRef(session);
  const save = (s:Session) => { current.current=s; setSession(s); sessionStorage.setItem(key,JSON.stringify(s)); };
  const [draft,setDraft] = useState(""), [busy,setBusy] = useState(false), [speaking,setSpeaking] = useState(true);
  const [selected, choose] = useState<Action|null>(null);
  const [voiceState, voiceUpdate] = useState<VoiceStatus>({phase:"idle", message:""});
  const [notice,setNotice] = useState("");
  const end = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), lock = useRef(false);
  const alive = useRef(true), audible = useRef(true), microphone = useRef<MerchantMicrophone|null>(null);
  if (!microphone.current) microphone.current = new MerchantMicrophone((phase,message,direct) => voiceUpdate({phase,message,direct}));
  useEffect(() => { alive.current=true; return () => {alive.current=false; microphone.current?.dispose(); stopSpeaking(true);}; },[]);
  useEffect(() => { end.current?.scrollIntoView({block:"end"}); },[session.turns.length,busy]);
  useEffect(() => { if (voiceState.phase === "error" && !voiceState.direct) input.current?.focus(); }, [voiceState.phase,voiceState.direct]);
  const last = session.turns.at(-1);
  const language = last?.language || "en";
  async function ask(text:string, turn?: VoiceTurn, quick?: Action) {
    const question = text.trim().slice(0,1000);
    if (!question || lock.current) return;
    lock.current=true; setBusy(true); setNotice(""); setDraft(""); choose(null);
    microphone.current?.cancel(); stopSpeaking();
    if (audible.current) { try { primeVoice(); } catch {} }
    const snapshot = current.current;
    let lang = turn?.language || languageHint(question, language);
    let answer = "", source = "", caseId: string | undefined;
    try {
      const plan = quick ? null : turn?.plan ?? await chatPlan("customer",question,snapshot.turns,lang,turn?.language).catch(()=>null);
      if (!alive.current) return;
      lang = turn?.language || plan?.language || lang;
      const action = quick || plan?.action || fallbackAction(turn?.question || question);
      source = plan?.provider === "openai" ? "OpenAI" : plan?.provider === "anthropic" ? "Claude" : plan?.provider === "gemini" ? "Gemini" : "Saathi";
      if (action === "conversation") answer = plan?.answer || localCopy("offline",lang);
      else if (action === "merchant_records") answer = localCopy("needReceipt",lang);
      else {
        const explicitRef = question.match(/\bREQ-[0-9a-f-]{36}\b/i)?.[0];
        const reference = explicitRef || plan?.reference || (action === "case_status" ? [...snapshot.turns].reverse().find(t=>t.caseId)?.caseId : "");
        let requestId = crypto.randomUUID() as string;
        if (["complaint","order_request"].includes(action)) {
          if (snapshot.pending?.question === question && snapshot.pending.action === action) requestId = snapshot.pending.id;
          save({...snapshot,pending:{question,action,id:requestId}});
        }
        const response = await fetch("/api/customer-records", { method:"POST",
          headers:{"Content-Type":"application/json","X-Saathi-Customer":snapshot.access},
          body:JSON.stringify({scope:snapshot.scope,action,reference,message:question,requestId}),signal:AbortSignal.timeout(12000) });
        const data = await response.json();
        if (!response.ok) throw Error(data.error === "no_receipt" ? "needReceipt" : "error");
        caseId=data.record?.id;
        answer=formatRecord(data,lang,action);
      }
      if (!alive.current) return;
      const voiceTurn = !!turn?.plan;
      save({...snapshot,pending:undefined,turns:[...snapshot.turns,{s:question,answer,language:lang,source,caseId,voiceTurn}].slice(-80)});
      if (audible.current) void speakReply(answer,lang,1,()=>setNotice("Tap the speaker to replay the answer."), voiceTurn);
    } catch (e) {
      if (alive.current) { setNotice(localCopy((e as Error).message==="needReceipt"?"needReceipt":"error",lang)); setDraft(question); choose(quick || null); }
    } finally { lock.current=false; if(alive.current) setBusy(false); }
  }
  const listen = () => {
    if (busy) return;
    microphone.current?.start(language, turn => {
      void ask(turn.transcript, turn, selected || undefined);
    }, { mode: "customer", history:session.turns });
  };
  return <main className="customerAssistant">
    <header><img src={import.meta.env.BASE_URL+"saathi-icon.png"} alt=""/><div><strong>Saathi</strong><small>{localCopy("supportLink",language)}</small></div>
      <button aria-label={speaking?"Mute replies":"Unmute replies"} onClick={()=>{audible.current=!speaking;setSpeaking(!speaking);stopSpeaking();}}>{speaking?<Volume2/>:<VolumeX/>}</button>
      <button disabled={busy} onClick={()=>{microphone.current?.cancel();stopSpeaking(true);save(fresh());setDraft("");choose(null);setNotice("");}}>End session</button>
    </header>
    <section className="customerMessages" aria-label="Conversation">
      {!session.turns.length && <h1>{localCopy("hello",language)}</h1>}
      {session.turns.map((m,i)=><article key={i}><p className="customerQuestion">{m.s}</p><div className="customerReply" lang={m.language}><p>{m.answer}</p>
        <button onClick={()=>void speakReply(m.answer,m.language,1,()=>setNotice("Audio playback unavailable."),m.voiceTurn)}><Volume2 size={15}/> {langs[m.language]}</button></div></article>)}
      {busy && <p role="status">Saathi is checking…</p>}<div ref={end}/>
    </section>
    <footer>
      <div className="customerTopics">{(["order","payment","delivery"] as Action[]).map(action=><button key={action} disabled={busy} onClick={()=>void ask(localCopy(action,language),undefined,action)}>{localCopy(action,language)}</button>)}
        <button disabled={busy} onClick={()=>{choose("complaint");input.current?.focus();}}>Report a problem</button></div>
      {selected && <small>Describe the problem for the shop. <button onClick={()=>choose(null)}>Cancel</button></small>}
      {voiceState.phase!=="idle" && <div className="voiceStatus" data-phase={voiceState.phase}><span role="status">{voiceState.message}
        {voiceState.direct && <a href="/voice#/customer" target="_parent">Open voice chat directly</a>}</span>
        <button aria-label={voiceState.phase==="error"?"Dismiss microphone message":"Cancel recording"} onClick={()=>microphone.current?.cancel()}><X size={16}/></button></div>}
      {notice && <p role="status">{notice}</p>}
      <form onSubmit={e=>{e.preventDefault();if(draft.trim())void ask(draft,undefined,selected || undefined);else listen();}}>
        <input ref={input} maxLength={1000} aria-label="Your question" placeholder="Ask Saathi" value={draft} onChange={e=>setDraft(e.target.value)}/>
        <button disabled={busy || (!draft.trim() && ["permission","processing"].includes(voiceState.phase))} aria-label={draft.trim()?"Send":voiceState.phase==="listening"?"Finish recording":"Speak"}>{draft.trim()?<ArrowUp/>:voiceState.phase==="listening"?<Square/>:<Mic/>}</button>
      </form><small>Gemini processes your voice, replies and recent messages.</small>
    </footer>
  </main>;
}

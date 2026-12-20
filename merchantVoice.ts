import { captureVoice } from "./voiceCapture";
import { chatHistory, type Exchange, type Plan } from "./merchantAssistant";

type VoiceContext = { mode: "merchant" | "customer"; history: Exchange[] };
export interface VoiceTurn {
  transcript: string;
  question: string;
  language?: string;
  plan?: Plan;
}
export type VoicePhase = "idle" | "permission" | "listening" | "processing" | "error";

function speechLocale(language: string) {
  const code = language.replace(/_/g, "-");
  if (!code || code === "mix") return code ? "hi-IN" : "en-IN";
  return code.includes("-") ? code : code + "-IN";
}

let playbackId = 0;
let context: AudioContext | undefined;
let playback: AudioBufferSourceNode | undefined;
let pendingSpeech: AbortController | undefined;

// Resume during a mic or Listen tap so the response can play on mobile browsers.
function audioContext() {
  if (!context || context.state === "closed") context = new AudioContext();
  if (context.state !== "running") void context.resume().catch(() => {});
  return context;
}

export function primeVoice() {
  window.speechSynthesis?.getVoices();
}

export function stopSpeaking() {
  playbackId++;
  pendingSpeech?.abort();
  pendingSpeech = undefined;
  playback?.stop();
  playback = undefined;
  window.speechSynthesis?.cancel();
}

export async function speakReply(text: string, language: string, rate: number, failed: () => void, gemini = false) {
  stopSpeaking();
  const id = playbackId;
  if (gemini && text.length <= 900) {
    const controller = new AbortController();
    pendingSpeech = controller;
    const timer = window.setTimeout(() => controller.abort(), 28000);
    try {
      const audio = audioContext();
      const response = await fetch("/api/speech", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language }), signal: controller.signal, cache: "no-store",
      });
      if (!response.ok) throw Error("speech");
      const buffer = await audio.decodeAudioData(await response.arrayBuffer());
      if (id !== playbackId) return;
      if (audio.state !== "running") throw Error("suspended");
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(audio.destination);
      source.onended = () => {
        source.disconnect();
        if (playback === source) playback = undefined;
      };
      source.start();
      playback = source;
      return;
    } catch {
      // A brief service outage can still use a matching system voice.
      if (id !== playbackId) return;
    } finally {
      window.clearTimeout(timer);
      if (pendingSpeech === controller) pendingSpeech = undefined;
    }
  }
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) return failed();
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    const locale = speechLocale(language).toLowerCase();
    const voices = synth.getVoices();
    const voice = voices.find(v => v.lang.replace(/_/g, "-").toLowerCase() === locale) ||
      voices.find(v => v.lang.split(/[-_]/)[0].toLowerCase() === locale.split("-")[0]);
    if (gemini && voices.length && !voice) return failed();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || speechLocale(language);
    utterance.rate = rate;
    utterance.onerror = event => {
      if (id === playbackId && event.error !== "interrupted" && event.error !== "canceled") failed();
    };
    synth.speak(utterance);
  } catch {
    if (id === playbackId) failed();
  }
}

interface BrowserRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => BrowserRecognition;
const noSpeech = "I couldn’t hear that. Please try again.";
function microphoneError(code: string) {
  switch (code) {
    case "not-allowed": case "service-not-allowed": case "NotAllowedError":
      return "Microphone access is blocked. Allow it in your browser or type your question.";
    case "audio-capture": return "No microphone is available. Check your device or type your question.";
    case "no-speech": case "inaudible": return noSpeech;
    case "limit": return "Voice is busy. Try again in a minute or type your question.";
    case "network": case "provider": return "Voice couldn’t connect. Try again or type your question.";
    case "language-not-supported": return "Your browser doesn’t support voice input in this language. You can type your question.";
    default: return "Voice input is unavailable. Please try again or type your question.";
  }
}

export class MerchantMicrophone {
  private session?: AbortController;
  private finish?: () => void;
  private recognition?: BrowserRecognition;
  private finishRequested = false;
  phase: VoicePhase = "idle";

  constructor(private update: (phase: VoicePhase, message: string) => void) {}
  private show(phase: VoicePhase, message = "") {
    this.phase = phase;
    this.update(phase, message);
  }
  private release() {
    this.session?.abort();
    this.session = undefined;
    this.finish = undefined;
    const recognition = this.recognition;
    this.recognition = undefined;
    this.finishRequested = false;
    if (!recognition) return;
    recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
    try { recognition.abort(); } catch { /* The browser may already have ended the session. */ }
  }
  cancel() {
    this.release();
    this.show("idle");
  }
  dispose() {
    this.release();
    this.phase = "idle";
  }
  private async listenWithGemini({ mode, history }: VoiceContext, onTurn: (turn: VoiceTurn) => void) {
    const session = new AbortController();
    this.session = session;
    this.show("permission", "Waiting for microphone access…");
    let timer: number | undefined;
    try {
      stopSpeaking();
      const audio = await captureVoice(audioContext(), session.signal, finish => {
        this.finish = finish;
        this.show("listening", "Listening… Tap the mic to finish.");
      });
      if (this.session !== session) return;
      this.finish = undefined;
      this.show("processing", "Gemini is checking your question…");
      timer = window.setTimeout(() => session.abort(), 27000);
      const response = await fetch("/api/voice", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ mode, history: chatHistory(mode, history), audio }), signal: session.signal,
      });
      const result = await response.json();
      if (this.session !== session) return;
      if (!response.ok || result.provider !== "gemini" || !result.transcript?.trim()) {
        throw Error(result.error || "provider");
      }
      this.cancel();
      onTurn({ transcript: result.transcript, question: result.query || result.transcript,
        language: result.language, plan: result });
    } catch (error) {
      if (this.session !== session) return;
      const reason = error as Error;
      this.release();
      this.show("error", microphoneError(reason.name === "NotAllowedError" ? reason.name : reason.message));
    } finally {
      window.clearTimeout(timer);
    }
  }
  start(locale: string, onTurn: (turn: VoiceTurn) => void, cloud?: VoiceContext) {
    if (this.session) {
      this.finish?.();
      return;
    }
    if (cloud) {
      void this.listenWithGemini(cloud, onTurn);
      return;
    }
    if (this.recognition) {
      if (!this.finishRequested) {
        this.finishRequested = true;
        try { this.recognition.stop(); } catch { /* onstart retries if permission is still pending. */ }
      }
      return;
    }
    const browser = window as Window & {
      SpeechRecognition?: RecognitionConstructor;
      webkitSpeechRecognition?: RecognitionConstructor;
    };
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognition) return this.show("error", "This browser doesn’t support voice input. You can type your question.");
    try {
      stopSpeaking();
      const recognition = new Recognition();
      this.recognition = recognition;
      recognition.lang = speechLocale(locale);
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onstart = () => {
        if (this.recognition === recognition && this.finishRequested) {
          try { recognition.stop(); } catch { /* A stop is already pending. */ }
        }
      };
      recognition.onresult = ({ results }) => {
        if (this.recognition !== recognition) return;
        const transcript = Array.from(results)
          .filter(result => result.isFinal !== false)
          .map(result => result[0]?.transcript.trim())
          .filter(Boolean).join(" ");
        if (!transcript) return;
        this.cancel();
        // The capture locale is a recognition hint. Let chat infer the reply language from the transcript.
        onTurn({ transcript, question: transcript });
      };
      recognition.onerror = ({ error }) => {
        if (this.recognition !== recognition) return;
        this.release();
        this.show("error", microphoneError(error));
      };
      recognition.onend = () => {
        if (this.recognition !== recognition) return;
        this.release();
        this.show("error", noSpeech);
      };
      this.show("listening", "Listening · tap the microphone to finish");
      recognition.start();
    } catch (error) {
      this.release();
      this.show("error", microphoneError((error as Error).name));
    }
  }
}

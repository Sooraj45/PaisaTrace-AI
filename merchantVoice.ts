export interface VoiceTurn {
  transcript: string;
  question: string;
  language?: string;
}
export type VoicePhase = "idle" | "listening" | "error";

function speechLocale(language: string) {
  const code = language.replace(/_/g, "-");
  if (!code || code === "mix") return code ? "hi-IN" : "en-IN";
  return code.includes("-") ? code : code + "-IN";
}

let playbackId = 0;
export function primeVoice() {
  window.speechSynthesis?.getVoices();
}

export function stopSpeaking() {
  playbackId++;
  window.speechSynthesis?.cancel();
}

export function speakReply(text: string, language: string, rate: number, failed: () => void) {
  stopSpeaking();
  const id = playbackId;
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) return failed();
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    const locale = speechLocale(language).toLowerCase();
    const voices = synth.getVoices();
    const voice = voices.find(v => v.lang.replace(/_/g, "-").toLowerCase() === locale) ||
      voices.find(v => v.lang.split(/[-_]/)[0].toLowerCase() === locale.split("-")[0]);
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
const noSpeech = "I didn’t hear a question. Tap the microphone and try again, or type your question.";
function microphoneError(code: string) {
  switch (code) {
    case "not-allowed": case "service-not-allowed": case "NotAllowedError":
      return "Microphone access is blocked. Allow it in your browser or type your question.";
    case "audio-capture": return "No microphone is available. Check your device or type your question.";
    case "no-speech": return noSpeech;
    case "network": return "The browser’s speech service couldn’t connect. Try again or type your question.";
    case "language-not-supported": return "Your browser doesn’t support voice input in this language. You can type your question.";
    default: return "Voice input is unavailable. Please try again or type your question.";
  }
}

export class MerchantMicrophone {
  private recognition?: BrowserRecognition;
  private finishRequested = false;
  phase: VoicePhase = "idle";

  constructor(private update: (phase: VoicePhase, message: string) => void) {}
  private show(phase: VoicePhase, message = "") {
    this.phase = phase;
    this.update(phase, message);
  }
  private release() {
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
  start(locale: string, onTurn: (turn: VoiceTurn) => void) {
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

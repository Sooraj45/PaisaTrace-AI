import VoiceWorker from "./merchantVoice.worker.js?worker&inline";

export interface VoiceTurn { language: string; transcript: string; question: string }
const transcriptScripts: Record<string, string> = {
  ta: "tamil", kn: "kannada", gu: "gujarati", te: "telugu", bn: "bengali", pa: "gurmukhi",
};
async function nativeTranscript(turn: VoiceTurn): Promise<VoiceTurn> {
  const script = transcriptScripts[turn.language];
  // Whisper sometimes writes spoken Gujarati or Kannada phonetically in Devanagari.
  if (!script || !/[\u0900-\u097f]/u.test(turn.transcript)) return turn;
  const { default: sanscript } = await import("@indic-transliteration/sanscript");
  const transcript = turn.transcript.replace(/[\u0900-\u097f]+/gu, run => sanscript.t(run, "devanagari", script));
  return { ...turn, transcript };
}
export type VoicePhase = "idle" | "setup" | "loading" | "permission" | "listening" | "processing" | "uncertain" | "error";
export const modelSize = "about 300 MB";
let context: AudioContext | undefined;
let playbackId = 0;
let playing: AudioBufferSourceNode | undefined;
let fallback: Promise<any> | undefined;

export function primeVoice() {
  const Context = window.AudioContext || (window as any).webkitAudioContext;
  if (!Context) throw Error("This browser does not support microphone audio. You can type your question.");
  if (!context || context.state === "closed") context = new Context();
  if (context.state !== "running") void context.resume().catch(() => {});
  return context;
}

export function stopSpeaking() {
  playbackId++;
  window.speechSynthesis?.cancel();
  if (playing) { playing.stop(); playing = undefined; }
}

export async function speakReply(text: string, language: string, rate: number, failed: () => void) {
  stopSpeaking();
  const current = playbackId;
  const code = language === "mix" ? "hi" : language;
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const matches = voices.filter(v => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === code);
  const voice = matches.find(v => v.lang.toLowerCase() === code + "-in") ?? matches[0];
  const portable = async () => {
    try {
      const audio = primeVoice();
      fallback ??= import("@spelling-creator/spellophone/browser")
        .then(m => m.createEspeak({ cdn: "jsdelivr" }))
        .catch(e => { fallback = undefined; throw e; });
      const synth = await fallback;
      await synth.loadVoice(code);
      if (current !== playbackId) return;
      const { samples, sampleRate } = synth.synthesize(text, { voice: code, rate: Math.round(160 * rate) });
      const buffer = audio.createBuffer(1, samples.length, sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
      if (audio.state !== "running") throw Error("playback");
      const node = audio.createBufferSource();
      node.buffer = buffer;
      node.connect(audio.destination);
      node.onended = () => { node.disconnect(); if (playing === node) playing = undefined; };
      playing = node;
      node.start();
    } catch { if (current === playbackId) failed(); }
  };
  if (!voice) return portable();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = rate;
  utterance.onerror = e => {
    if (current === playbackId && e.error !== "interrupted" && e.error !== "canceled") void portable();
  };
  window.speechSynthesis.speak(utterance);
}

const modelError = "Couldn’t load voice recognition. Check your connection and available memory, or type your question.";
export class MerchantMicrophone {
  private worker?: Worker;
  private ready = false;
  private turn = 0;
  private release?: () => void;
  private finish?: () => void;
  phase: VoicePhase = "idle";

  constructor(private update: (phase: VoicePhase, message: string) => void) {}
  private show(phase: VoicePhase, message = "") {
    this.phase = phase;
    this.update(phase, message);
  }
  cancel() {
    this.turn++;
    this.release?.();
    if (this.phase === "uncertain") this.worker?.postMessage({ clear: true });
    if (this.phase === "processing" || this.phase === "loading") {
      this.worker?.terminate();
      this.worker = undefined;
      this.ready = false;
    }
    this.show("idle");
  }
  dispose() {
    this.cancel();
    this.worker?.terminate();
    this.worker = undefined;
    this.ready = false;
  }
  endRecording() { this.finish?.(); }
  retryLanguage(language: string) {
    if (this.phase !== "uncertain" || !language) return;
    this.show("processing", "Reading your question…");
    this.worker?.postMessage({ language });
  }
  async start(acceptDownload: boolean, onTurn: (result: VoiceTurn) => void) {
    if (this.phase === "listening") return this.endRecording();
    if (this.phase === "uncertain") this.cancel();
    if (!["idle", "setup", "error"].includes(this.phase)) return;
    if (!navigator.mediaDevices?.getUserMedia) return this.show("error", "Microphone access is unavailable in this browser. You can type your question.");
    if (!this.ready && !acceptDownload && localStorage.getItem("saathi-voice-model-v1") !== "ready")
      return this.show("setup", "Speak Tamil, Kannada, Gujarati, Hindi, English, Marathi, Telugu, Bengali or Punjabi. Voice needs " + modelSize + " on first use. Your recording stays on this device.");
    const token = ++this.turn;
    try {
      stopSpeaking();
      const audio = primeVoice();
      const worker = this.worker ??= new VoiceWorker({ name: "saathi-voice" });
      worker.onerror = () => {
        if (token !== this.turn) return;
        this.dispose();
        this.show("error", modelError);
      };
      if (!this.ready) {
        this.show("loading", "Loading multilingual voice…");
        await new Promise<void>((resolve, reject) => {
          worker.onmessage = ({ data }) => {
            if (token !== this.turn) return;
            if (data.error) reject(Error(modelError));
            else if (data.ready) { this.ready = true; resolve(); }
            else if (typeof data.progress === "number") this.show("loading", "Loading voice · " + data.progress + " MB");
          };
          worker.postMessage({ prepare: true });
        });
        if (token !== this.turn) return;
        localStorage.setItem("saathi-voice-model-v1", "ready");
      }
      this.show("permission", "Waiting for microphone access…");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const stopTracks = () => stream.getTracks().forEach(t => t.stop());
      if (token !== this.turn) { stopTracks(); return; }
      this.release = stopTracks;
      await audio.resume();
      if (token !== this.turn) return;
      const source = audio.createMediaStreamSource(stream);
      // Buffer only this utterance. The silent output keeps capture active in Safari.
      const capture = audio.createScriptProcessor(4096, 1, 1);
      const silent = audio.createGain();
      silent.gain.value = 0;
      const chunks: Float32Array[] = [];
      let count = 0, firstSound = -1, lastSound = 0, voiced = 0;
      this.release = () => {
        capture.onaudioprocess = null;
        source.disconnect(); capture.disconnect(); silent.disconnect();
        stopTracks();
        this.release = undefined;
        this.finish = undefined;
      };
      this.finish = () => {
        if (token !== this.turn || this.phase !== "listening") return;
        this.release?.();
        if (voiced < audio.sampleRate * 0.15) {
          this.show("error", "I didn’t hear a question. Tap the microphone and try again.");
          return;
        }
        this.show("processing", "Detecting your language…");
        const input = new Float32Array(count);
        let offset = 0;
        for (const chunk of chunks) { input.set(chunk, offset); offset += chunk.length; }
        const start = Math.max(0, firstSound - Math.floor(audio.sampleRate * 0.25));
        const end = Math.min(count, lastSound + Math.floor(audio.sampleRate * 0.25));
        const size = Math.floor((end - start) * 16000 / audio.sampleRate);
        // Offline rendering applies the browser's anti-aliasing resampler.
        const offline = new OfflineAudioContext(1, size, 16000);
        const clip = offline.createBuffer(1, end - start, audio.sampleRate);
        clip.copyToChannel(input.subarray(start, end), 0);
        const player = offline.createBufferSource();
        player.buffer = clip;
        player.connect(offline.destination);
        player.start();
        offline.startRendering().then(result => {
          if (token !== this.turn) return;
          worker.onmessage = async ({ data }) => {
            if (token !== this.turn) return;
            if (data.turn) {
              const result = await nativeTranscript(data.turn).catch(() => data.turn);
              if (token !== this.turn) return;
              this.show("idle");
              onTurn(result);
            }
            else if (data.error === "language") this.show("uncertain", "I couldn’t identify the language. Choose it for this recording or tap the microphone to try again.");
            else if (data.error) this.show("error", data.error === "inaudible" ? "I couldn’t hear that clearly. Please try again." : modelError);
          };
          const pcm = result.getChannelData(0).slice();
          worker.postMessage({ audio: pcm }, [pcm.buffer]);
        }).catch(() => { if (token === this.turn) this.show("error", "Couldn’t read the recording. Please try again."); });
      };
      this.show("listening", "Listening · tap the microphone to finish");
      capture.onaudioprocess = event => {
        const chunk = event.inputBuffer.getChannelData(0).slice();
        chunks.push(chunk);
        count += chunk.length;
        let power = 0;
        for (const sample of chunk) power += sample * sample;
        if (power / chunk.length > 0.00005) {
          if (firstSound < 0) firstSound = count - chunk.length;
          lastSound = count;
          voiced += chunk.length;
        }
        if (count >= 22 * audio.sampleRate || (!lastSound && count >= 6 * audio.sampleRate) ||
            (lastSound && count - lastSound > 1.35 * audio.sampleRate)) this.endRecording();
      };
      source.connect(capture); capture.connect(silent); silent.connect(audio.destination);
    } catch (error) {
      if (token !== this.turn) return;
      this.release?.();
      const denied = (error as Error).name === "NotAllowedError";
      this.show("error", denied ? "Microphone access is blocked. Allow it in your browser or type your question." :
        this.phase === "loading" ? modelError : "The microphone couldn’t start. Check your device or type your question.");
    }
  }
}

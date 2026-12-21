const sampleRate = 16_000;
const maxSeconds = 25;

async function encodeWav(samples: Float32Array, inputRate: number) {
  const frames = Math.max(1, Math.floor(samples.length * sampleRate / inputRate));
  const offline = new OfflineAudioContext(1, frames, sampleRate);
  const input = offline.createBuffer(1, samples.length, inputRate);
  input.getChannelData(0).set(samples);
  const source = offline.createBufferSource();
  source.buffer = input;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const pcm = rendered.getChannelData(0);
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const header = new DataView(bytes.buffer);
  const tag = (offset: number, label: string) => {
    for (let i = 0; i < label.length; i++) bytes[offset + i] = label.charCodeAt(i);
  };
  tag(0, "RIFF");
  header.setUint32(4, bytes.length - 8, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  tag(36, "data");
  header.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const value = Math.min(1, Math.max(-1, pcm[i]));
    header.setInt16(44 + 2 * i, Math.round(value * (value < 0 ? 32768 : 32767)), true);
  }
  const pieces: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) {
    pieces.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  }
  return btoa(pieces.join(""));
}

export function captureVoice(
  context: AudioContext,
  signal: AbortSignal,
  onListening: (finish: () => void) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    let done = false, finishing = false;
    let stream: MediaStream | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let capture: ScriptProcessorNode | undefined;
    let silent: GainNode | undefined;
    let timer: number | undefined;
    const chunks: Float32Array[] = [];
    let count = 0, voiced = 0, lastSound = 0, firstSound = -1;
    const rate = context.sampleRate;
    const release = () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", stopIfHidden);
      if (capture) capture.onaudioprocess = null;
      source?.disconnect();
      capture?.disconnect();
      silent?.disconnect();
      for (const track of stream?.getTracks() || []) {
        track.onended = null;
        track.stop();
      }
      stream = undefined;
    };
    const fail = (reason: unknown) => {
      if (done) return;
      done = true;
      release();
      signal.removeEventListener("abort", abort);
      reject(reason);
    };
    const abort = () => fail(new DOMException("Recording cancelled", "AbortError"));
    const stopIfHidden = () => {
      if (document.hidden) fail(Error("recording-hidden"));
    };
    const finish = () => {
      if (done || finishing) return;
      finishing = true;
      release();
      if (voiced < rate * 0.15) return fail(Error("no-speech"));
      const recording = new Float32Array(count);
      let offset = 0;
      for (const chunk of chunks) {
        recording.set(chunk, offset);
        offset += chunk.length;
      }
      const padding = Math.floor(rate * 0.25);
      const clip = recording.subarray(Math.max(0, firstSound - padding), Math.min(count, lastSound + padding));
      encodeWav(clip, rate).then(wav => {
        if (done) return;
        done = true;
        signal.removeEventListener("abort", abort);
        resolve(wav);
      }, fail);
    };
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) throw Error("microphone-unavailable");
      timer = window.setTimeout(() => fail(Error("microphone-timeout")), 30_000);
      const acquired = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true },
      });
      stopIfHidden();
      if (done) {
        acquired.getTracks().forEach(track => track.stop());
        return;
      }
      stream = acquired;
      document.addEventListener("visibilitychange", stopIfHidden);
      for (const track of stream.getAudioTracks()) track.onended = finish;
      if (context.state !== "running") await context.resume();
      if (done || finishing) return;
      source = context.createMediaStreamSource(stream);
      capture = context.createScriptProcessor(2048, 1, 1);
      // Safari requires the capture graph to reach an output. Keep that output silent.
      silent = context.createGain();
      silent.gain.value = 0;
      capture.onaudioprocess = event => {
        if (done || finishing) return;
        const input = event.inputBuffer.getChannelData(0);
        const chunk = input.slice(0, Math.min(input.length, maxSeconds * rate - count));
        chunks.push(chunk);
        count += chunk.length;
        let power = 0;
        for (const sample of chunk) power += sample * sample;
        if (power > chunk.length * 0.00005) {
          if (firstSound < 0) firstSound = count - chunk.length;
          voiced += chunk.length;
          lastSound = count;
        }
        if (count >= maxSeconds * rate || (!lastSound && count >= 7 * rate) ||
            (lastSound && count - lastSound >= 1.5 * rate)) finish();
      };
      source.connect(capture);
      capture.connect(silent);
      silent.connect(context.destination);
      window.clearTimeout(timer);
      timer = window.setTimeout(finish, maxSeconds * 1000);
      onListening(finish);
    }
    void start().catch(fail);
  });
}

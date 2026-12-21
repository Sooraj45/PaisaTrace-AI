import { createEspeak, encodeWav } from "@spelling-creator/spellophone/node";
import { languages } from "./merchant-dialogue.mjs";
import { maxAudioBytes, synthesizeSpeech, validateSpeech } from "./merchant-speech.mjs";

// A server-side backup also works on phones without an installed voice for this language.
// Leave invalid requests, credential errors and Saathi's own rate limits untouched.
let backupVoice;
const rupees = {
  en: "rupees", hi: "रुपये", kn: "ರೂಪಾಯಿ", ta: "ரூபாய்", gu: "રૂપિયા",
  mr: "रुपये", te: "రూపాయలు", bn: "রুপি", pa: "ਰੁਪਏ",
};
export async function renderSpeech(input, config, send = fetch) {
  try {
    return { audio: await synthesizeSpeech(input, config, send), engine: "gemini" };
  } catch (error) {
    if (error.message !== "limit" && error.message !== "provider") throw error;
    const { text, language } = validateSpeech(input);
    backupVoice ??= createEspeak({ languages }).catch(e => { backupVoice = undefined; throw e; });
    const voice = await backupVoice;
    const spoken = text.replace(/₹\s*(\d(?:,?\d)*(?:\.\d+)?)/g,
      (_, amount) => amount.replaceAll(",", "") + " " + rupees[language]);
    const { samples, sampleRate } = voice.synthesize(spoken, {
      voice: language, rate: 155, ssml: false, phonemes: false,
    });
    if (!samples.length || samples.byteLength + 44 > maxAudioBytes) throw error;
    return { audio: encodeWav(samples, sampleRate), engine: "server" };
  }
}

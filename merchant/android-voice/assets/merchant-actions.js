(() => {
  "use strict";
  if (window !== window.top || location.origin !== "https://saathi-merchant.netlify.app") return;
  const handshake = "__SAATHI_NONCE__";
  function attach(event) {
    if (event.data !== handshake || !event.ports || event.ports.length !== 1) return;
    window.removeEventListener("message", attach);
    const port = event.ports[0];
    const pending = new Map();
    let sequence = 0;
    port.onmessage = ({data}) => {
      const result = JSON.parse(data);
      const promise = pending.get(result.id);
      if (!promise) return;
      pending.delete(result.id);
      if (result.ok) promise.resolve(result.value);
      else promise.reject(new Error(result.value || "Action unavailable"));
    };
    function invoke(action, details = {}) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, {resolve, reject});
        try { port.postMessage(JSON.stringify({id, action, ...details})); }
        catch (error) { pending.delete(id); reject(error); }
      });
    }
    function gesture() {
      return !navigator.userActivation || navigator.userActivation.isActive;
    }

    // Only “Speak language” uses the system picker. Gemini chat captures audio via getUserMedia.
    class AndroidRecognition {
      start() {
        const allowed = gesture() && /^#\/language(?:[/?]|$)/.test(location.hash);
        const request = allowed ? invoke("listen") : Promise.reject();
        request.then(transcript => {
          if (this.onresult) this.onresult({results:[[{transcript}]]});
        }, () => { if (this.onerror) this.onerror({error:"not-allowed"}); });
      }
    }
    Object.defineProperty(window, "SpeechRecognition", {configurable:true, value:AndroidRecognition});
    if (!navigator.share) {
      Object.defineProperty(navigator, "share", {configurable:true, value:({text}) => {
        if (!gesture() || typeof text !== "string") return Promise.reject(new Error("Tap Share first"));
        return invoke("share", {text});
      }});
    }

    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance ||
        !window.speechSynthesis.getVoices().length) {
      class AndroidUtterance { constructor(text) { this.text = text; } }
      const synthesis = new EventTarget();
      let voices = [];
      synthesis.getVoices = () => voices.slice();
      synthesis.cancel = () => { invoke("stopSpeaking").catch(() => {}); };
      synthesis.speak = item => {
        invoke("speak", {text:item.text, lang:item.lang || "en-IN", rate:item.rate || 1})
          .catch(() => { if (item.onerror) item.onerror({error:"voice-unavailable"}); });
      };
      Object.defineProperty(window, "SpeechSynthesisUtterance", {configurable:true, value:AndroidUtterance});
      Object.defineProperty(window, "speechSynthesis", {configurable:true, value:synthesis});
      invoke("voices").then(tags => {
        voices = tags.map(lang => ({lang, name:lang}));
        synthesis.dispatchEvent(new Event("voiceschanged"));
      }).catch(() => {});
    }

    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function() {
      if (this.download !== "saathi.json" || !this.href.startsWith("blob:" + location.origin + "/") || !gesture()) {
        return originalClick.call(this);
      }
      const source = this.href;
      // Export only this app-generated file to a user-selected destination.
      (async () => {
        let started = false;
        try {
          const blob = await (await fetch(source)).blob();
          await invoke("beginExport", {size:blob.size});
          started = true;
          for (let offset = 0; offset < blob.size; offset += 32768) {
            const bytes = new Uint8Array(await blob.slice(offset, offset + 32768).arrayBuffer());
            await invoke("exportChunk", {data:btoa(String.fromCharCode(...bytes))});
          }
          await invoke("saveExport");
        } catch (_) {
          if (started) await invoke("discardExport").catch(() => {});
        } finally { URL.revokeObjectURL(source); }
      })();
    };
  }
  window.addEventListener("message", attach);
})();

import React, { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import sticker from "./demo-upi-sticker.jpg";
import soundBox from "./demo-sound-box.jpg";

const demoPrefix = "SAATHI:SHOP:";

function describeCode(value: string, id: string, shop: string) {
  if (value === demoPrefix + id) return "Demo sticker matches " + shop + ".";
  if (value.startsWith(demoPrefix)) return "This demo sticker belongs to a different shop.";
  try {
    const url = new URL(value);
    const address = url.searchParams.get("pa");
    if (url.protocol === "upi:" && url.hostname === "pay" && address && /^[^\s@]+@[^\s@]+$/.test(address)) {
      return "UPI sticker read. Payee address: " + address.slice(0, 160);
    }
  } catch { /* QR codes can also contain plain text. */ }
  return "QR code read. Scan a UPI sticker or a Saathi demo sticker.";
}

function Scanner({ id, shop, close }: { id: string; shop: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(true);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const player = video.current!;
    const stop = () => {
      closed = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      if (stream && player.srcObject === stream) player.srcObject = null;
    };
    const finish = (text: string) => {
      if (closed) return;
      stop();
      setMessage(text);
      setActive(false);
    };
    const onHidden = () => { if (document.hidden) finish("Camera paused. Scan again when you are ready."); };
    document.addEventListener("visibilitychange", onHidden);
    async function start() {
      setActive(true);
      setMessage("Allow camera access to scan the sticker.");
      if (!navigator.mediaDevices?.getUserMedia) {
        finish("Camera access is unavailable in this browser. Open the secure portal on a camera-enabled device.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
        if (closed) { stop(); return; }
        player.srcObject = stream;
        stream.getVideoTracks()[0]?.addEventListener("ended", () => finish("Camera disconnected. Reconnect it and try again."), {once:true});
        await player.play();
        if (closed) return;
        const { default: decode } = await import("jsqr");
        if (closed) return;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) { finish("The camera preview could not be processed."); return; }
        setMessage("Point the camera at the QR code and hold it steady.");
        const read = () => {
          if (closed) return;
          try {
            if (player.readyState >= 2 && player.videoWidth && player.videoHeight) {
              const scale = Math.min(1, 800 / Math.max(player.videoWidth, player.videoHeight));
              canvas.width = Math.max(1, Math.round(player.videoWidth * scale));
              canvas.height = Math.max(1, Math.round(player.videoHeight * scale));
              ctx.drawImage(player, 0, 0, canvas.width, canvas.height);
              const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = decode(pixels.data, pixels.width, pixels.height);
              if (code) { finish(describeCode(code.data, id, shop)); return; }
            }
            timer = setTimeout(read, 180);
          } catch { finish("Could not read the camera frame. Try scanning again."); }
        };
        read();
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        finish(name === "NotAllowedError" ? "Camera permission was denied. Allow camera access in your browser and try again."
          : name === "NotFoundError" ? "No camera was found on this device."
          : "Could not start the scanner. Check the camera connection and try again.");
      }
    }
    void start();
    return () => { document.removeEventListener("visibilitychange", onHidden); stop(); };
  }, [attempt, id, shop]);
  return <dialog ref={dialog} className="cl-scanner" aria-labelledby="cl-scanner-title" onCancel={close}>
    <header><h2 id="cl-scanner-title">Scan QR sticker</h2><button type="button" aria-label="Close scanner" onClick={close}><X size={20}/></button></header>
    <p>{shop}</p>
    <video ref={video} muted playsInline hidden={!active} aria-label="Camera preview"/>
    <p role="status">{message}</p>
    {!active && <button type="button" className="op-secondary" onClick={() => setAttempt(n => n + 1)}><Camera size={16}/> Scan again</button>}
  </dialog>;
}

export default function ShopProducts({ id, shop, products }: { id: string; shop: string; products: string[] }) {
  const [scanning, setScanning] = useState(false);
  const hasSticker = products.includes("UPI Sticker");
  return <section className="cl-equipment" aria-label="Assigned products">
    <h3>Assigned products</h3>
    <div className="cl-products cl-equipment-grid">
      {hasSticker && <figure><div className="cl-product-image"><div className="cl-product-square">
        <img src={sticker} alt="Demo UPI QR sticker"/>
        <QRCodeSVG className="cl-sticker-code" value={demoPrefix + id} level="M" marginSize={4} aria-label={"Demo QR for " + shop}/>
      </div></div><figcaption><span>UPI Sticker</span><small>Demo photo</small></figcaption></figure>}
      {products.includes("Sound Box") && <figure><div className="cl-product-image"><div className="cl-product-square">
        <img src={soundBox} alt="Demo payment sound box"/>
      </div></div><figcaption><span>Sound Box</span><small>Demo photo</small></figcaption></figure>}
      {!products.length && <small>No products assigned</small>}
    </div>
    {hasSticker && <button type="button" className="op-secondary cl-scan-button" onClick={() => setScanning(true)}><Camera size={16}/> Scan QR sticker</button>}
    {scanning && <Scanner id={id} shop={shop} close={() => setScanning(false)}/>}
  </section>;
}

import React, { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
export type StickerCapture = { payee: string; photo: string };
export type Equipment = { upiSticker?: StickerCapture | null; soundBoxPhoto?: string };

function readPayee(value: string) {
  try {
    const url = new URL(value);
    const addresses = url.searchParams.getAll("pa");
    const payee = addresses[0] || "";
    if (url.protocol === "upi:" && url.host.toLowerCase() === "pay" && !url.username && !url.password &&
        addresses.length === 1 && payee.length <= 160 && /^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(payee)) return payee;
  } catch { /* Plain text is also a possible QR payload. */ }
  return "";
}

function equipmentPhoto(source: HTMLVideoElement | HTMLCanvasElement, x: number, y: number, width: number, height: number) {
  if (width <= 0 || height <= 0) throw Error("Wait for the camera preview.");
  const canvas = document.createElement("canvas");
  for (const side of [720, 520, 360]) {
    const scale = Math.min(1, side / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d")!.drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL("image/jpeg", .8);
    if (jpeg.length <= 250000) return jpeg;
  }
  throw Error("Move closer and retake the photo.");
}

type CameraProps = { shop: string; close: () => void } & (
  { mode: "sticker"; attach: (value: StickerCapture) => void } |
  { mode: "box" | "store"; attach: (photo: string) => void }
);
export function Scanner(props: CameraProps) {
  const { shop, close, mode } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(true);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState<StickerCapture | null>(null);
  const shutter = useRef<() => void>(() => {});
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
      setReady(false);
      setPreview(null);
      setMessage("Allow camera access to continue.");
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
        if (mode !== "sticker") {
          setMessage(mode === "store" ? "Frame the shop counter with the UPI QR stand and sound box together." : "Frame the sound box, then take its photo.");
          shutter.current = () => {
            if (closed) return;
            try {
              const photo = equipmentPhoto(player, 0, 0, player.videoWidth, player.videoHeight);
              setPreview({ photo, payee: "" });
              finish(mode === "store" ? "Check that both devices are visible. This will be the shop’s main photo." : "Review the sound box photo.");
            } catch { setMessage("Wait for a clear preview and try again."); }
          };
          setReady(true);
          return;
        }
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
              if (code) {
                const payee = readPayee(code.data);
                if (!payee) { finish("Scan the actual UPI payment sticker showing the shop’s payee address."); return; }
                const corners = [code.location.topLeftCorner, code.location.topRightCorner, code.location.bottomLeftCorner, code.location.bottomRightCorner];
                const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
                const pad = Math.ceil(Math.max(Math.max(...xs)-Math.min(...xs), Math.max(...ys)-Math.min(...ys)) * .15);
                const x = Math.max(0, Math.floor(Math.min(...xs))-pad), y = Math.max(0, Math.floor(Math.min(...ys))-pad);
                const width = Math.min(canvas.width, Math.ceil(Math.max(...xs))+pad)-x;
                const height = Math.min(canvas.height, Math.ceil(Math.max(...ys))+pad)-y;
                setPreview({ payee, photo: equipmentPhoto(canvas, x, y, width, height) });
                finish("Confirm the payee address: " + payee);
                return;
              }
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
  }, [attempt, shop, mode]);
  return <dialog ref={dialog} className="cl-scanner" aria-labelledby="cl-scanner-title" onCancel={close}>
    <header><h2 id="cl-scanner-title">{mode==="store"?"Store camera":mode==="box"?"Sound box camera":"Scan QR sticker"}</h2><button type="button" aria-label="Close scanner" onClick={close}><X size={20}/></button></header>
    <p>{shop}</p>
    <video ref={video} muted playsInline hidden={!active} aria-label="Camera preview"/>
    {preview && <img className="cl-capture-preview" src={preview.photo} alt={mode==="store"?"Store photo preview":mode==="box"?"Sound box photo preview":"Scanned sticker preview"}/>}
    <p role="status">{message}</p>
    {active && mode!=="sticker" && ready && <button type="button" className="op-primary" onClick={()=>shutter.current()}>Take photo</button>}
    {preview && props.mode!=="sticker" && <button type="button" className="op-primary" onClick={()=>props.attach(preview.photo)}>{mode==="store"?"Use as main photo":"Use photo"}</button>}
    {preview && props.mode==="sticker" && <button type="button" className="op-primary" onClick={()=>props.attach(preview)}>Use sticker</button>}
    {!active && <button type="button" className="op-secondary" onClick={() => setAttempt(n => n + 1)}><Camera size={16}/> {mode==="sticker"?"Scan again":"Retake photo"}</button>}
  </dialog>;
}

export default function ShopProducts({ upiSticker, soundBoxPhoto }: Equipment) {
  if (!upiSticker && !soundBoxPhoto) return null;
  return <details className="cl-saved-equipment">
    <summary>View saved equipment</summary>
    {upiSticker && <figure><img src={upiSticker.photo} alt="Scanned UPI sticker"/>
      <figcaption>UPI payee <strong className="cl-payee">{upiSticker.payee}</strong></figcaption></figure>}
    {soundBoxPhoto && <figure><img src={soundBoxPhoto} alt="Registered sound box"/><figcaption>Sound box photo</figcaption></figure>}
  </details>;
}

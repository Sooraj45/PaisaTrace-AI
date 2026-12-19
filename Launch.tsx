import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  ChevronRight,
  Languages,
  Landmark,
  Mic,
  Sparkle,
  Volume2,
  Zap,
} from "lucide-react";
import { Orb, reducedMotion } from "./ui";
import { PaytmMark } from "./PaytmMark";
import { launchCopy } from "./launchCopy";
import "./launch.css";

type Translate = (key: string) => string;
type LaunchProps = {
  locale: string;
  languages: React.ReactNode;
  t: Translate;
  onFinish: () => void;
};

function IntroArtwork({
  index,
  question,
  t,
}: {
  index: number;
  question: string;
  t: Translate;
}) {
  return (
    <div className="illustration" aria-hidden="true">
      <div className="introRings" />
      <Sparkle className="glint glintLeft" fill="currentColor" />
      <Sparkle className="glint glintRight" fill="currentColor" />
      <div className="introStage">
        {index === 0 ? (
          <>
            <div className="voiceAura">
              <Orb />
            </div>
            <div className="voiceWave">
              {[
                9, 19, 11, 27, 44, 21, 53, 34, 15, 38, 24, 12, 32, 59, 27, 48,
                23, 17, 31, 14, 7,
              ].map((h, i) => (
                <i
                  key={i}
                  style={{ height: h + "%", animationDelay: -i * 0.136 + "s" }}
                />
              ))}
            </div>
            <div className="spoken">
              <Mic size={17} />
              <span>{question}</span>
            </div>
            <div className="spokenAnswer">
              <span>
                <small>{t("Sales today")}</small>
                <strong>₹8,450</strong>
              </span>
              <i>
                <Volume2 size={21} />
              </i>
            </div>
          </>
        ) : index === 1 ? (
          <>
            <div className="bankPaper">
              <i>
                <Landmark size={28} />
              </i>
              <small>{t("Sales today")}</small>
              <strong>₹8,450</strong>
              <div className="deduction">
                <span>{t("Fees on deposits")}</span>
                <b>−₹50</b>
              </div>
              <div className="deduction">
                <span>{t("Refunds")}</span>
                <b>−₹100</b>
              </div>
            </div>
            <div className="credited">
              <i>
                <Check size={21} strokeWidth={3} />
              </i>
              <span>
                <small>{t("Received")}</small>
                <strong>₹8,300</strong>
              </span>
            </div>
            <div className="rupeeCoin">₹</div>
          </>
        ) : (
          <>
            <div className="introBook">
              <div className="binding">
                {[1, 2, 3, 4, 5, 6].map((x) => (
                  <i key={x} />
                ))}
              </div>
              <strong>{t("Khata")}</strong>
              <div>
                <i>AP</i>
                <span>Anita</span>
                <b>₹400</b>
              </div>
              <div>
                <i>VS</i>
                <span>Vijay</span>
                <b>₹650</b>
              </div>
              <div>
                <i>MJ</i>
                <span>Meena</span>
                <b>₹900</b>
              </div>
            </div>
            <div className="introBell">
              <BellRing size={34} fill="#ffce5f" />
              <i />
            </div>
            <div className="nextDue">
              <i>
                <Zap size={22} fill="currentColor" />
              </i>
              <span>
                <small>{t("Electricity")}</small>
                <strong>₹1,240</strong>
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Launch({ locale, languages, t, onFinish }: LaunchProps) {
  const [opening, setOpening] = useState(true);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const start = useRef<{ x: number; y: number } | null>(null);
  const copy = launchCopy[locale] || launchCopy.en;
  const last = index === copy.slides.length - 1;
  useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(
      () => setOpening(false),
      reducedMotion() ? 850 : 2050,
    );
    return () => window.clearTimeout(timer);
  }, [opening]);
  function move(to: number) {
    if (to === index || to < 0 || to >= copy.slides.length) return;
    setDirection(to > index ? 1 : -1);
    setIndex(to);
  }
  if (opening)
    return (
      <button
        type="button"
        className="logoOpening"
        onClick={() => setOpening(false)}
        aria-label={"Paytm · " + copy.next}
      >
        <span className="logoWaves" aria-hidden="true" />
        <PaytmMark />
        <span className="openingCaption">
          Saathi <span>·</span> Prototype
        </span>
      </button>
    );
  return (
    <div
      className="welcome"
      data-slide={index + 1}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLSelectElement) return;
        if (event.key === "ArrowLeft") move(index - 1);
        if (event.key === "ArrowRight") move(index + 1);
      }}
    >
      <div className="introTop">
        <div className="identity">
          <Orb />
          <span>
            Saathi<small>by Paytm (Prototype)</small>
          </span>
        </div>
        <label className="introLanguage">
          <Languages size={19} />
          {languages}
        </label>
        <button type="button" className="skipTour" onClick={onFinish}>
          {copy.skip}
          <ChevronRight size={15} />
        </button>
      </div>
      <div
        className="storyViewport"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          start.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerCancel={() => (start.current = null)}
        onPointerUp={(event) => {
          if (!start.current) return;
          const delta = event.clientX - start.current.x,
            dy = event.clientY - start.current.y;
          if (Math.abs(delta) > 42 && Math.abs(delta) > 1.5 * Math.abs(dy))
            move(index + (delta < 0 ? 1 : -1));
          start.current = null;
        }}
      >
        <div className="storyBody" key={index} data-dir={direction}>
          <IntroArtwork index={index} question={copy.question} t={t} />
          <div className="storyCopy" aria-live="polite" aria-atomic="true">
            <h1>{copy.slides[index][0]}</h1>
            <p>{copy.slides[index][1]}</p>
          </div>
        </div>
      </div>
      <div className="introBottom">
        <div className="introPages">
          {copy.slides.map(([label], i) => (
            <button
              type="button"
              key={i}
              onClick={() => move(i)}
              aria-current={i === index ? "step" : undefined}
              aria-label={i + 1 + " / 3 · " + label}
            >
              <span />
            </button>
          ))}
        </div>
        <div className="introButtons">
          {index > 0 && (
            <button
              type="button"
              className="introBack"
              onClick={() => move(index - 1)}
              aria-label={t("Back")}
            >
              <ArrowLeft size={21} />
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => (last ? onFinish() : move(index + 1))}
          >
            {last ? copy.start : copy.next}
            <ArrowRight size={20} />
          </button>
        </div>
        <small>{t("Demo money only")}</small>
      </div>
    </div>
  );
}

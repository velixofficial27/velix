"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const MIN_VISIBLE_MS = 1300;
const MAX_VISIBLE_MS = 2400;
const EXIT_MS = 650;
const splashEvent = "velix-show-splash";

export function showSiteSplash() {
  window.dispatchEvent(new Event(splashEvent));
}

export function SiteSplash() {
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState(false);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startedAt = performance.now();
    let minTimer = 0;
    let exitTimer = 0;
    let locked = false;

    const previousOverflow = document.body.style.overflow;
    const lock = () => {
      if (!locked) {
        document.body.style.overflow = "hidden";
        locked = true;
      }
    };
    const unlock = () => {
      if (locked) {
        document.body.style.overflow = previousOverflow;
        locked = false;
      }
    };

    const dismiss = (wait: number) => {
      lock();
      window.clearTimeout(minTimer);
      window.clearTimeout(exitTimer);
      minTimer = window.setTimeout(() => {
        setLeaving(true);
        exitTimer = window.setTimeout(() => {
          unlock();
          setDone(true);
        }, reduced ? 150 : EXIT_MS);
      }, Math.max(wait, 0));
    };

    let maxTimer = 0;
    const onLoad = () => {
      window.clearTimeout(maxTimer);
      const elapsed = performance.now() - startedAt;
      dismiss((reduced ? 150 : MIN_VISIBLE_MS) - elapsed);
    };

    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    maxTimer = window.setTimeout(onLoad, MAX_VISIBLE_MS);

    const onShow = () => {
      window.clearTimeout(maxTimer);
      window.clearTimeout(minTimer);
      window.clearTimeout(exitTimer);
      setLeaving(false);
      setDone(false);
      setCycle((value) => value + 1);
      dismiss(reduced ? 150 : MIN_VISIBLE_MS);
    };
    window.addEventListener(splashEvent, onShow);

    return () => {
      window.removeEventListener("load", onLoad);
      window.removeEventListener(splashEvent, onShow);
      window.clearTimeout(maxTimer);
      window.clearTimeout(minTimer);
      window.clearTimeout(exitTimer);
      unlock();
    };
  }, []);

  if (done) return null;

  return (
    <div
      key={cycle}
      className={`site-splash${leaving ? " is-leaving" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="جارٍ تجهيز الموقع"
    >
      <div className="site-splash-inner">
        <span className="site-splash-halo" aria-hidden="true" />
        <Image
          src="/velix-wordmark.png"
          alt="Velix"
          width={1000}
          height={1000}
          priority
          className="site-splash-logo"
        />
      </div>
    </div>
  );
}

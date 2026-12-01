"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    grecaptcha?: {
      render: (
        el: HTMLElement,
        opts: { sitekey: string; callback: (token: string) => void }
      ) => number;
    };
    onRecaptchaLoad?: () => void;
  }
}

type Props = {
  siteKey: string;
  onToken: (token: string) => void;
};

export function RecaptchaWidget({ siteKey, onToken }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendered = useRef(false);

  useEffect(() => {
    function render() {
      if (rendered.current || !containerRef.current || !window.grecaptcha) return;
      rendered.current = true;
      window.grecaptcha.render(containerRef.current, {
        sitekey: siteKey,
        callback: onToken,
      });
    }

    if (window.grecaptcha) {
      render();
      return;
    }

    const prev = window.onRecaptchaLoad;
    window.onRecaptchaLoad = () => {
      prev?.();
      render();
    };

    if (!document.getElementById("recaptcha-script")) {
      const s = document.createElement("script");
      s.id = "recaptcha-script";
      s.src = "https://www.google.com/recaptcha/api.js?onload=onRecaptchaLoad&render=explicit";
      s.async = true;
      document.body.appendChild(s);
    }
  }, [siteKey, onToken]);

  return <div ref={containerRef} className="mb-4 flex justify-center" />;
}

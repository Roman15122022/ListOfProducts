import { useEffect, useRef, useState } from "react";

import { formatVoiceInput } from "./voiceInput";

interface VoiceRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => VoiceRecognition;
type VoiceStatus = "timeout" | "listening" | "retryRussian" | "denied" | "failed" | "noSpeech" | "network" | null;

const browser = window as Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};
const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

export const useVoiceInput = (onProducts: (products: string) => void) => {
  const activeSession = useRef<VoiceRecognition | null>(null);
  const [status, setStatus] = useState<VoiceStatus>(null);

  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => {
    const cancel = () => {
      const session = activeSession.current;
      activeSession.current = null;
      window.clearTimeout(timeout.current);
      session?.abort();
    };
    const leave = () => {
      cancel();
      setStatus(null);
    };
    const handleVisibility = () => {
      if (document.hidden) leave();
    };

    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", handleVisibility);
      cancel();
    };
  }, []);

  const handleTimeout = () => {
    const session = activeSession.current;
    if (!session) return;
    activeSession.current = null;
    setStatus("timeout");
    session.abort();
  };

  const toggle = (language: string) => {
    if (!Recognition) return;

    try {
      if (activeSession.current) {
        window.clearTimeout(timeout.current);
        timeout.current = window.setTimeout(handleTimeout, 4000);
        activeSession.current.stop();
        return;
      }

      const session = new Recognition();
      session.continuous = false;
      session.interimResults = false;
      session.lang = language === "uk-UA" && status === "retryRussian" ? "ru-RU" : language;
      const noMatchStatus = session.lang === "uk-UA" ? "retryRussian" : "noSpeech";
      activeSession.current = session;
      setStatus("listening");

      const finish = (nextStatus: VoiceStatus) => {
        if (activeSession.current !== session) return;
        activeSession.current = null;
        window.clearTimeout(timeout.current);
        setStatus(nextStatus);
      };

      session.onresult = ({ results }) => {
        if (activeSession.current !== session) return;
        const products = formatVoiceInput(results[0]?.[0]?.transcript ?? "");
        if (products) onProducts(products);
        finish(products ? null : noMatchStatus);
      };
      session.onerror = ({ error }) => {
        if (error === "not-allowed" || error === "service-not-allowed") {
          finish("denied");
        } else if (error === "no-speech") {
          finish(noMatchStatus);
        } else if (error === "language-not-supported" && session.lang === "uk-UA") {
          finish("retryRussian");
        } else {
          finish(error === "network" ? "network" : "failed");
        }
      };
      session.onend = () => finish(noMatchStatus);
      timeout.current = window.setTimeout(handleTimeout, 20000);
      session.start();
    } catch (error) {
      window.clearTimeout(timeout.current);
      const session = activeSession.current;
      activeSession.current = null;
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      setStatus(denied ? "denied" : "failed");
      session?.abort();
    }
  };

  return {
    supported: Boolean(Recognition),
    listening: status === "listening",
    status,
    toggle,
    clearError: () => {
      if (!activeSession.current) setStatus(null);
    },
  };
};

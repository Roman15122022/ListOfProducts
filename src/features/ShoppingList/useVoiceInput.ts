import { useEffect, useRef, useState } from "react";

import { formatVoiceInput } from "./voiceInput";

interface VoiceRecognition {
  lang: string;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => VoiceRecognition;
type VoiceStatus = "listening" | "denied" | "failed" | "noSpeech" | "network" | null;

const browser = window as Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};
const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

export const useVoiceInput = (onProducts: (products: string) => void) => {
  const activeSession = useRef<VoiceRecognition | null>(null);
  const [status, setStatus] = useState<VoiceStatus>(null);

  useEffect(() => () => {
    const session = activeSession.current;
    activeSession.current = null;
    session?.abort();
  }, []);

  const toggle = (language: string) => {
    if (!Recognition) return;

    try {
      if (activeSession.current) {
        activeSession.current.stop();
        return;
      }

      const session = new Recognition();
      session.lang = language;
      activeSession.current = session;
      setStatus("listening");

      const finish = (nextStatus: VoiceStatus) => {
        if (activeSession.current !== session) return;
        activeSession.current = null;
        setStatus(nextStatus);
      };

      session.onresult = ({ results }) => {
        if (activeSession.current !== session) return;
        const products = formatVoiceInput(results[0]?.[0]?.transcript ?? "");
        if (products) onProducts(products);
        finish(products ? null : "noSpeech");
      };
      session.onerror = ({ error }) => {
        if (error === "not-allowed" || error === "service-not-allowed") {
          finish("denied");
        } else if (error === "no-speech") {
          finish("noSpeech");
        } else {
          finish(error === "network" ? "network" : "failed");
        }
      };
      session.onend = () => finish("noSpeech");
      session.start();
    } catch {
      const session = activeSession.current;
      activeSession.current = null;
      setStatus("failed");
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

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { prepareAudio, type Attachment } from "./media";

export function VoiceRecorder({
  ukrainian,
  onReady,
  onFailure,
  onBusy,
}: {
  ukrainian: boolean;
  onReady: (audio: Attachment) => void;
  onFailure: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const active = useRef<MediaRecorder | null>(null);
  const generation = useRef(0);
  const [phase, setPhase] = useState<"idle" | "waiting" | "recording">("idle");

  useEffect(() => {
    const cancel = () => {
      generation.current++;
      active.current?.stream.getTracks().forEach((track) => track.stop());
      active.current = null;
      setPhase("idle");
      onBusy(false);
    };
    const hide = () => {
      if (document.hidden) cancel();
    };
    window.addEventListener("pagehide", cancel);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", cancel);
      document.removeEventListener("visibilitychange", hide);
      cancel();
    };
  }, [onBusy]);

  const record = async () => {
    if (active.current) {
      if (active.current.state === "recording") active.current.stop();
      return;
    }
    const attempt = ++generation.current;
    let stream: MediaStream | undefined;
    setPhase("waiting");
    onBusy(true);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation.current !== attempt) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      active.current = recorder;
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.start();
      setPhase("recording");
      const timer = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 60000);
      recorder.onstop = async () => {
        window.clearTimeout(timer);
        recorder.stream.getTracks().forEach((track) => track.stop());
        if (generation.current !== attempt) return;
        setPhase("waiting");
        try {
          const audio = await prepareAudio(new Blob(chunks, { type: recorder.mimeType }));
          if (generation.current === attempt) onReady(audio);
        } catch {
          if (generation.current === attempt) onFailure();
        } finally {
          if (generation.current === attempt) {
            active.current = null;
            setPhase("idle");
            onBusy(false);
          }
        }
      };
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (generation.current === attempt) {
        active.current = null;
        setPhase("idle");
        onBusy(false);
        onFailure();
      }
    }
  };

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return null;
  const recording = phase === "recording";
  const label = recording
    ? ukrainian
      ? "Зупинити"
      : "Stop recording"
    : ukrainian
      ? "Записати голос"
      : "Record voice";
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-pressed={recording}
      disabled={phase === "waiting"}
      onClick={() => void record()}
    >
      {recording ? <Square size={17} fill="currentColor" /> : <Mic size={20} />}
    </button>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import {
  Role,
  UltravoxSession,
  UltravoxSessionStatus,
} from "ultravox-client";

type ConnectionState = "idle" | "connecting" | "connected" | "error";

export default function Home() {
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("idle");
  const [translation, setTranslation] = useState<string>(
    "Ready when you are.",
  );
  const [error, setError] = useState<string | null>(null);

  const sessionRef = useRef<UltravoxSession | null>(null);

  const disconnectSession = () => {
    if (sessionRef.current) {
      // `disconnect` is marked private on `UltravoxSession`'s TypeScript types,
      // but is available at runtime; cast to `any` to avoid the private-member error.
      (sessionRef.current as any).disconnect?.();
      sessionRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      disconnectSession();
    };
  }, []);

  const handleConnect = async () => {
    if (connectionState === "connecting") return;

    if (connectionState === "connected") {
      disconnectSession();
      setConnectionState("idle");
      setTranslation("Disconnected.");
      setError(null);
      return;
    }

    setError(null);
    setConnectionState("connecting");
    setTranslation("Connecting to Voice…");

    try {
      const res = await fetch("/api/ultravox/call-now", { method: "POST" });
      if (!res.ok) {
        throw new Error("Failed to create Voice call.");
      }
      const data = await res.json();
      const joinUrl: string | undefined = data.joinUrl;
      if (!joinUrl) {
        throw new Error("Voice call did not return a join URL.");
      }

      const session = new UltravoxSession();
      sessionRef.current = session;

      const updateFromStatus = () => {
        const status = session.status;
        if (
          status === UltravoxSessionStatus.LISTENING ||
          status === UltravoxSessionStatus.THINKING ||
          status === UltravoxSessionStatus.SPEAKING
        ) {
          setConnectionState("connected");
          setError(null);
          setTranslation((prev) =>
            prev === "Connecting to Voice…"
              ? "Listening… talk to your Voice agent."
              : prev,
          );
        } else if (
          status === UltravoxSessionStatus.DISCONNECTED ||
          status === UltravoxSessionStatus.DISCONNECTING
        ) {
          setConnectionState("idle");
        } else if (status === UltravoxSessionStatus.CONNECTING) {
          setConnectionState("connecting");
        } else if (status === UltravoxSessionStatus.IDLE) {
          setConnectionState("idle");
        }
      };

      session.addEventListener("status", updateFromStatus);

      session.addEventListener("transcripts", () => {
        const transcripts = session.transcripts;
        if (!transcripts.length) return;

        // Prefer latest agent utterance, otherwise latest transcript.
        const agentTranscripts = transcripts.filter(
          (t: any) => t && t.speaker === Role.AGENT,
        );
        const latest =
          (agentTranscripts.length
            ? agentTranscripts[agentTranscripts.length - 1]
            : transcripts[transcripts.length - 1]) ?? null;

        if (latest && typeof latest.text === "string") {
          setTranslation(latest.text);
        }
      });

      // joinCall is synchronous in the SDK; no await here
      session.joinCall(joinUrl);
    } catch (err) {
      console.error(err);
      setConnectionState("error");
      setError(
        err instanceof Error
          ? err.message
          : "Failed to connect to Voice. Please try again.",
      );
      disconnectSession();
    }
  };

  const isConnected = connectionState === "connected";
  const isConnecting = connectionState === "connecting";

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#020617] px-4 text-slate-100">
      <main className="flex w-full max-w-5xl flex-col items-center gap-12 py-16">
        <div className="flex flex-col items-center gap-4 text-center">
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
            Talk to your Voice agent
          </h1>
          <p className="max-w-xl text-pretty text-sm text-slate-400 sm:text-base">
            Click connect, grant microphone access, and speak naturally. Live
            translations will appear inside the orb.
          </p>
        </div>

        <div className="relative flex h-[260px] w-[260px] items-center justify-center sm:h-[320px] sm:w-[320px]">
          <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_0_0,#22d3ee33,transparent_60%),radial-gradient(circle_at_100%_100%,#6366f133,transparent_60%)] blur-3xl" />

          <div className="relative flex h-full w-full items-center justify-center rounded-full border border-slate-700/60 bg-[radial-gradient(circle_at_30%_20%,#22d3ee33,transparent_55%),radial-gradient(circle_at_70%_80%,#6366f133,transparent_55%)] shadow-[0_0_60px_rgba(15,23,42,0.9)] backdrop-blur-xl">
            <div className="absolute inset-0 rounded-full bg-slate-950/60 backdrop-blur-3xl" />
            <div className="relative mx-8 max-h-[70%] overflow-hidden text-ellipsis text-center text-sm leading-relaxed text-slate-100 sm:text-base">
              {translation}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleConnect}
            disabled={isConnecting}
            className="inline-flex items-center justify-center rounded-full bg-sky-500 px-8 py-3 text-sm font-medium text-slate-950 shadow-lg shadow-sky-500/30 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isConnecting
              ? "Connecting…"
              : isConnected
                ? "Disconnect"
                : "Connect"}
          </button>
          <p className="text-xs text-slate-500">
            Status:{" "}
            <span className="font-medium text-slate-300">
              {connectionState === "idle"
                ? "Idle"
                : connectionState === "connecting"
                  ? "Connecting"
                  : connectionState === "connected"
                    ? "Connected"
                    : "Error"}
            </span>
          </p>
          {error && (
            <p className="max-w-md text-center text-xs text-red-400">{error}</p>
          )}
        </div>
      </main>
    </div>
  );
}

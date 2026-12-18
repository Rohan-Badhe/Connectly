"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import type { CallState } from "@/lib/use-call";
import { cn } from "@/lib/utils";

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function CallOverlay({
  call,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onSwitchCamera,
}: {
  call: CallState;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
}) {
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(() => Date.now());

  const elapsed =
    call.status === "active" && call.startedAt
      ? Math.max(0, Math.floor((now - call.startedAt) / 1000))
      : 0;

  const showRemoteVideo =
    (call.status === "connecting" || call.status === "active") &&
    Boolean(call.remoteStream && call.remoteStream.getVideoTracks().length > 0);
  const showLocalVideo =
    call.video &&
    Boolean(call.localStream) &&
    (call.status === "connecting" || call.status === "active");

  // Attach the remote stream (also carries the audio of a voice call).
  useEffect(() => {
    const element = remoteVideoRef.current;
    if (!element) return;
    if (call.remoteStream) {
      if (element.srcObject !== call.remoteStream) element.srcObject = call.remoteStream;
      void element.play().catch(() => undefined);
    } else {
      element.srcObject = null;
    }
  }, [call.remoteStream]);

  // Attach the local preview for video calls.
  useEffect(() => {
    const element = localVideoRef.current;
    if (!element) return;
    if (call.localStream) {
      if (element.srcObject !== call.localStream) element.srcObject = call.localStream;
      void element.play().catch(() => undefined);
    } else {
      element.srcObject = null;
    }
  }, [call.localStream, showLocalVideo]);

  // Call timer.
  useEffect(() => {
    if (call.status !== "active" || !call.startedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [call.status, call.startedAt]);

  // Stop the page behind the call from scrolling on touch devices.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Escape ends or declines the call on desktop.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (call.status === "incoming") onDecline();
      else onEnd();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [call.status, onDecline, onEnd]);

  let statusText = formatDuration(elapsed);
  if (call.status === "incoming") {
    statusText = `Incoming ${call.video ? "video" : "voice"} call`;
  } else if (call.status === "outgoing") {
    statusText = call.ringing ? "Ringing…" : "Calling…";
  } else if (call.status === "connecting") {
    statusText = "Connecting…";
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex touch-none select-none flex-col overflow-hidden bg-rail text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`${call.video ? "Video" : "Voice"} call with ${call.peer.name}`}
    >
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        className={cn(
          "absolute inset-0 h-full w-full bg-black object-cover transition-opacity duration-300",
          showRemoteVideo ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      {!showRemoteVideo && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_28%_18%,rgba(108,92,231,0.4),transparent_55%),radial-gradient(circle_at_82%_86%,rgba(255,122,89,0.28),transparent_52%)]" />
      )}

      {showLocalVideo && (
        <div className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 h-40 w-28 overflow-hidden rounded-[20px] border border-white/15 bg-black/60 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.85)] sm:right-5 sm:h-48 sm:w-36">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={cn("h-full w-full -scale-x-100 object-cover", call.camOff && "opacity-0")}
          />
          {call.camOff && (
            <div className="absolute inset-0 grid place-items-center bg-[#2a2548] text-white/60">
              <VideoOff size={22} />
            </div>
          )}
        </div>
      )}

      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6 pb-4 pt-[max(2rem,env(safe-area-inset-top))] text-center">
        {showRemoteVideo ? (
          <div className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center gap-2 rounded-full bg-black/45 px-3.5 py-2 backdrop-blur sm:left-5">
            <span className="max-w-[180px] truncate text-sm font-medium">{call.peer.name}</span>
            <span className="text-xs tabular-nums text-white/70">{statusText}</span>
          </div>
        ) : (
          <>
            <Avatar
              name={call.peer.name}
              src={call.peer.avatarUrl}
              size="2xl"
              ringClass="ring-white/15"
              className={cn(call.status === "outgoing" && "animate-pulse")}
            />
            <h2 className="mt-6 max-w-full truncate text-2xl font-semibold tracking-[-0.02em] text-white">
              {call.peer.name}
            </h2>
            <p className="mt-2 text-[14px] tabular-nums text-white/60">{statusText}</p>
            {call.status === "incoming" && (
              <p className="mt-1 text-[12.5px] text-white/40">
                Tap Accept to join.
              </p>
            )}
          </>
        )}
      </div>

      <div className="relative z-10 flex shrink-0 flex-col items-center px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-2">
        {call.status === "incoming" ? (
          <div className="flex w-full max-w-[280px] items-start justify-between">
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onDecline}
                className="grid size-16 place-items-center rounded-full bg-red-500 text-white shadow-[0_16px_34px_-16px_rgba(239,68,68,0.9)] transition hover:bg-red-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30 active:scale-95"
                aria-label="Decline call"
              >
                <PhoneOff size={24} />
              </button>
              <span className="text-xs text-white/60">Decline</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onAccept}
                className="grid size-16 place-items-center rounded-full bg-emerald-500 text-white shadow-[0_16px_34px_-16px_rgba(16,185,129,0.9)] transition hover:bg-emerald-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30 active:scale-95"
                aria-label="Accept call"
              >
                {call.video ? <Video size={24} /> : <Phone size={24} />}
              </button>
              <span className="text-xs text-white/60">Accept</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-3 sm:gap-4">
            {call.status !== "outgoing" && (
              <>
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-pressed={call.micMuted}
                  aria-label={call.micMuted ? "Unmute microphone" : "Mute microphone"}
                  className={cn(
                    "grid size-14 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30 active:scale-95",
                    call.micMuted
                      ? "bg-white text-[#17142f]"
                      : "bg-white/15 text-white hover:bg-white/25",
                  )}
                >
                  {call.micMuted ? <MicOff size={21} /> : <Mic size={21} />}
                </button>

                {call.video && (
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    aria-pressed={call.camOff}
                    aria-label={call.camOff ? "Turn camera on" : "Turn camera off"}
                    className={cn(
                      "grid size-14 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30 active:scale-95",
                      call.camOff
                        ? "bg-white text-[#17142f]"
                        : "bg-white/15 text-white hover:bg-white/25",
                    )}
                  >
                    {call.camOff ? <VideoOff size={21} /> : <Video size={21} />}
                  </button>
                )}

                {call.video && call.canSwitchCamera && (
                  <button
                    type="button"
                    onClick={onSwitchCamera}
                    aria-label="Switch camera"
                    className="grid size-14 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30 active:scale-95"
                  >
                    <SwitchCamera size={21} />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onEnd}
              className="grid size-16 place-items-center rounded-full bg-red-500 text-white shadow-[0_16px_34px_-16px_rgba(239,68,68,0.9)] transition hover:bg-red-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30 active:scale-95"
              aria-label={call.status === "outgoing" ? "Cancel call" : "End call"}
            >
              <PhoneOff size={24} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

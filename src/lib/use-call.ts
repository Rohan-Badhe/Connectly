"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { toast } from "sonner";

import { logCall } from "@/lib/data";
import {
  closeCallNotification,
  sendCallAlert,
  sendCallCancelAlert,
  showIncomingCallNotification,
} from "@/lib/push";
import { ringtone, unlockRingtone } from "@/lib/ringtone";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { firstName } from "@/lib/utils";

export type CallPeer = {
  id: string;
  name: string;
  avatarUrl: string | null;
};

export type CallStatus = "outgoing" | "incoming" | "connecting" | "active";

export type CallState = {
  callId: string;
  conversationId: string;
  video: boolean;
  direction: "outgoing" | "incoming";
  status: CallStatus;
  /** True after the receiver's app answered the invite (the phone is ringing). */
  ringing: boolean;
  peer: CallPeer;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micMuted: boolean;
  camOff: boolean;
  startedAt: number | null;
  canSwitchCamera: boolean;
  facingMode: "user" | "environment";
};

type SignalType =
  | "ringing"
  | "accept"
  | "decline"
  | "cancel"
  | "offer"
  | "answer"
  | "ice"
  | "hangup";

type SignalPayload = {
  type: SignalType;
  userId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

type InvitePayload = {
  callId: string;
  conversationId: string;
  fromUserId: string;
  fromName: string;
  fromAvatarUrl: string | null;
  video: boolean;
};

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];
const RING_TIMEOUT_MS = 35_000;
const RESTORED_RING_TIMEOUT_MS = 20_000;
const CONNECT_TIMEOUT_MS = 15_000;
const DISCONNECT_GRACE_MS = 8_000;
const SUBSCRIBE_TIMEOUT_MS = 8_000;
const PUSH_REPEAT_MS = 3_200;

/** Read the call details from a notification URL (/chat?call=...&from=...). */
function parseCallUrl(raw: string): InvitePayload | null {
  try {
    const url = new URL(raw, window.location.origin);
    const callId = url.searchParams.get("call");
    const fromUserId = url.searchParams.get("from");
    if (!callId || !fromUserId) return null;
    return {
      callId,
      conversationId: url.searchParams.get("conv") ?? "",
      fromUserId,
      fromName: url.searchParams.get("name") || "Someone",
      fromAvatarUrl: url.searchParams.get("avatar") || null,
      video: url.searchParams.get("video") === "1",
    };
  } catch {
    return null;
  }
}

/** Ask the push API to alert the other person's closed app or background device. */
async function sendCallPush(calleeId: string, invite: InvitePayload) {
  return sendCallAlert(calleeId, {
    callId: invite.callId,
    conversationId: invite.conversationId,
    video: invite.video,
  });
}

function subscribeChannel(channel: RealtimeChannel): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };

    timer = window.setTimeout(() => finish(false), SUBSCRIBE_TIMEOUT_MS);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") finish(true);
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        finish(false);
      }
    });
  });
}

function mediaErrorMessage(error: unknown, video: boolean): string {
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name: unknown }).name)
      : "";
  const device = video ? "camera and microphone" : "microphone";

  if (name === "NotAllowedError" || name === "SecurityError") {
    return `Allow ${device} access in your browser to start a call.`;
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return `No ${device} was found on this device.`;
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return `Your ${device} is busy in another app.`;
  }
  return `Could not use your ${device}. Please try again.`;
}

function callsSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof RTCPeerConnection !== "undefined"
  );
}

/**
 * One-to-one voice and video calls over WebRTC (direct browser to browser).
 * Supabase Realtime broadcast channels carry only the call setup messages:
 * "user-calls:<userId>" for invites and "call:<callId>" for the rest.
 * No media goes through Supabase.
 */
export function useCall(currentUser: Profile | null, enabled = true) {
  const [call, setCall] = useState<CallState | null>(null);

  const callRef = useRef<CallState | null>(null);
  const userRef = useRef<Profile | null>(currentUser);
  const enabledRef = useRef(enabled);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const ringTimerRef = useRef<number | null>(null);
  const pushRepeatRef = useRef<number | null>(null);
  const disconnectTimerRef = useRef<number | null>(null);
  const facingRef = useRef<"user" | "environment">("user");
  const pendingInviteIdRef = useRef<string | null>(null);
  // Caller-side info for one call history row when the call ends.
  const outgoingLogRef = useRef<{
    callId: string;
    conversationId: string;
    video: boolean;
    answered: boolean;
    acceptedAt: number | null;
    declined: boolean;
  } | null>(null);
  const handleSignalRef = useRef<(signal: SignalPayload) => void>(() => undefined);
  const receiveInviteRef = useRef<(invite: InvitePayload, restored?: boolean) => void>(
    () => undefined,
  );

  useEffect(() => {
    userRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const commit = useCallback((next: CallState | null) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const patch = useCallback(
    (changes: Partial<CallState>) => {
      const current = callRef.current;
      if (!current) return;
      commit({ ...current, ...changes });
    },
    [commit],
  );

  function clearRingTimer() {
    if (ringTimerRef.current) {
      window.clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
  }

  function stopPushRepeat() {
    if (pushRepeatRef.current) {
      window.clearInterval(pushRepeatRef.current);
      pushRepeatRef.current = null;
    }
  }

  function clearDisconnectTimer() {
    if (disconnectTimerRef.current) {
      window.clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
  }

  function sendSignal(signal: Omit<SignalPayload, "userId">) {
    const channel = channelRef.current;
    const uid = userRef.current?.id;
    if (!channel || !uid) return;
    try {
      void channel
        .send({
          type: "broadcast",
          event: "signal",
          payload: { ...signal, userId: uid } satisfies SignalPayload,
        })
        .catch(() => undefined);
    } catch {
      // The channel may have closed while the call was ending.
    }
  }

  function closePeer() {
    clearDisconnectTimer();
    const pc = pcRef.current;
    pcRef.current = null;
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        // Already closed.
      }
    }
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
  }

  function stopMedia() {
    const stream = localStreamRef.current;
    localStreamRef.current = null;
    if (stream) stream.getTracks().forEach((track) => track.stop());
  }

  /** End the current call locally and tell the other side, if asked. */
  function endSession(signalType?: SignalType) {
    clearRingTimer();
    stopPushRepeat();
    const ending = callRef.current;
    const endingId = ending?.callId;
    if (endingId) void closeCallNotification(endingId);
    if (signalType) sendSignal({ type: signalType });

    // The caller writes one call history row so both people see the same entry.
    const log = outgoingLogRef.current;
    if (ending && log && log.callId === ending.callId && ending.direction === "outgoing") {
      outgoingLogRef.current = null;
      const outcome = log.answered ? "answered" : log.declined ? "declined" : "canceled";
      const durationSeconds = log.answered
        ? Math.max(0, Math.round((Date.now() - (log.acceptedAt ?? Date.now())) / 1000))
        : 0;
      // If the other side never answered, clear the ring alert on their phone.
      if (!log.answered) {
        void sendCallCancelAlert(ending.peer.id, log.callId, log.conversationId);
      }
      void logCall({
        conversationId: log.conversationId,
        outcome,
        video: log.video,
        durationSeconds,
      }).catch(() => undefined);
    }

    const channel = channelRef.current;
    channelRef.current = null;
    if (channel) {
      const supabase = createClient();
      // Give the broadcast a moment to leave before the channel is removed.
      window.setTimeout(() => {
        void supabase.removeChannel(channel);
      }, 250);
    }

    closePeer();
    stopMedia();
    commit(null);
  }

  function attachSignalHandler(channel: RealtimeChannel) {
    channel.on("broadcast", { event: "signal" }, ({ payload }) => {
      handleSignalRef.current(payload as SignalPayload);
    });
    return channel;
  }

  function failCall(message: string) {
    toast.error(message);
    const state = callRef.current;
    if (state && state.direction === "incoming" && state.status === "incoming") {
      endSession("decline");
    } else {
      endSession("hangup");
    }
  }

  function createPeerConnection(): RTCPeerConnection {
    const stream = localStreamRef.current;
    if (!stream) throw new Error("Call media is not ready.");

    closePeer();

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    const remote = new MediaStream();
    remoteStreamRef.current = remote;

    pc.ontrack = (event) => {
      if (pcRef.current !== pc) return;
      if (!remote.getTracks().some((track) => track.id === event.track.id)) {
        remote.addTrack(event.track);
      }
      // A fresh MediaStream object makes React re-attach the video element.
      patch({ remoteStream: new MediaStream(remote.getTracks()) });
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal({ type: "ice", candidate: event.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pcRef.current !== pc) return;
      const connection = pc.connectionState;

      if (connection === "connected") {
        clearDisconnectTimer();
        const current = callRef.current;
        if (current && current.status !== "active") {
          patch({ status: "active", startedAt: Date.now() });
        }
      } else if (connection === "disconnected") {
        if (!disconnectTimerRef.current) {
          disconnectTimerRef.current = window.setTimeout(() => {
            disconnectTimerRef.current = null;
            if (pcRef.current === pc && pc.connectionState !== "connected") {
              toast.error("The call was disconnected.");
              endSession("hangup");
            }
          }, DISCONNECT_GRACE_MS);
        }
      } else if (connection === "failed") {
        toast.error("The call connection failed.");
        endSession("hangup");
      }
    };

    return pc;
  }

  async function flushPendingIce(pc: RTCPeerConnection) {
    const queued = pendingIceRef.current.splice(0);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore candidates that no longer apply.
      }
    }
  }

  async function prepareMedia(video: boolean): Promise<MediaStream> {
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: video
        ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }
        : false,
    });
  }

  async function detectRearCamera(): Promise<boolean> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((device) => device.kind === "videoinput").length > 1;
    } catch {
      return false;
    }
  }

  async function handleSignal(signal: SignalPayload) {
    const state = callRef.current;
    if (!state || !signal || !signal.userId || signal.userId !== state.peer.id) return;

    try {
      switch (signal.type) {
        case "ringing": {
          if (state.direction !== "outgoing" || state.status !== "outgoing" || state.ringing) {
            return;
          }
          stopPushRepeat();
          patch({ ringing: true });
          break;
        }
        case "accept": {
          if (state.direction !== "outgoing" || state.status !== "outgoing") return;
          clearRingTimer();
          if (outgoingLogRef.current?.callId === state.callId) {
            outgoingLogRef.current.answered = true;
            outgoingLogRef.current.acceptedAt = Date.now();
          }
          patch({ status: "connecting" });
          const pc = createPeerConnection();
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          const local = pc.localDescription;
          if (local) {
            sendSignal({ type: "offer", sdp: { type: local.type, sdp: local.sdp } });
          }
          break;
        }
        case "decline": {
          if (state.direction === "outgoing" && state.status === "outgoing") {
            if (outgoingLogRef.current?.callId === state.callId) {
              outgoingLogRef.current.declined = true;
            }
            toast.info(`${firstName(state.peer.name)} declined the call.`);
            endSession();
          }
          break;
        }
        case "cancel": {
          if (state.direction === "incoming" && state.status === "incoming") {
            toast.info(`${firstName(state.peer.name)} canceled the call.`);
            endSession();
          }
          break;
        }
        case "hangup": {
          toast.info("Call ended.");
          endSession();
          break;
        }
        case "offer": {
          if (state.direction !== "incoming" || state.status === "incoming" || !signal.sdp) {
            return;
          }
          const pc = createPeerConnection();
          await pc.setRemoteDescription(signal.sdp);
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          const local = pc.localDescription;
          if (local) {
            sendSignal({ type: "answer", sdp: { type: local.type, sdp: local.sdp } });
          }
          break;
        }
        case "answer": {
          if (state.direction !== "outgoing" || !signal.sdp) return;
          const pc = pcRef.current;
          if (!pc) return;
          await pc.setRemoteDescription(signal.sdp);
          await flushPendingIce(pc);
          break;
        }
        case "ice": {
          if (!signal.candidate) return;
          const pc = pcRef.current;
          if (!pc || !pc.remoteDescription) {
            pendingIceRef.current.push(signal.candidate);
            return;
          }
          await pc.addIceCandidate(signal.candidate);
          break;
        }
      }
    } catch {
      failCall("The call could not connect. Please try again.");
    }
  }

  async function receiveInvite(invite: InvitePayload, restored = false) {
    const me = userRef.current;
    if (!me || !enabledRef.current) return;
    if (callRef.current || pendingInviteIdRef.current) return;
    if (!callsSupported()) return;

    pendingInviteIdRef.current = invite.callId;

    const supabase = createClient();
    const channel = attachSignalHandler(
      supabase.channel(`call:${invite.callId}`, { config: { broadcast: { self: false } } }),
    );

    const ok = await subscribeChannel(channel);
    pendingInviteIdRef.current = null;

    if (!ok) {
      void supabase.removeChannel(channel);
      return;
    }
    if (callRef.current) {
      void supabase.removeChannel(channel);
      return;
    }

    channelRef.current = channel;

    commit({
      callId: invite.callId,
      conversationId: invite.conversationId,
      video: Boolean(invite.video),
      direction: "incoming",
      status: "incoming",
      ringing: true,
      peer: {
        id: invite.fromUserId,
        name: invite.fromName || "Someone",
        avatarUrl: invite.fromAvatarUrl ?? null,
      },
      localStream: null,
      remoteStream: null,
      micMuted: false,
      camOff: false,
      startedAt: null,
      canSwitchCamera: false,
      facingMode: "user",
    });

    // Tell the caller this phone is now ringing.
    sendSignal({ type: "ringing" });

    // A restored call already has a notification from the push message.
    if (!restored) {
      try {
        navigator.vibrate?.([180, 120, 180]);
      } catch {
        // Vibration is not supported on this device.
      }
      // Show a system notification even when the app is open, so the phone
      // alerts with its own sound and vibration.
      void showIncomingCallNotification({
        callId: invite.callId,
        conversationId: invite.conversationId,
        fromUserId: invite.fromUserId,
        fromName: invite.fromName || "Someone",
        fromAvatarUrl: invite.fromAvatarUrl ?? null,
        video: Boolean(invite.video),
      });
    }

    const callId = invite.callId;
    ringTimerRef.current = window.setTimeout(() => {
      const current = callRef.current;
      if (current && current.callId === callId && current.status === "incoming") {
        toast.info(`Missed call from ${firstName(current.peer.name)}.`);
        endSession("decline");
      }
    }, restored ? RESTORED_RING_TIMEOUT_MS : RING_TIMEOUT_MS);
  }

  // Keep the channel listeners pointed at the latest render's handlers.
  useEffect(() => {
    handleSignalRef.current = (signal) => void handleSignal(signal);
    receiveInviteRef.current = (invite, restored) => void receiveInvite(invite, restored);
  });

  // Browsers need one click or touch before they allow sound. Unlock on the first one.
  useEffect(() => {
    const unlock = () => unlockRingtone();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchstart", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
  }, []);

  // Play the soft ringtone only while a call is ringing.
  const callStatus = call?.status ?? null;
  const callDirection = call?.direction ?? null;
  const activeCallId = call?.callId ?? null;
  useEffect(() => {
    if (!callStatus || !callDirection) {
      ringtone.stop();
      return;
    }
    if (callDirection === "incoming" && callStatus === "incoming") {
      ringtone.start("incoming");
    } else if (callDirection === "outgoing" && callStatus === "outgoing") {
      ringtone.start("outgoing");
    } else {
      ringtone.stop();
    }
  }, [callStatus, callDirection, activeCallId]);

  // Listen for incoming calls while the user is signed in and unlocked.
  const myId = currentUser?.id;
  useEffect(() => {
    if (!myId || !enabled) return;
    const supabase = createClient();
    let disposed = false;

    const inviteChannel = supabase
      .channel(`user-calls:${myId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "invite" }, ({ payload }) => {
        if (disposed) return;
        const invite = payload as InvitePayload;
        if (!invite || !invite.callId || !invite.fromUserId || invite.fromUserId === myId) {
          return;
        }
        receiveInviteRef.current(invite);
      })
      .subscribe();

    // A push notification opened the app at /chat?call=... Join that call.
    const fromLink = parseCallUrl(window.location.href);
    if (fromLink) {
      window.history.replaceState(null, "", window.location.pathname);
      receiveInviteRef.current(fromLink, true);
    }

    // The service worker focused this tab and forwarded the call link.
    function handleServiceWorkerMessage(event: MessageEvent) {
      if (disposed) return;
      const data = event.data as { type?: string; url?: string } | null;
      if (!data || data.type !== "connectly:open-call" || typeof data.url !== "string") return;
      const invite = parseCallUrl(data.url);
      if (invite) receiveInviteRef.current(invite, true);
    }
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleServiceWorkerMessage);
    }

    return () => {
      disposed = true;
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleServiceWorkerMessage);
      }
      void supabase.removeChannel(inviteChannel);
    };
  }, [myId, enabled]);

  // Stop media and close channels if the workspace unmounts mid-call.
  useEffect(() => {
    return () => {
      ringtone.stop();
      outgoingLogRef.current = null;
      if (ringTimerRef.current) window.clearTimeout(ringTimerRef.current);
      if (pushRepeatRef.current) window.clearInterval(pushRepeatRef.current);
      if (disconnectTimerRef.current) window.clearTimeout(disconnectTimerRef.current);
      const channel = channelRef.current;
      channelRef.current = null;
      if (channel) void createClient().removeChannel(channel);
      const pc = pcRef.current;
      pcRef.current = null;
      if (pc) {
        try {
          pc.close();
        } catch {
          // Already closed.
        }
      }
      const stream = localStreamRef.current;
      localStreamRef.current = null;
      if (stream) stream.getTracks().forEach((track) => track.stop());
      remoteStreamRef.current = null;
    };
  }, []);

  async function startCall(peer: CallPeer, conversationId: string, video: boolean) {
    if (callRef.current) {
      toast.info("You are already in a call.");
      return;
    }
    if (!callsSupported()) {
      toast.error("Calls are not supported in this browser.");
      return;
    }
    const me = userRef.current;
    if (!me) return;

    let localStream: MediaStream;
    try {
      localStream = await prepareMedia(video);
    } catch (caught) {
      toast.error(mediaErrorMessage(caught, video));
      return;
    }

    // A second call may have started while the permission prompt was open.
    if (callRef.current) {
      localStream.getTracks().forEach((track) => track.stop());
      return;
    }

    const callId = crypto.randomUUID();
    const supabase = createClient();
    const channel = attachSignalHandler(
      supabase.channel(`call:${callId}`, { config: { broadcast: { self: false } } }),
    );
    channelRef.current = channel;

    const subscribed = await subscribeChannel(channel);
    if (!subscribed) {
      if (channelRef.current === channel) {
        channelRef.current = null;
        void supabase.removeChannel(channel);
        localStream.getTracks().forEach((track) => track.stop());
        toast.error("Could not start the call. Check your connection and try again.");
      }
      return;
    }

    const canSwitchCamera = video ? await detectRearCamera() : false;

    localStreamRef.current = localStream;
    facingRef.current = "user";
    commit({
      callId,
      conversationId,
      video,
      direction: "outgoing",
      status: "outgoing",
      ringing: false,
      peer,
      localStream: new MediaStream(localStream.getTracks()),
      remoteStream: null,
      micMuted: false,
      camOff: false,
      startedAt: null,
      canSwitchCamera,
      facingMode: "user",
    });

    ringTimerRef.current = window.setTimeout(() => {
      const current = callRef.current;
      if (current && current.callId === callId && current.status === "outgoing") {
        toast.info(`${firstName(peer.name)} did not answer.`);
        endSession("cancel");
      }
    }, RING_TIMEOUT_MS);

    // Send the invite on the other user's personal call channel.
    const inviteChannel = supabase.channel(`user-calls:${peer.id}`, {
      config: { broadcast: { self: false } },
    });
    const inviteReady = await subscribeChannel(inviteChannel);
    if (!inviteReady) {
      void supabase.removeChannel(inviteChannel);
      const started = callRef.current as CallState | null;
      if (started && started.callId === callId) {
        toast.error("Could not reach the other person. Check your connection and try again.");
        endSession("cancel");
      }
      return;
    }

    // Start the history record only once the call is really sent.
    outgoingLogRef.current = {
      callId,
      conversationId,
      video,
      answered: false,
      acceptedAt: null,
      declined: false,
    };

    try {
      await inviteChannel.send({
        type: "broadcast",
        event: "invite",
        payload: {
          callId,
          conversationId,
          fromUserId: me.id,
          fromName: me.display_name,
          fromAvatarUrl: me.avatar_url ?? null,
          video,
        } satisfies InvitePayload,
      });
    } catch {
      // The ring timeout cleans up if the invite could not be delivered.
    }

    window.setTimeout(() => {
      void supabase.removeChannel(inviteChannel);
    }, 2000);

    // Wake devices where the app is closed or in the background.
    const inviteForPush: InvitePayload = {
      callId,
      conversationId,
      fromUserId: me.id,
      fromName: me.display_name,
      fromAvatarUrl: me.avatar_url ?? null,
      video,
    };
    void sendCallPush(peer.id, inviteForPush).then((result) => {
      if (result.sent > 0) return;
      const current = callRef.current;
      if (
        !current ||
        current.callId !== callId ||
        current.direction !== "outgoing" ||
        current.status !== "outgoing" ||
        current.ringing
      ) {
        return;
      }
      // Tell the caller when the closed-app alert could not be sent.
      if (result.message) {
        toast.error(result.message);
      } else if (result.targets === 0) {
        toast.info(
          `${firstName(peer.name)} has no call alerts turned on. If their app is closed, they may miss this call.`,
        );
      }
    });

    // If the receiver's app is closed, keep alerting the phone until it answers
    // the invite or the ring timeout ends.
    stopPushRepeat();
    pushRepeatRef.current = window.setInterval(() => {
      const current = callRef.current;
      if (
        !current ||
        current.callId !== callId ||
        current.direction !== "outgoing" ||
        current.status !== "outgoing" ||
        current.ringing
      ) {
        stopPushRepeat();
        return;
      }
      void sendCallPush(peer.id, inviteForPush);
    }, PUSH_REPEAT_MS);
  }

  async function acceptCall() {
    const state = callRef.current;
    if (!state || state.direction !== "incoming" || state.status !== "incoming") return;

    clearRingTimer();

    let localStream: MediaStream;
    try {
      localStream = await prepareMedia(state.video);
    } catch (caught) {
      toast.error(mediaErrorMessage(caught, state.video));
      endSession("decline");
      return;
    }

    const current = callRef.current;
    if (!current || current.callId !== state.callId) {
      localStream.getTracks().forEach((track) => track.stop());
      return;
    }

    localStreamRef.current = localStream;
    facingRef.current = "user";
    const canSwitchCamera = state.video ? await detectRearCamera() : false;

    patch({
      status: "connecting",
      localStream: new MediaStream(localStream.getTracks()),
      canSwitchCamera,
    });
    sendSignal({ type: "accept" });

    // If the caller already left (for example, opened from an old notification),
    // do not stay on "Connecting" forever.
    const acceptedId = state.callId;
    window.setTimeout(() => {
      const current = callRef.current;
      if (
        current &&
        current.callId === acceptedId &&
        current.direction === "incoming" &&
        current.status === "connecting"
      ) {
        toast.error("The call could not connect. The caller may have ended it.");
        endSession("hangup");
      }
    }, CONNECT_TIMEOUT_MS);
  }

  function declineCall() {
    if (!callRef.current) return;
    endSession("decline");
  }

  function endCall() {
    const state = callRef.current;
    if (!state) return;
    if (state.direction === "outgoing" && state.status === "outgoing") endSession("cancel");
    else endSession("hangup");
  }

  function toggleMute() {
    const stream = localStreamRef.current;
    const state = callRef.current;
    if (!stream || !state) return;
    const muted = !state.micMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    patch({ micMuted: muted });
  }

  function toggleCamera() {
    const stream = localStreamRef.current;
    const state = callRef.current;
    if (!stream || !state || !state.video) return;
    const camOff = !state.camOff;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = !camOff;
    });
    patch({ camOff });
  }

  async function switchCamera() {
    const state = callRef.current;
    const stream = localStreamRef.current;
    if (!state || !stream || !state.video) return;

    const nextFacing = facingRef.current === "user" ? "environment" : "user";
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      const newTrack = fresh.getVideoTracks()[0];
      if (!newTrack) return;

      const current = callRef.current;
      if (!current || current.callId !== state.callId) {
        newTrack.stop();
        return;
      }

      newTrack.enabled = !current.camOff;
      const sender = pcRef.current
        ?.getSenders()
        .find((item) => item.track?.kind === "video");
      if (sender) await sender.replaceTrack(newTrack);

      stream.getVideoTracks().forEach((track) => {
        stream.removeTrack(track);
        track.stop();
      });
      stream.addTrack(newTrack);
      facingRef.current = nextFacing;
      patch({ localStream: new MediaStream(stream.getTracks()), facingMode: nextFacing });
    } catch (caught) {
      toast.error(mediaErrorMessage(caught, true));
    }
  }

  return {
    call,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
  };
}

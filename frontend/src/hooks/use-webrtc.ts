"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { env, toWebSocketUrl } from "@/lib/env";

export interface ParticipantStream {
  id: string;
  stream: MediaStream;
}

interface SignalingMessage {
  event?: string;
  user_id?: string;
  target_user_id?: string;
  offer?: RTCSessionDescriptionInit;
  answer?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  members?: Array<{ user_id: string }>;
}

interface UseWebRTCOptions {
  channelId?: string | null;
  userId?: string | null;
  username?: string | null;
  joined?: boolean;
  micEnabled?: boolean;
  cameraEnabled?: boolean;
  screenSharingEnabled?: boolean;
}

function normalizeEvent(event: string | undefined): string {
  return String(event || "")
    .toLowerCase()
    .replace(/_/g, "-");
}

function shouldInitiateOffer(
  currentUserId: string,
  peerUserId: string,
): boolean {
  return currentUserId > peerUserId;
}

function getMediaDevicesSafely(): MediaDevices | null {
  if (typeof navigator === "undefined") {
    return null;
  }

  const mediaDevices = navigator.mediaDevices;
  if (!mediaDevices || typeof mediaDevices.getUserMedia !== "function") {
    return null;
  }

  return mediaDevices;
}

function getErrorInfo(error: unknown): { name?: string; message: string } {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
    };
  }

  return {
    message: String(error),
  };
}

export function useWebRTC(options: UseWebRTCOptions = {}) {
  const {
    channelId = null,
    userId = null,
    username = null,
    joined = false,
    micEnabled = true,
    cameraEnabled = false,
    screenSharingEnabled = false,
  } = options;

  const [participants, setParticipants] = useState<ParticipantStream[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(screenSharingEnabled);
  const [connectionState, setConnectionState] = useState("idle");

  const signalSocketRef = useRef<WebSocket | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const offerInFlightRef = useRef<Set<string>>(new Set());
  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const micEnabledRef = useRef(micEnabled);
  const cameraEnabledRef = useRef(cameraEnabled);
  const isScreenSharingRef = useRef(isScreenSharing);

  const speakingIds = useMemo(
    () => participants.map((p) => p.id),
    [participants],
  );

  const sendSignal = useCallback((payload: Record<string, unknown>) => {
    const socket = signalSocketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return;
    }
    socket.send(JSON.stringify(payload));
  }, []);

  const removeParticipant = useCallback((peerUserId: string) => {
    setParticipants((prev) =>
      prev.filter((participant) => participant.id !== peerUserId),
    );
  }, []);

  const closePeerConnection = useCallback(
    (peerUserId: string) => {
      const connection = peerConnectionsRef.current.get(peerUserId);
      if (!connection) {
        return;
      }
      connection.close();
      peerConnectionsRef.current.delete(peerUserId);
      offerInFlightRef.current.delete(peerUserId);
      removeParticipant(peerUserId);
    },
    [removeParticipant],
  );

  const replaceOutgoingVideoTrack = useCallback(
    async (track: MediaStreamTrack | null) => {
      const peers = Array.from(peerConnectionsRef.current.values());
      for (const peer of peers) {
        const videoTransceiver = peer
          .getTransceivers()
          .find(
            (transceiver) =>
              transceiver.sender.track?.kind === "video" ||
              transceiver.receiver.track?.kind === "video",
          );
        const videoSender = videoTransceiver?.sender ?? null;

        if (videoSender) {
          if (videoTransceiver) {
            videoTransceiver.direction = track ? "sendrecv" : "recvonly";
          }
          await videoSender.replaceTrack(track);
        } else if (track && localStreamRef.current) {
          peer.addTrack(track, localStreamRef.current);
        }
      }
    },
    [],
  );

  const createPeerConnection = useCallback(
    (peerUserId: string) => {
      const existing = peerConnectionsRef.current.get(peerUserId);
      if (existing) {
        return existing;
      }

      const peer = new RTCPeerConnection({
        iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }],
      });

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          peer.addTrack(track, localStreamRef.current);
        }
      }

      const hasVideoTransceiver = peer
        .getTransceivers()
        .some(
          (transceiver) =>
            transceiver.sender.track?.kind === "video" ||
            transceiver.receiver.track?.kind === "video",
        );
      if (!hasVideoTransceiver) {
        peer.addTransceiver("video", { direction: "recvonly" });
      }

      peer.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (!remoteStream) {
          return;
        }
        setParticipants((prev) => {
          const rest = prev.filter(
            (participant) => participant.id !== peerUserId,
          );
          return [...rest, { id: peerUserId, stream: remoteStream }];
        });
      };

      peer.onicecandidate = (event) => {
        if (!event.candidate || !userId) {
          return;
        }
        sendSignal({
          event: "ice-candidate",
          user_id: userId,
          target_user_id: peerUserId,
          candidate: event.candidate.toJSON(),
        });
      };

      peer.onconnectionstatechange = () => {
        const state = peer.connectionState;
        if (
          state === "failed" ||
          state === "closed" ||
          state === "disconnected"
        ) {
          closePeerConnection(peerUserId);
        }
      };

      peerConnectionsRef.current.set(peerUserId, peer);
      return peer;
    },
    [closePeerConnection, sendSignal, userId],
  );

  const createOfferForPeer = useCallback(
    async (peerUserId: string, attempt = 0) => {
      if (!userId) {
        return;
      }

      if (offerInFlightRef.current.has(peerUserId)) {
        if (attempt < 6) {
          window.setTimeout(() => {
            void createOfferForPeer(peerUserId, attempt + 1);
          }, 120);
        }
        return;
      }

      try {
        offerInFlightRef.current.add(peerUserId);
        const peer = createPeerConnection(peerUserId);
        if (peer.signalingState !== "stable") {
          if (attempt < 6) {
            window.setTimeout(() => {
              void createOfferForPeer(peerUserId, attempt + 1);
            }, 120);
          }
          return;
        }
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        sendSignal({
          event: "offer",
          user_id: userId,
          target_user_id: peerUserId,
          offer,
        });
      } catch (err) {
        const errorInfo = getErrorInfo(err);
        console.error("[webrtc] offer creation error", {
          to: peerUserId,
          attempt,
          ...errorInfo,
        });

        if (errorInfo.name === "InvalidStateError" && attempt < 6) {
          window.setTimeout(() => {
            void createOfferForPeer(peerUserId, attempt + 1);
          }, 120);
        }
      } finally {
        offerInFlightRef.current.delete(peerUserId);
      }
    },
    [createPeerConnection, sendSignal, userId],
  );

  const renegotiateVideoForAllPeers = useCallback(async () => {
    const peerUserIds = Array.from(peerConnectionsRef.current.keys());
    for (const peerUserId of peerUserIds) {
      await createOfferForPeer(peerUserId);
    }
  }, [createOfferForPeer]);

  const prepareLocalAudio = useCallback(
    async (enabled = micEnabledRef.current): Promise<MediaStream | null> => {
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = enabled;
        });
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        return localStreamRef.current;
      }

      const mediaDevices = getMediaDevicesSafely();
      if (!mediaDevices) {
        setConnectionState("error");
        console.warn("[webrtc] mediaDevices.getUserMedia is not available", {
          secureContext:
            typeof window !== "undefined" ? window.isSecureContext : false,
        });
        return null;
      }

      let media: MediaStream;
      try {
        media = await mediaDevices.getUserMedia({
          audio: true,
          // Camera is requested only when user explicitly enables it.
          video: false,
        });
      } catch (error) {
        setConnectionState("error");
        console.error("[webrtc] failed to get local media", error);
        return null;
      }

      const audioTrack = media.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = enabled;
      }

      localStreamRef.current = media;
      setLocalStream(media);
      return media;
    },
    [],
  );

  const toggleMic = useCallback((enabled: boolean) => {
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = enabled;
    });
  }, []);

  const toggleCamera = useCallback(
    async (enabled: boolean) => {
      if (!enabled) {
        const videoTrack = cameraTrackRef.current;
        if (videoTrack) {
          videoTrack.stop();
          cameraTrackRef.current = null;
        }

        if (localStreamRef.current) {
          localStreamRef.current.getVideoTracks().forEach((track) => {
            localStreamRef.current?.removeTrack(track);
          });
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }

        if (!isScreenSharing) {
          await replaceOutgoingVideoTrack(null);
        }
        return false;
      }

      const baseMedia = await prepareLocalAudio();
      if (!baseMedia) {
        return false;
      }

      const mediaDevices = getMediaDevicesSafely();
      if (!mediaDevices) {
        setConnectionState("error");
        return false;
      }

      let videoTrack = cameraTrackRef.current;
      if (!videoTrack && enabled) {
        let media: MediaStream;
        try {
          media = await mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } catch (error) {
          setConnectionState("error");
          console.error("[webrtc] failed to get camera stream", error);
          return false;
        }
        videoTrack = media.getVideoTracks()[0] || null;
        if (videoTrack && localStreamRef.current) {
          localStreamRef.current.addTrack(videoTrack);
          cameraTrackRef.current = videoTrack;
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
      }

      if (videoTrack) {
        videoTrack.enabled = enabled;
      }

      if (!isScreenSharing) {
        await replaceOutgoingVideoTrack(enabled ? videoTrack : null);
        await renegotiateVideoForAllPeers();
      }

      return Boolean(videoTrack && videoTrack.enabled);
    },
    [
      isScreenSharing,
      prepareLocalAudio,
      renegotiateVideoForAllPeers,
      replaceOutgoingVideoTrack,
    ],
  );

  const stopScreenShare = useCallback(async () => {
    const screenTrack = screenTrackRef.current;
    if (!screenTrack) {
      return false;
    }

    screenTrack.onended = null;
    screenTrack.stop();
    screenTrackRef.current = null;
    setIsScreenSharing(false);

    const cameraTrack = cameraTrackRef.current;
    if (cameraTrack && localStreamRef.current) {
      const currentVideoTracks = localStreamRef.current.getVideoTracks();
      for (const track of currentVideoTracks) {
        if (track !== cameraTrack) {
          localStreamRef.current.removeTrack(track);
        }
      }

      if (!currentVideoTracks.includes(cameraTrack)) {
        localStreamRef.current.addTrack(cameraTrack);
      }

      await replaceOutgoingVideoTrack(cameraTrack.enabled ? cameraTrack : null);
      await renegotiateVideoForAllPeers();
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      return true;
    }

    await replaceOutgoingVideoTrack(null);
    await renegotiateVideoForAllPeers();
    return false;
  }, [renegotiateVideoForAllPeers, replaceOutgoingVideoTrack]);

  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharing) {
      await stopScreenShare();
      return false;
    }

    const mediaDevices = getMediaDevicesSafely();
    if (!mediaDevices || typeof mediaDevices.getDisplayMedia !== "function") {
      setConnectionState("error");
      console.error("[webrtc] mediaDevices.getDisplayMedia is not available");
      return false;
    }

    let display: MediaStream;
    try {
      display = await mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
    } catch (error) {
      const errorInfo = getErrorInfo(error);
      if (errorInfo.name === "NotAllowedError") {
        // User canceled picker or denied permission; keep current connection state.
        console.warn(
          "[webrtc] screen share permission denied by user",
          errorInfo,
        );
      } else {
        setConnectionState("error");
        console.error("[webrtc] failed to start screen share", errorInfo);
      }
      return false;
    }

    const baseMedia = await prepareLocalAudio();
    if (!baseMedia) {
      display.getTracks().forEach((track) => {
        track.stop();
      });
      return false;
    }

    const screenTrack = display.getVideoTracks()[0] || null;
    if (!screenTrack || !localStreamRef.current) {
      display.getTracks().forEach((track) => {
        track.stop();
      });
      return false;
    }

    screenTrackRef.current = screenTrack;
    screenTrack.onended = () => {
      void stopScreenShare();
    };

    const currentVideoTracks = localStreamRef.current.getVideoTracks();
    for (const track of currentVideoTracks) {
      localStreamRef.current.removeTrack(track);
    }
    localStreamRef.current.addTrack(screenTrack);

    await replaceOutgoingVideoTrack(screenTrack);
    await renegotiateVideoForAllPeers();
    setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    setIsScreenSharing(true);
    return true;
  }, [
    isScreenSharing,
    prepareLocalAudio,
    renegotiateVideoForAllPeers,
    replaceOutgoingVideoTrack,
    stopScreenShare,
  ]);

  useEffect(() => {
    micEnabledRef.current = micEnabled;
    const stream = localStreamRef.current;
    if (!stream) {
      return;
    }
    stream.getAudioTracks().forEach((track) => {
      track.enabled = micEnabled;
    });
  }, [micEnabled]);

  useEffect(() => {
    cameraEnabledRef.current = cameraEnabled;
  }, [cameraEnabled]);

  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);

  useEffect(() => {
    if (joined) {
      return;
    }

    void (async () => {
      await stopScreenShare();
      await toggleCamera(false);
    })();
  }, [joined, stopScreenShare, toggleCamera]);

  useEffect(() => {
    let disposed = false;

    const start = async () => {
      if (!channelId || !userId || !joined) {
        return;
      }

      const baseMedia = await prepareLocalAudio();
      if (!baseMedia) {
        return;
      }

      const socket = new WebSocket(
        `${toWebSocketUrl(env.wsUrl)}/ws/voice/${channelId}`,
      );
      signalSocketRef.current = socket;

      socket.onopen = () => {
        if (disposed) {
          return;
        }
        setConnectionState("connected");
        socket.send(
          JSON.stringify({
            event: "room_join",
            user_id: userId,
            username: username ?? "",
            is_muted: !micEnabledRef.current,
            is_video_enabled: cameraEnabledRef.current,
            is_screen_sharing: isScreenSharingRef.current,
          }),
        );
      };

      socket.onmessage = (event) => {
        const message = JSON.parse(event.data) as SignalingMessage;
        const kind = normalizeEvent(message.event);
        const sourceUserId = String(message.user_id || "");

        if (kind === "room-state") {
          const members = message.members || [];
          for (const member of members) {
            const peerUserId = String(member.user_id || "");
            if (!peerUserId || peerUserId === userId) {
              continue;
            }
            if (shouldInitiateOffer(userId, peerUserId)) {
              void createOfferForPeer(peerUserId);
            }
          }
          return;
        }

        if (kind === "room-join") {
          if (!sourceUserId || sourceUserId === userId) {
            return;
          }
          if (shouldInitiateOffer(userId, sourceUserId)) {
            void createOfferForPeer(sourceUserId);
          }
          return;
        }

        if (kind === "room-leave") {
          if (sourceUserId) {
            closePeerConnection(sourceUserId);
          }
          return;
        }

        if (kind === "offer") {
          if (!sourceUserId || sourceUserId === userId || !message.offer) {
            return;
          }
          const offer = message.offer;
          void (async () => {
            try {
              const peer = createPeerConnection(sourceUserId);
              if (peer.signalingState === "have-local-offer") {
                // Offer glare: rollback local offer, then accept remote offer.
                await peer.setLocalDescription({ type: "rollback" });
              } else if (peer.signalingState !== "stable") {
                return;
              }

              await peer.setRemoteDescription(new RTCSessionDescription(offer));
              const answer = await peer.createAnswer();
              await peer.setLocalDescription(answer);
              sendSignal({
                event: "answer",
                user_id: userId,
                target_user_id: sourceUserId,
                answer,
              });
            } catch (err) {
              const errorInfo = getErrorInfo(err);
              // Some offer races are expected while reconnecting or channel switching.
              if (errorInfo.name === "InvalidStateError") {
                return;
              }

              console.error("[webrtc] offer handling error", {
                remote: sourceUserId,
                ...errorInfo,
              });
            }
          })();
          return;
        }

        if (kind === "answer") {
          if (!sourceUserId || sourceUserId === userId || !message.answer) {
            return;
          }
          const answer = message.answer;
          void (async () => {
            try {
              const peer = createPeerConnection(sourceUserId);
              if (peer.signalingState !== "have-local-offer") {
                return;
              }
              await peer.setRemoteDescription(
                new RTCSessionDescription(answer),
              );
            } catch (err) {
              console.error("[webrtc] answer handling error", {
                remote: sourceUserId,
                err,
              });
              closePeerConnection(sourceUserId);
            }
          })();
          return;
        }

        if (kind === "ice-candidate") {
          if (!sourceUserId || sourceUserId === userId || !message.candidate) {
            return;
          }
          void (async () => {
            try {
              const peer = createPeerConnection(sourceUserId);
              await peer.addIceCandidate(
                new RTCIceCandidate(message.candidate),
              );
            } catch {
            }
          })();
        }
      };

      socket.onerror = () => {
        setConnectionState("error");
      };

      socket.onclose = () => {
        setConnectionState("closed");
      };
    };

    if (joined && channelId && userId) {
      void start();
    }

    const peerConnections = peerConnectionsRef.current;
    const offerInFlight = offerInFlightRef.current;

    return () => {
      disposed = true;
      const socket = signalSocketRef.current;
      if (socket && socket.readyState === WebSocket.OPEN && userId) {
        socket.send(JSON.stringify({ event: "room_leave", user_id: userId }));
      }
      signalSocketRef.current?.close();
      signalSocketRef.current = null;

      for (const [peerUserId, peer] of peerConnections.entries()) {
        peer.close();
        peerConnections.delete(peerUserId);
        offerInFlight.delete(peerUserId);
      }
      setParticipants([]);
    };
  }, [
    channelId,
    closePeerConnection,
    createOfferForPeer,
    createPeerConnection,
    joined,
    prepareLocalAudio,
    sendSignal,
    userId,
    username,
  ]);

  useEffect(() => {
    return () => {
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      cameraTrackRef.current = null;
      screenTrackRef.current = null;
    };
  }, []);

  return {
    localStream,
    participants,
    speakingIds,
    isScreenSharing,
    connectionState,
    prepareLocalAudio,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
  };
}

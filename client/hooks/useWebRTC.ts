import { useCallback, useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import { api } from '../services/api.ts';

export type ConnectionQuality = 'standby' | 'excellent' | 'good' | 'fair' | 'poor';

interface UseWebRTCOptions {
  socket: Socket | null;
  role: 'customer' | 'engineer';
  enabled: boolean;
  onError?: (message: string) => void;
}

export function useWebRTC({ socket, role, enabled, onError }: UseWebRTCOptions) {
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState<MediaStream | null>(null);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [remoteAudioStream, setRemoteAudioStream] = useState<MediaStream | null>(null);

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [shareSourceMode, setShareSourceMode] = useState<'screen' | 'camera' | null>(null);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [screenShareUnsupported, setScreenShareUnsupported] = useState(() => {
    if (typeof navigator === 'undefined') return false;
    return typeof navigator.mediaDevices?.getDisplayMedia !== 'function';
  });
  const [isMicEnabled, setIsMicEnabled] = useState(false);
  const [isCameraEnabled, setIsCameraEnabled] = useState(false);
  const [iceState, setIceState] = useState<RTCIceConnectionState>('new');
  const [quality, setQuality] = useState<ConnectionQuality>('standby');
  const [rttMs, setRttMs] = useState<number | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const iceConfigRef = useRef<RTCConfiguration>({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  });

  const screenStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const sendersRef = useRef<{
    screen?: RTCRtpSender;
    mic?: RTCRtpSender;
    camera?: RTCRtpSender;
  }>({});

  // Perfect negotiation refs
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const polite = role === 'engineer';

  const emitMediaState = useCallback(
    (patch: {
      isScreenSharing?: boolean;
      isMicEnabled?: boolean;
      isCameraEnabled?: boolean;
    }) => {
      if (socket && socket.connected) {
        socket.emit('participant:media-state', patch);
      }
    },
    [socket]
  );

  const createPeerConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
    }

    const pc = new RTCPeerConnection(iceConfigRef.current);
    pcRef.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && socket && socket.connected) {
        socket.emit('webrtc:ice-candidate', { candidate: event.candidate.toJSON() });
      }
    };

    pc.oniceconnectionstatechange = () => {
      setIceState(pc.iceConnectionState);
      if (pc.iceConnectionState === 'failed') {
        pc.restartIce();
      }
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'closed') {
        setQuality('standby');
      }
    };

    pc.onnegotiationneeded = async () => {
      if (!socket || !socket.connected) return;
      try {
        makingOfferRef.current = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          socket.emit('webrtc:offer', { sdp: pc.localDescription.toJSON() });
        }
      } catch (err) {
        console.error('[WebRTC] Negotiation error:', err);
      } finally {
        makingOfferRef.current = false;
      }
    };

    pc.ontrack = (event) => {
      const track = event.track;
      const [stream] = event.streams;

      if (track.kind === 'video') {
        const videoStream = stream || new MediaStream([track]);
        setRemoteScreenStream(videoStream);
        track.onended = () => {
          setRemoteScreenStream(null);
        };
        track.onmute = () => {
          // Track may mute briefly during renegotiation; check readyState
          if (track.readyState === 'ended') {
            setRemoteScreenStream(null);
          }
        };
      } else if (track.kind === 'audio') {
        const audioStream = stream || new MediaStream([track]);
        setRemoteAudioStream(audioStream);
        track.onended = () => {
          setRemoteAudioStream(null);
        };
      }
    };

    // Re-attach any active local tracks when peer connection is recreated
    if (screenStreamRef.current) {
      const videoTrack = screenStreamRef.current.getVideoTracks()[0];
      if (videoTrack && videoTrack.readyState === 'live') {
        sendersRef.current.screen = pc.addTrack(videoTrack, screenStreamRef.current);
      }
    }
    if (micStreamRef.current) {
      const audioTrack = micStreamRef.current.getAudioTracks()[0];
      if (audioTrack && audioTrack.readyState === 'live') {
        sendersRef.current.mic = pc.addTrack(audioTrack, micStreamRef.current);
      }
    }
    if (cameraStreamRef.current) {
      const camTrack = cameraStreamRef.current.getVideoTracks()[0];
      if (camTrack && camTrack.readyState === 'live') {
        sendersRef.current.camera = pc.addTrack(camTrack, cameraStreamRef.current);
      }
    }

    return pc;
  }, [socket]);

  // Fetch ICE/STUN/TURN configuration from backend
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    api.webrtc
      .iceConfig()
      .then((res) => {
        if (!cancelled && res.iceServers.length > 0) {
          iceConfigRef.current = { iceServers: res.iceServers };
          if (pcRef.current) {
            pcRef.current.setConfiguration(iceConfigRef.current);
          }
        }
      })
      .catch(() => {
        // Fallback STUN already set
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  // Initialize PeerConnection & attach Socket.IO signaling listeners
  useEffect(() => {
    if (!enabled || !socket) return;

    const pc = createPeerConnection();

    const handleOffer = async (payload: { sdp: RTCSessionDescriptionInit }) => {
      const currentPc = pcRef.current;
      if (!currentPc) return;

      try {
        const offerCollision =
          makingOfferRef.current || currentPc.signalingState !== 'stable';
        ignoreOfferRef.current = !polite && offerCollision;
        if (ignoreOfferRef.current) return;

        await currentPc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await currentPc.setLocalDescription();
        if (currentPc.localDescription) {
          socket.emit('webrtc:answer', { sdp: currentPc.localDescription.toJSON() });
        }
      } catch (err) {
        console.error('[WebRTC] Failed handling offer:', err);
      }
    };

    const handleAnswer = async (payload: { sdp: RTCSessionDescriptionInit }) => {
      const currentPc = pcRef.current;
      if (!currentPc) return;
      try {
        await currentPc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      } catch (err) {
        console.error('[WebRTC] Failed handling answer:', err);
      }
    };

    const handleIceCandidate = async (payload: { candidate: RTCIceCandidateInit }) => {
      const currentPc = pcRef.current;
      if (!currentPc) return;
      try {
        await currentPc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch (err) {
        if (!ignoreOfferRef.current) {
          console.error('[WebRTC] ICE candidate error:', err);
        }
      }
    };

    const handlePeerJoined = () => {
      // Recreate clean peer connection so tracks negotiate cleanly with new/reconnected peer
      createPeerConnection();
    };

    const handlePeerLeft = () => {
      setRemoteScreenStream(null);
      setRemoteAudioStream(null);
      setQuality('standby');
      setRttMs(null);
    };

    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIceCandidate);
    socket.on('room:peer-joined', handlePeerJoined);
    socket.on('room:peer-left', handlePeerLeft);

    return () => {
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIceCandidate);
      socket.off('room:peer-joined', handlePeerJoined);
      socket.off('room:peer-left', handlePeerLeft);
      pc.close();
      pcRef.current = null;
    };
  }, [enabled, socket, polite, createPeerConnection]);

  // Real WebRTC stats polling for connection quality indicator
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(async () => {
      const pc = pcRef.current;
      if (!pc || pc.iceConnectionState !== 'connected') {
        if (pc?.iceConnectionState === 'completed') {
          setQuality('excellent');
        }
        return;
      }

      try {
        const stats = await pc.getStats();
        let activeRttMs: number | null = null;
        stats.forEach((report) => {
          if (
            report.type === 'candidate-pair' &&
            report.state === 'succeeded' &&
            typeof report.currentRoundTripTime === 'number'
          ) {
            activeRttMs = Math.round(report.currentRoundTripTime * 1000);
          }
        });

        if (activeRttMs !== null) {
          setRttMs(activeRttMs);
          if (activeRttMs < 80) setQuality('excellent');
          else if (activeRttMs < 180) setQuality('good');
          else if (activeRttMs < 350) setQuality('fair');
          else setQuality('poor');
        } else {
          setQuality('good');
        }
      } catch {
        // Ignore transient stats errors
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [enabled]);

  const stopScreenShare = useCallback(() => {
    const stream = screenStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (pcRef.current && sendersRef.current.screen) {
      try {
        pcRef.current.removeTrack(sendersRef.current.screen);
      } catch {
        // Ignore if already removed
      }
      sendersRef.current.screen = undefined;
    }
    setLocalScreenStream(null);
    setIsScreenSharing(false);
    setShareSourceMode(null);
    emitMediaState({ isScreenSharing: false });
  }, [emitMediaState]);

  const startCameraShare = useCallback(
    async (requestedFacing?: 'environment' | 'user') => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onError?.('Camera access is not available in this browser.');
        return;
      }

      const targetFacing = requestedFacing || cameraFacingMode;

      try {
        // Release PiP camera first so mobile OS allows opening the target lens
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((t) => t.stop());
          cameraStreamRef.current = null;
          if (pcRef.current && sendersRef.current.camera) {
            try {
              pcRef.current.removeTrack(sendersRef.current.camera);
            } catch {}
            sendersRef.current.camera = undefined;
          }
          setLocalCameraStream(null);
          setIsCameraEnabled(false);
          emitMediaState({ isCameraEnabled: false });
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        const videoTrack = stream.getVideoTracks()[0];
        if (!videoTrack) {
          onError?.('No camera video track available.');
          return;
        }
        if ('contentHint' in videoTrack) {
          videoTrack.contentHint = 'detail';
        }

        if (screenStreamRef.current) {
          screenStreamRef.current.getTracks().forEach((t) => t.stop());
        }

        screenStreamRef.current = stream;
        setLocalScreenStream(stream);
        setIsScreenSharing(true);
        setShareSourceMode('camera');
        setCameraFacingMode(targetFacing);
        emitMediaState({ isScreenSharing: true });

        if (pcRef.current) {
          if (sendersRef.current.screen) {
            await sendersRef.current.screen.replaceTrack(videoTrack);
          } else {
            sendersRef.current.screen = pcRef.current.addTrack(videoTrack, stream);
          }
        }

        videoTrack.onended = () => {
          stopScreenShare();
        };
      } catch (err: any) {
        if (err?.name === 'NotAllowedError') {
          onError?.('Camera permission was declined. Please allow camera access in browser settings.');
        } else {
          onError?.(err?.message || 'Unable to start live camera share.');
        }
      }
    },
    [cameraFacingMode, emitMediaState, onError, stopScreenShare]
  );

  const flipShareCamera = useCallback(async () => {
    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
    await startCameraShare(nextFacing);
  }, [cameraFacingMode, startCameraShare]);

  const startScreenShare = useCallback(async () => {
    if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') {
      setScreenShareUnsupported(true);
      onError?.(
        'Mobile browsers block direct screen capture of other apps. Use Live Camera Share or Share Screenshot instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });

      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) {
        onError?.('No screen video track was selected.');
        return;
      }
      if ('contentHint' in videoTrack) {
        videoTrack.contentHint = 'detail';
      }

      // Stop previous share if active
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      screenStreamRef.current = stream;
      setLocalScreenStream(stream);
      setIsScreenSharing(true);
      setShareSourceMode('screen');
      emitMediaState({ isScreenSharing: true });

      if (pcRef.current) {
        if (sendersRef.current.screen) {
          await sendersRef.current.screen.replaceTrack(videoTrack);
        } else {
          sendersRef.current.screen = pcRef.current.addTrack(videoTrack, stream);
        }
      }

      videoTrack.onended = () => {
        stopScreenShare();
      };
    } catch (err: any) {
      if (err?.name === 'NotSupportedError' || err?.name === 'TypeError') {
        setScreenShareUnsupported(true);
        onError?.(
          'Screen sharing is unavailable on this mobile browser. Use Live Camera Share or Share Screenshot below.'
        );
      } else if (err?.name === 'NotAllowedError') {
        onError?.('Screen sharing permission was declined. You remain in control and can try again anytime.');
      } else {
        onError?.(err?.message || 'Unable to capture screen.');
      }
    }
  }, [emitMediaState, onError, stopScreenShare]);

  const toggleMic = useCallback(async () => {
    if (isMicEnabled) {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      if (pcRef.current && sendersRef.current.mic) {
        try {
          pcRef.current.removeTrack(sendersRef.current.mic);
        } catch {}
        sendersRef.current.mic = undefined;
      }
      setIsMicEnabled(false);
      emitMediaState({ isMicEnabled: false });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioTrack = stream.getAudioTracks()[0];
      micStreamRef.current = stream;
      if (pcRef.current && audioTrack) {
        sendersRef.current.mic = pcRef.current.addTrack(audioTrack, stream);
      }
      setIsMicEnabled(true);
      emitMediaState({ isMicEnabled: true });
    } catch {
      onError?.('Microphone permission denied or no microphone device available.');
    }
  }, [isMicEnabled, emitMediaState, onError]);

  const toggleCamera = useCallback(async () => {
    if (isCameraEnabled) {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
      if (pcRef.current && sendersRef.current.camera) {
        try {
          pcRef.current.removeTrack(sendersRef.current.camera);
        } catch {}
        sendersRef.current.camera = undefined;
      }
      setLocalCameraStream(null);
      setIsCameraEnabled(false);
      emitMediaState({ isCameraEnabled: false });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 } },
      });
      const camTrack = stream.getVideoTracks()[0];
      cameraStreamRef.current = stream;
      setLocalCameraStream(stream);
      if (pcRef.current && camTrack && !isScreenSharing) {
        sendersRef.current.camera = pcRef.current.addTrack(camTrack, stream);
      }
      setIsCameraEnabled(true);
      emitMediaState({ isCameraEnabled: true });
    } catch {
      onError?.('Camera permission denied or no webcam device found.');
    }
  }, [isCameraEnabled, isScreenSharing, emitMediaState, onError]);

  const cleanupMedia = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    micStreamRef.current = null;
    cameraStreamRef.current = null;
    setLocalScreenStream(null);
    setLocalCameraStream(null);
    setRemoteScreenStream(null);
    setRemoteAudioStream(null);
    setIsScreenSharing(false);
    setShareSourceMode(null);
    setIsMicEnabled(false);
    setIsCameraEnabled(false);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  return {
    localScreenStream,
    remoteScreenStream,
    localCameraStream,
    remoteAudioStream,
    isScreenSharing,
    shareSourceMode,
    cameraFacingMode,
    screenShareUnsupported,
    isMicEnabled,
    isCameraEnabled,
    iceState,
    quality,
    rttMs,
    startScreenShare,
    startCameraShare,
    flipShareCamera,
    stopScreenShare,
    toggleMic,
    toggleCamera,
    cleanupMedia,
  };
}

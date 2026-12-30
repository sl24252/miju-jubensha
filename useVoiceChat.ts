import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVoiceChatOptions {
  wsRef: React.MutableRefObject<WebSocket | null>;
  selfId: string;
  enabled: boolean;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export function useVoiceChat({ wsRef, selfId, enabled }: UseVoiceChatOptions) {
  const [micActive, setMicActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [localLevel, setLocalLevel] = useState(0);
  const [connectedPeers, setConnectedPeers] = useState<string[]>([]);
  const [remoteLevels, setRemoteLevels] = useState<Record<string, number>>({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteAudiosRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const analyserRafRef = useRef<number | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteAnalysersRef = useRef<Map<string, AnalyserNode>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const deafenedRef = useRef(false);

  useEffect(() => {
    deafenedRef.current = deafened;
  }, [deafened]);

  const sendSignal = useCallback(
    (type: 'rtc:offer' | 'rtc:answer' | 'rtc:ice', targetPlayerId: string, data: unknown) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, payload: { targetPlayerId, data } }));
      }
    },
    [wsRef]
  );

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audioCtxRef.current = new Ctx();
      }
    }
    if (audioCtxRef.current?.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const unlockAudioPlayback = useCallback(() => {
    ensureAudioContext();
    let anyBlocked = false;
    remoteAudiosRef.current.forEach((audio) => {
      audio.muted = deafenedRef.current;
      audio.volume = 1;
      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch(() => {
          anyBlocked = true;
        });
      }
    });
    if (!anyBlocked) {
      setPlaybackBlocked(false);
    }
  }, [ensureAudioContext]);

  const ensureLocalTracksOnPeer = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const senders = pc.getSenders();
    for (const track of stream.getAudioTracks()) {
      const alreadySending = senders.some((s) => s.track?.id === track.id);
      if (alreadySending) continue;
      const audioSender = senders.find((s) => s.track?.kind === 'audio');
      if (audioSender) {
        void audioSender.replaceTrack(track).catch(() => {});
      } else {
        pc.addTrack(track, stream);
      }
    }
  }, []);

  const cleanupPeer = useCallback((peerId: string) => {
    const pc = pcsRef.current.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.ontrack = null;
      pc.close();
      pcsRef.current.delete(peerId);
    }
    pendingIceRef.current.delete(peerId);
    const audio = remoteAudiosRef.current.get(peerId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      remoteAudiosRef.current.delete(peerId);
    }
    remoteAnalysersRef.current.delete(peerId);
    setConnectedPeers(Array.from(pcsRef.current.keys()));
  }, []);

  const flushPendingIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.get(peerId);
    if (!queue || queue.length === 0) return;
    pendingIceRef.current.delete(peerId);
    for (const cand of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidates
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (peerId: string) => {
      const existing = pcsRef.current.get(peerId);
      if (existing) {
        if (existing.connectionState !== 'closed' && existing.connectionState !== 'failed') {
          ensureLocalTracksOnPeer(existing);
          return existing;
        }
        cleanupPeer(peerId);
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcsRef.current.set(peerId, pc);
      ensureLocalTracksOnPeer(pc);

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendSignal('rtc:ice', peerId, e.candidate.toJSON());
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupPeer(peerId);
        } else {
          setConnectedPeers(Array.from(pcsRef.current.keys()));
        }
      };

      pc.ontrack = (e) => {
        const stream =
          e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]);
        let audio = remoteAudiosRef.current.get(peerId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.setAttribute('playsinline', 'true');
          audio.style.display = 'none';
          document.body.appendChild(audio);
          remoteAudiosRef.current.set(peerId, audio);
        }
        audio.muted = deafenedRef.current;
        audio.volume = 1;
        if (audio.srcObject !== stream) {
          audio.srcObject = stream;
        }

        const attemptPlay = () => {
          if (!audio) return;
          const p = audio.play();
          if (p) {
            p.then(() => setPlaybackBlocked(false)).catch(() => {
              setPlaybackBlocked(true);
            });
          }
        };
        attemptPlay();
        e.track.onunmute = () => attemptPlay();

        try {
          const ctx = ensureAudioContext();
          if (ctx) {
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            remoteAnalysersRef.current.set(peerId, analyser);
          }
        } catch {
          // ignore analyser failure
        }
        setConnectedPeers(Array.from(pcsRef.current.keys()));
      };

      return pc;
    },
    [cleanupPeer, ensureAudioContext, ensureLocalTracksOnPeer, sendSignal]
  );

  const handleRtcSignal = useCallback(
    async (type: string, payload: any) => {
      if (!enabled) return;
      try {
        if (type === 'rtc:peer-joined') {
          const peerId = String(payload?.peerId ?? '');
          if (!peerId || peerId === selfId || !localStreamRef.current) return;
          const pc = createPeerConnection(peerId);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendSignal('rtc:offer', peerId, offer);
        } else if (type === 'rtc:offer') {
          const fromId = String(payload?.fromPlayerId ?? '');
          if (!fromId || !payload?.data) return;
          const pc = createPeerConnection(fromId);
          const polite = selfId > fromId;
          if (pc.signalingState !== 'stable') {
            if (!polite) {
              return;
            }
            await pc.setLocalDescription({ type: 'rollback' });
          }
          await pc.setRemoteDescription(new RTCSessionDescription(payload.data));
          await flushPendingIce(fromId, pc);
          ensureLocalTracksOnPeer(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal('rtc:answer', fromId, answer);
        } else if (type === 'rtc:answer') {
          const fromId = String(payload?.fromPlayerId ?? '');
          const pc = pcsRef.current.get(fromId);
          if (pc && payload?.data && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.data));
            await flushPendingIce(fromId, pc);
          }
        } else if (type === 'rtc:ice') {
          const fromId = String(payload?.fromPlayerId ?? '');
          const cand = payload?.data as RTCIceCandidateInit | undefined;
          if (!fromId || !cand) return;
          const pc = pcsRef.current.get(fromId);
          if (!pc || !pc.remoteDescription) {
            const list = pendingIceRef.current.get(fromId) ?? [];
            list.push(cand);
            pendingIceRef.current.set(fromId, list);
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          }
        }
      } catch {
        // Ignore transient signaling race conditions
      }
    },
    [createPeerConnection, enabled, ensureLocalTracksOnPeer, flushPendingIce, selfId, sendSignal]
  );

  const startMic = useCallback(
    async (otherPlayerIds: string[] = []) => {
      setVoiceError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setVoiceError('当前浏览器环境不支持麦克风连麦');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        localStreamRef.current = stream;
        setMicActive(true);
        setMuted(false);

        const ctx = ensureAudioContext();
        if (ctx) {
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          localAnalyserRef.current = analyser;
        }
        unlockAudioPlayback();

        // Notify room mute state
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({ type: 'rtc:mute-state', payload: { muted: false } })
          );
        }

        // Initiate WebRTC offers to all currently connected peers
        for (const peerId of otherPlayerIds) {
          if (peerId === selfId) continue;
          const pc = createPeerConnection(peerId);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendSignal('rtc:offer', peerId, offer);
        }
      } catch {
        setVoiceError('无法访问麦克风，请在浏览器中授予麦克风权限后重试。');
        setMicActive(false);
      }
    },
    [createPeerConnection, ensureAudioContext, selfId, sendSignal, unlockAudioPlayback, wsRef]
  );

  const stopMic = useCallback(
    (silent = false) => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      localAnalyserRef.current = null;
      setMicActive(false);
      setLocalLevel(0);
      setMuted(true);
      setPlaybackBlocked(false);
      if (!silent && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({ type: 'rtc:mute-state', payload: { muted: true } })
        );
      }
      Array.from(pcsRef.current.keys()).forEach(cleanupPeer);
    },
    [cleanupPeer, wsRef]
  );

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !muted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMuted(nextMuted);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'rtc:mute-state', payload: { muted: nextMuted } })
      );
    }
  }, [muted, wsRef]);

  const toggleDeafen = useCallback(() => {
    const next = !deafenedRef.current;
    deafenedRef.current = next;
    setDeafened(next);
    remoteAudiosRef.current.forEach((audio) => {
      audio.muted = next;
      if (!next) {
        audio.volume = 1;
        void audio.play().catch(() => setPlaybackBlocked(true));
      }
    });
    if (!next) {
      ensureAudioContext();
    }
  }, [ensureAudioContext]);

  // Real-time audio level meter via AnalyserNode
  useEffect(() => {
    if (!enabled) return;
    const dataBuf = new Uint8Array(64);
    let lastUpdate = 0;

    const tick = (ts: number) => {
      if (ts - lastUpdate > 90) {
        lastUpdate = ts;
        if (localAnalyserRef.current && !muted) {
          localAnalyserRef.current.getByteFrequencyData(dataBuf);
          const avg =
            dataBuf.reduce((sum, v) => sum + v, 0) / Math.max(1, dataBuf.length);
          setLocalLevel(Math.min(1, avg / 90));
        } else {
          setLocalLevel(0);
        }

        const nextRemote: Record<string, number> = {};
        remoteAnalysersRef.current.forEach((analyser, peerId) => {
          analyser.getByteFrequencyData(dataBuf);
          const avg =
            dataBuf.reduce((sum, v) => sum + v, 0) / Math.max(1, dataBuf.length);
          nextRemote[peerId] = Math.min(1, avg / 90);
        });
        setRemoteLevels(nextRemote);
      }
      analyserRafRef.current = requestAnimationFrame(tick);
    };

    analyserRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (analyserRafRef.current) {
        cancelAnimationFrame(analyserRafRef.current);
      }
    };
  }, [enabled, muted]);

  useEffect(() => {
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      Array.from(pcsRef.current.keys()).forEach(cleanupPeer);
    };
  }, [cleanupPeer]);

  return {
    micActive,
    muted,
    deafened,
    playbackBlocked,
    voiceError,
    localLevel,
    remoteLevels,
    connectedPeers,
    startMic,
    stopMic,
    toggleMute,
    toggleDeafen,
    unlockAudioPlayback,
    handleRtcSignal,
  };
}

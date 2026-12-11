import { useEffect, useRef, useState } from 'react';
import { describeHandTracking } from './trackingFeedback.js';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const COLORS = { Right: '#EF4444', Left: '#3B82F6' };
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

function drawHands(canvas, video, hands, connections) {
  if (!canvas || !video.videoWidth || !video.videoHeight) return;
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const lineWidth = Math.max(1, canvas.width / 480);
  ctx.lineWidth = lineWidth;
  for (const hand of hands) {
    const color = COLORS[hand.handedness] || '#ffffff';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    for (const { start, end } of connections) {
      const a = hand.landmarks[start];
      const b = hand.landmarks[end];
      ctx.beginPath();
      ctx.moveTo(a.x * canvas.width, a.y * canvas.height);
      ctx.lineTo(b.x * canvas.width, b.y * canvas.height);
      ctx.stroke();
    }
    hand.landmarks.forEach((point, index) => {
      const radius = lineWidth * (FINGERTIPS.has(index) ? 1.6 : 1);
      ctx.beginPath();
      ctx.arc(point.x * canvas.width, point.y * canvas.height, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

export function useHandTracker(enabled, onFrame, { expectedHands, expectedSide } = {}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const callbackRef = useRef(onFrame);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const feedbackOptions = useRef({});
  callbackRef.current = onFrame;
  feedbackOptions.current = { expectedHands, expectedSide };

  useEffect(() => {
    if (!enabled) {
      setStatus('idle');
      return undefined;
    }
    let cancelled = false;
    let stream;
    let landmarker;
    let animation;
    let lastTime = -1;
    let previousCount = 0;
    let lastCountTime = -Infinity;
    let lastFeedbackTime = -Infinity;
    let pendingFeedback = '';
    let pendingSince = 0;
    const video = videoRef.current;
    function dispose() {
      stream?.getTracks().forEach((track) => track.stop());
      stream = undefined;
      if (video) video.srcObject = null;
      landmarker?.close();
      landmarker = undefined;
    }
    setStatus('loading');
    setError('');
    setFeedback('');

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires a supported browser on HTTPS or localhost.');
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        if (cancelled) return;
        const vision = await FilesetResolver.forVisionTasks(WASM_URL);
        if (cancelled) return;
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        }).catch(() => HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        }));
        if (cancelled) { dispose(); return; }
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user' } });
        if (cancelled) { dispose(); return; }
        video.srcObject = stream;
        await video.play();
        if (cancelled) { dispose(); return; }
        setStatus('ready');
        function tick() {
          if (cancelled) return;
          if (video.readyState >= 2 && video.currentTime !== lastTime) {
            lastTime = video.currentTime;
            const now = performance.now();
            const result = landmarker.detectForVideo(video, now);
            // Detection uses the original camera frame. CSS mirrors video and canvas together.
            const hands = result.landmarks.map((landmarks, index) => ({
              landmarks,
              handedness: result.handedness?.[index]?.[0]?.categoryName || 'Unknown',
            }));
            drawHands(canvasRef.current, video, hands, HandLandmarker.HAND_CONNECTIONS);
            if (now - lastCountTime > 2400) previousCount = 0;
            if (hands.length >= previousCount) {
              previousCount = hands.length;
              lastCountTime = now;
            }
            if (now - lastFeedbackTime >= 100) {
              lastFeedbackTime = now;
              const { expectedHands, expectedSide } = feedbackOptions.current;
              const next = describeHandTracking(hands, previousCount, expectedHands, expectedSide);
              if (next !== pendingFeedback) {
                pendingFeedback = next;
                pendingSince = now;
              } else if (now - pendingSince >= 250) {
                setFeedback(next);
              }
            }
            callbackRef.current?.(hands);
          }
          animation = requestAnimationFrame(tick);
        }
        tick();
      } catch (cause) {
        if (!cancelled) {
          setStatus('error');
          setError(cause.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser and try again.' : cause.message || 'Unable to start hand tracking.');
        }
      }
    }
    start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(animation);
      dispose();
    };
  }, [enabled]);

  return { videoRef, canvasRef, status, error, feedback };
}

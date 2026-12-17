import { useCallback, useEffect, useRef, useState } from 'react';
import { FULLSCREEN_VERTEX_SHADER } from '../shaders/common';
import { FALLBACK_FRAGMENT_SHADER, getWorldShaderEntry } from '../shaders/registry';
import { ViewMode, WorldId } from '../types/worlds';
import { SpatialPose } from './useSpatialControls';

interface CompiledProgram {
  program: WebGLProgram;
  aPosition: number;
  uResolution: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uCamPos: WebGLUniformLocation | null;
  uCamYawPitch: WebGLUniformLocation | null;
  uPortalMode: WebGLUniformLocation | null;
  uFade: WebGLUniformLocation | null;
  uSeed: WebGLUniformLocation | null;
}

interface TransitionState {
  active: boolean;
  fromWorldId: WorldId;
  fromPose: SpatialPose;
  elapsed: number;
  duration: number;
}

function viewModeToInt(mode: ViewMode): number {
  if (mode === 'portal') return 1;
  if (mode === 'blend') return 2;
  return 0;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    console.warn('[MirageAR WebGL] Shader compile error:', log);
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createCompiledProgram(
  gl: WebGLRenderingContext,
  fragSource: string
): CompiledProgram | null {
  const vert = compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER);
  if (!vert) return null;

  let frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);
  if (!frag && fragSource !== FALLBACK_FRAGMENT_SHADER) {
    console.warn('[MirageAR WebGL] Falling back to atmospheric placeholder shader.');
    frag = compileShader(gl, gl.FRAGMENT_SHADER, FALLBACK_FRAGMENT_SHADER);
  }
  if (!frag) {
    gl.deleteShader(vert);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }

  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);

  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[MirageAR WebGL] Program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  return {
    program,
    aPosition: gl.getAttribLocation(program, 'aPosition'),
    uResolution: gl.getUniformLocation(program, 'uResolution'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uCamPos: gl.getUniformLocation(program, 'uCamPos'),
    uCamYawPitch: gl.getUniformLocation(program, 'uCamYawPitch'),
    uPortalMode: gl.getUniformLocation(program, 'uPortalMode'),
    uFade: gl.getUniformLocation(program, 'uFade'),
    uSeed: gl.getUniformLocation(program, 'uSeed'),
  };
}

interface UseWebGLRendererOptions {
  worldId: WorldId;
  viewMode: ViewMode;
  stepSpatial: (dt: number) => SpatialPose;
  enabled: boolean;
}

export function useWebGLRenderer({
  worldId,
  viewMode,
  stepSpatial,
  enabled,
}: UseWebGLRendererOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const glRef = useRef<WebGLRenderingContext | null>(null);
  const quadBufferRef = useRef<WebGLBuffer | null>(null);
  const programCacheRef = useRef<Map<string, CompiledProgram>>(new Map());
  const contextLostRef = useRef(false);

  const activeWorldRef = useRef<WorldId>(worldId);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const stepSpatialRef = useRef(stepSpatial);
  stepSpatialRef.current = stepSpatial;
  viewModeRef.current = viewMode;

  const lastPoseRef = useRef<SpatialPose>({
    camPos: [0, 0, 0],
    yawPitch: [0, 0],
  });

  const transitionRef = useRef<TransitionState>({
    active: false,
    fromWorldId: worldId,
    fromPose: { camPos: [0, 0, 0], yawPitch: [0, 0] },
    elapsed: 0,
    duration: 0.7,
  });

  const introFadeRef = useRef(0);
  const elapsedTimeRef = useRef(0);

  // Crisp adaptive scaling: 1.0 default, 0.78 minimum, scales up to 1.5x DPR
  const scaleRef = useRef(1.0);
  const emaFrameMsRef = useRef(16.7);
  const slowFrameStreakRef = useRef(0);
  const fastFrameStreakRef = useRef(0);
  const lastSizeRef = useRef({ w: 0, h: 0 });

  useEffect(() => {
    if (worldId !== activeWorldRef.current) {
      transitionRef.current = {
        active: true,
        fromWorldId: activeWorldRef.current,
        fromPose: {
          camPos: [...lastPoseRef.current.camPos] as [number, number, number],
          yawPitch: [...lastPoseRef.current.yawPitch] as [number, number],
        },
        elapsed: 0,
        duration: 0.7,
      };
      activeWorldRef.current = worldId;
    }
  }, [worldId]);

  const getProgramForWorld = useCallback((gl: WebGLRenderingContext, id: WorldId) => {
    const entry = getWorldShaderEntry(id);
    const cacheKey = entry.fragmentSource;
    const cached = programCacheRef.current.get(cacheKey);
    if (cached) return cached;

    const compiled = createCompiledProgram(gl, entry.fragmentSource);
    if (compiled) {
      programCacheRef.current.set(cacheKey, compiled);
    }
    return compiled;
  }, []);

  const syncCanvasResolution = useCallback((force = false) => {
    const canvas = canvasRef.current;
    const gl = glRef.current;
    if (!canvas || !gl) return;

    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, Math.round(rect.width || canvas.clientWidth || window.innerWidth));
    const cssHeight = Math.max(1, Math.round(rect.height || canvas.clientHeight || window.innerHeight));

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const renderScale = Math.max(0.78, Math.min(1.0, scaleRef.current));
    const targetW = Math.max(2, Math.round(cssWidth * dpr * renderScale));
    const targetH = Math.max(2, Math.round(cssHeight * dpr * renderScale));

    if (force || targetW !== lastSizeRef.current.w || targetH !== lastSizeRef.current.h) {
      canvas.width = targetW;
      canvas.height = targetH;
      gl.viewport(0, 0, targetW, targetH);
      lastSizeRef.current = { w: targetW, h: targetH };
    }
  }, []);

  const drawWorldPass = useCallback(
    (
      gl: WebGLRenderingContext,
      id: WorldId,
      pose: SpatialPose,
      time: number,
      fade: number
    ) => {
      const compiled = getProgramForWorld(gl, id);
      const quadBuf = quadBufferRef.current;
      if (!compiled || !quadBuf) return;

      const entry = getWorldShaderEntry(id);
      gl.useProgram(compiled.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(compiled.aPosition);
      gl.vertexAttribPointer(compiled.aPosition, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(compiled.uResolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(compiled.uTime, time);
      gl.uniform3f(compiled.uCamPos, pose.camPos[0], pose.camPos[1], pose.camPos[2]);
      gl.uniform2f(compiled.uCamYawPitch, pose.yawPitch[0], pose.yawPitch[1]);
      gl.uniform1i(compiled.uPortalMode, viewModeToInt(viewModeRef.current));
      gl.uniform1f(compiled.uFade, fade);
      gl.uniform1f(compiled.uSeed, entry.world.seed);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    [getProgramForWorld]
  );

  const renderFrameNow = useCallback(
    (pose: SpatialPose) => {
      const gl = glRef.current;
      if (!gl || contextLostRef.current) return;

      syncCanvasResolution(false);
      // Clear to opaque dark in Full mode so no light backdrop can ever bleed through;
      // clear to transparent black in Portal/Blend modes so live video shows cleanly.
      const isFullMode = viewModeRef.current === 'full';
      gl.clearColor(0.043, 0.055, 0.071, isFullMode ? 1.0 : 0.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const time = elapsedTimeRef.current;
      const introFade = introFadeRef.current;
      const trans = transitionRef.current;

      if (trans.active) {
        const rawT = Math.max(0, Math.min(1, trans.elapsed / trans.duration));
        const smoothT = rawT * rawT * (3 - 2 * rawT);

        // Pass 1: outgoing world establishes crisp RGB & exact alpha (1.0 in Full mode)
        gl.disable(gl.BLEND);
        drawWorldPass(gl, trans.fromWorldId, trans.fromPose, time, introFade);

        // Pass 2: incoming world blends RGB smoothly over outgoing shader frame while preserving destination alpha
        gl.enable(gl.BLEND);
        gl.blendColor(0, 0, 0, smoothT);
        gl.blendFuncSeparate(
          gl.CONSTANT_ALPHA,
          gl.ONE_MINUS_CONSTANT_ALPHA,
          gl.ZERO,
          gl.ONE
        );
        drawWorldPass(gl, activeWorldRef.current, pose, time, introFade);
        gl.disable(gl.BLEND);
      } else {
        gl.disable(gl.BLEND);
        drawWorldPass(gl, activeWorldRef.current, pose, time, introFade);
      }

      lastPoseRef.current.camPos[0] = pose.camPos[0];
      lastPoseRef.current.camPos[1] = pose.camPos[1];
      lastPoseRef.current.camPos[2] = pose.camPos[2];
      lastPoseRef.current.yawPitch[0] = pose.yawPitch[0];
      lastPoseRef.current.yawPitch[1] = pose.yawPitch[1];
    },
    [drawWorldPass, syncCanvasResolution]
  );

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initGL = () => {
      const contextAttrs: WebGLContextAttributes = {
        alpha: true,
        premultipliedAlpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      };

      const gl =
        (canvas.getContext('webgl', contextAttrs) as WebGLRenderingContext | null) ||
        (canvas.getContext('experimental-webgl', contextAttrs) as WebGLRenderingContext | null);

      if (!gl) {
        setWebglUnsupported(true);
        return false;
      }

      glRef.current = gl;
      programCacheRef.current.clear();

      const quadVerts = new Float32Array([
        -1, -1, 1, -1, -1, 1,
        -1, 1, 1, -1, 1, 1,
      ]);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
      quadBufferRef.current = buffer;

      scaleRef.current = 1.0;
      slowFrameStreakRef.current = 0;
      fastFrameStreakRef.current = 0;
      syncCanvasResolution(true);
      return true;
    };

    if (!initGL()) {
      return;
    }

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      contextLostRef.current = true;
    };

    const handleContextRestored = () => {
      contextLostRef.current = false;
      initGL();
    };

    const handleResize = () => {
      syncCanvasResolution(true);
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        syncCanvasResolution(true);
      });
      resizeObserver.observe(canvas);
    }

    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);

      const frameMs = Math.max(1, Math.min(100, now - lastTs));
      const dt = frameMs * 0.001;
      lastTs = now;

      elapsedTimeRef.current += dt;
      introFadeRef.current = Math.min(1, introFadeRef.current + dt * 3.0);

      if (transitionRef.current.active) {
        transitionRef.current.elapsed += dt;
        if (transitionRef.current.elapsed >= transitionRef.current.duration) {
          transitionRef.current.active = false;
        }
      }

      // Conservative adaptive resolution scaling: 0.78..1.0, only drops if rolling average stays > 42ms
      emaFrameMsRef.current = emaFrameMsRef.current * 0.94 + frameMs * 0.06;
      if (emaFrameMsRef.current > 42) {
        slowFrameStreakRef.current += 1;
        fastFrameStreakRef.current = 0;
        if (slowFrameStreakRef.current >= 45 && scaleRef.current > 0.78) {
          slowFrameStreakRef.current = 0;
          scaleRef.current = Math.max(0.78, Number((scaleRef.current - 0.05).toFixed(2)));
        }
      } else if (emaFrameMsRef.current < 26) {
        fastFrameStreakRef.current += 1;
        slowFrameStreakRef.current = 0;
        if (fastFrameStreakRef.current >= 45 && scaleRef.current < 1.0) {
          fastFrameStreakRef.current = 0;
          scaleRef.current = Math.min(1.0, Number((scaleRef.current + 0.04).toFixed(2)));
        }
      } else {
        slowFrameStreakRef.current = Math.max(0, slowFrameStreakRef.current - 1);
      }

      const pose = stepSpatialRef.current(dt);
      renderFrameNow(pose);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('resize', handleResize);

      const gl = glRef.current;
      if (gl) {
        programCacheRef.current.forEach((compiled) => {
          gl.deleteProgram(compiled.program);
        });
        programCacheRef.current.clear();
        if (quadBufferRef.current) {
          gl.deleteBuffer(quadBufferRef.current);
          quadBufferRef.current = null;
        }
      }
      glRef.current = null;
    };
  }, [enabled, renderFrameNow, syncCanvasResolution]);

  const captureSnapshot = useCallback(
    async (
      videoEl: HTMLVideoElement | null,
      isCameraActive: boolean,
      currentPose: SpatialPose
    ): Promise<'shared' | 'downloaded' | 'cancelled' | 'failed'> => {
      const glCanvas = canvasRef.current;
      if (!glCanvas) return 'failed';

      renderFrameNow(currentPose);
      const gl = glRef.current;
      if (gl) {
        gl.finish();
      }

      const cssW = Math.max(1, Math.floor(glCanvas.clientWidth || window.innerWidth));
      const cssH = Math.max(1, Math.floor(glCanvas.clientHeight || window.innerHeight));
      const exportScale = Math.min(window.devicePixelRatio || 1, 2);
      const outW = Math.min(1920, Math.round(cssW * exportScale));
      const outH = Math.min(1920, Math.round(cssH * exportScale));

      const offscreen = document.createElement('canvas');
      offscreen.width = outW;
      offscreen.height = outH;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return 'failed';

      const shouldCompositeVideo =
        isCameraActive &&
        viewModeRef.current !== 'full' &&
        videoEl !== null &&
        videoEl.readyState >= 2 &&
        videoEl.videoWidth > 0 &&
        videoEl.videoHeight > 0;

      if (shouldCompositeVideo && videoEl) {
        const vidAspect = videoEl.videoWidth / videoEl.videoHeight;
        const outAspect = outW / outH;
        let sx = 0;
        let sy = 0;
        let sw = videoEl.videoWidth;
        let sh = videoEl.videoHeight;

        if (vidAspect > outAspect) {
          sw = videoEl.videoHeight * outAspect;
          sx = (videoEl.videoWidth - sw) * 0.5;
        } else {
          sh = videoEl.videoWidth / outAspect;
          sy = (videoEl.videoHeight - sh) * 0.5;
        }

        ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, outW, outH);
      } else {
        ctx.fillStyle = '#0B0E12';
        ctx.fillRect(0, 0, outW, outH);
      }

      ctx.drawImage(glCanvas, 0, 0, outW, outH);

      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `miragear-${activeWorldRef.current}-${stamp}.png`;

      try {
        const blob = await new Promise<Blob | null>((resolve) =>
          offscreen.toBlob((b) => resolve(b), 'image/png')
        );

        if (blob && typeof File !== 'undefined' && typeof navigator !== 'undefined' && navigator.share) {
          const file = new File([blob], filename, { type: 'image/png' });
          const shareData: ShareData = { files: [file], title: 'MirageAR' };
          if (!navigator.canShare || navigator.canShare({ files: [file] })) {
            try {
              await navigator.share(shareData);
              return 'shared';
            } catch (shareErr) {
              if (shareErr instanceof Error && shareErr.name === 'AbortError') {
                return 'cancelled';
              }
              // Fall through to direct download when share sheet is unsupported/blocked
            }
          }
        }

        const downloadUrl = blob ? URL.createObjectURL(blob) : offscreen.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = filename;
        link.href = downloadUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        if (blob) {
          window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
        }
        return 'downloaded';
      } catch (err) {
        console.warn('[MirageAR] Snapshot export failed:', err);
        return 'failed';
      }
    },
    [renderFrameNow]
  );

  return {
    canvasRef,
    webglUnsupported,
    captureSnapshot,
  };
}

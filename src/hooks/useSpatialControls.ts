import { useCallback, useEffect, useRef } from 'react';

export interface SpatialPose {
  camPos: [number, number, number];
  yawPitch: [number, number];
}

interface ResetAnimState {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: [number, number, number];
  targetPos: [number, number, number];
  startYawPitch: [number, number];
  targetYawPitch: [number, number];
}

interface DeviceOrientationEventiOS extends DeviceOrientationEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function shortestAngleDeg(current: number, baseline: number): number {
  let diff = ((current - baseline + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export function useSpatialControls(
  initialPos: [number, number, number],
  initialYawPitch: [number, number],
  walkSpeed: number
) {
  const walkSpeedRef = useRef(walkSpeed);
  walkSpeedRef.current = walkSpeed;

  // Base pose (manual look + walking position)
  const basePosRef = useRef<[number, number, number]>([...initialPos]);
  const manualYawPitchRef = useRef<[number, number]>([...initialYawPitch]);

  // Smoothly rendered final pose read directly by WebGL loop
  const poseRef = useRef<SpatialPose>({
    camPos: [...initialPos],
    yawPitch: [...initialYawPitch],
  });

  // Gyroscope relative tracking
  const gyroEnabledRef = useRef(false);
  const gyroBaselineRef = useRef<{ alpha: number; beta: number } | null>(null);
  const gyroTargetOffsetRef = useRef<[number, number]>([0, 0]);
  const gyroSmoothOffsetRef = useRef<[number, number]>([0, 0]);

  // Movement inputs
  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const velocityRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const bobPhaseRef = useRef(0);
  const bobAmountRef = useRef(0);

  // Pointer drag look state
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
  }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
  });

  // Smooth reset / world-switch animation
  const resetAnimRef = useRef<ResetAnimState>({
    active: false,
    elapsed: 0,
    duration: 0.45,
    startPos: [...initialPos],
    targetPos: [...initialPos],
    startYawPitch: [...initialYawPitch],
    targetYawPitch: [...initialYawPitch],
  });

  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    if (event.alpha === null || event.beta === null) return;

    if (!gyroBaselineRef.current) {
      gyroBaselineRef.current = { alpha: event.alpha, beta: event.beta };
      return;
    }

    const dAlpha = shortestAngleDeg(event.alpha, gyroBaselineRef.current.alpha);
    const dBeta = clamp(event.beta - gyroBaselineRef.current.beta, -75, 75);

    const degToRad = Math.PI / 180;
    // Turning phone right decreases compass alpha, so negate dAlpha for intuitive look right
    gyroTargetOffsetRef.current = [-dAlpha * degToRad, dBeta * degToRad * 0.85];
  }, []);

  const enableGyroListener = useCallback(() => {
    if (gyroEnabledRef.current || typeof window === 'undefined') return;
    if ('DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', handleOrientation, true);
      gyroEnabledRef.current = true;
    }
  }, [handleOrientation]);

  const requestGyroPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return false;
    }

    const DOE = window.DeviceOrientationEvent as unknown as DeviceOrientationEventiOS;
    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res === 'granted') {
          enableGyroListener();
          return true;
        }
        return false;
      } catch {
        return false;
      }
    }

    enableGyroListener();
    return true;
  }, [enableGyroListener]);

  // Keyboard WASD / Arrow keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const code = e.code;
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        keysRef.current.add(code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (gyroEnabledRef.current) {
        window.removeEventListener('deviceorientation', handleOrientation, true);
        gyroEnabledRef.current = false;
      }
    };
  }, [handleOrientation]);

  const setJoystickVector = useCallback((x: number, y: number) => {
    joystickRef.current.x = clamp(x, -1, 1);
    joystickRef.current.y = clamp(y, -1, 1);
  }, []);

  const resetView = useCallback(
    (targetPos: [number, number, number], targetYawPitch: [number, number], instant = false) => {
      gyroBaselineRef.current = null;
      gyroTargetOffsetRef.current = [0, 0];
      gyroSmoothOffsetRef.current = [0, 0];
      velocityRef.current = { x: 0, z: 0 };

      if (instant) {
        resetAnimRef.current.active = false;
        basePosRef.current = [...targetPos];
        manualYawPitchRef.current = [...targetYawPitch];
        poseRef.current = {
          camPos: [...targetPos],
          yawPitch: [...targetYawPitch],
        };
        return;
      }

      resetAnimRef.current = {
        active: true,
        elapsed: 0,
        duration: 0.48,
        startPos: [...basePosRef.current],
        targetPos: [...targetPos],
        startYawPitch: [...manualYawPitchRef.current],
        targetYawPitch: [...targetYawPitch],
      };
    },
    []
  );

  // Pointer drag look handlers to attach to the interactive canvas layer
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (dragStateRef.current.active) return;
    resetAnimRef.current.active = false;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (!dragStateRef.current.active || dragStateRef.current.pointerId !== e.pointerId) {
      return;
    }
    const dx = e.clientX - dragStateRef.current.lastX;
    const dy = e.clientY - dragStateRef.current.lastY;
    dragStateRef.current.lastX = e.clientX;
    dragStateRef.current.lastY = e.clientY;

    const sensitivity = 0.0044;
    manualYawPitchRef.current[0] -= dx * sensitivity;
    manualYawPitchRef.current[1] = clamp(
      manualYawPitchRef.current[1] - dy * sensitivity,
      -1.22,
      1.22
    );
  }, []);

  const onPointerUpOrCancel = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (dragStateRef.current.pointerId !== e.pointerId) return;
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  }, []);

  // Called once per animation frame inside the unified WebGL render loop
  const step = useCallback((dt: number) => {
    const safeDt = clamp(dt, 0.001, 0.05);

    // Smooth gyro interpolation
    const gyroLerp = 1 - Math.exp(-safeDt * 9.0);
    gyroSmoothOffsetRef.current[0] +=
      (gyroTargetOffsetRef.current[0] - gyroSmoothOffsetRef.current[0]) * gyroLerp;
    gyroSmoothOffsetRef.current[1] +=
      (gyroTargetOffsetRef.current[1] - gyroSmoothOffsetRef.current[1]) * gyroLerp;

    if (resetAnimRef.current.active) {
      const anim = resetAnimRef.current;
      anim.elapsed += safeDt;
      const rawT = clamp(anim.elapsed / anim.duration, 0, 1);
      // Cubic ease-out
      const t = 1 - Math.pow(1 - rawT, 3);

      basePosRef.current[0] = anim.startPos[0] + (anim.targetPos[0] - anim.startPos[0]) * t;
      basePosRef.current[1] = anim.startPos[1] + (anim.targetPos[1] - anim.startPos[1]) * t;
      basePosRef.current[2] = anim.startPos[2] + (anim.targetPos[2] - anim.startPos[2]) * t;

      manualYawPitchRef.current[0] =
        anim.startYawPitch[0] + (anim.targetYawPitch[0] - anim.startYawPitch[0]) * t;
      manualYawPitchRef.current[1] =
        anim.startYawPitch[1] + (anim.targetYawPitch[1] - anim.startYawPitch[1]) * t;

      if (rawT >= 1) {
        anim.active = false;
      }
    } else {
      // Combine virtual joystick & keyboard inputs
      const keys = keysRef.current;
      let moveX = joystickRef.current.x;
      let moveY = joystickRef.current.y;

      if (keys.has('KeyW') || keys.has('ArrowUp')) moveY += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveY -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;

      const mag = Math.hypot(moveX, moveY);
      if (mag > 1) {
        moveX /= mag;
        moveY /= mag;
      }

      const combinedYaw = manualYawPitchRef.current[0] + gyroSmoothOffsetRef.current[0];
      const forwardX = Math.sin(combinedYaw);
      const forwardZ = Math.cos(combinedYaw);
      const rightX = Math.cos(combinedYaw);
      const rightZ = -Math.sin(combinedYaw);

      const speed = walkSpeedRef.current;
      const targetVx = (forwardX * moveY + rightX * moveX) * speed;
      const targetVz = (forwardZ * moveY + rightZ * moveX) * speed;

      const accel = 1 - Math.exp(-safeDt * 8.5);
      velocityRef.current.x += (targetVx - velocityRef.current.x) * accel;
      velocityRef.current.z += (targetVz - velocityRef.current.z) * accel;

      basePosRef.current[0] += velocityRef.current.x * safeDt;
      basePosRef.current[2] += velocityRef.current.z * safeDt;

      // Subtle organic vertical head bob while walking
      const horizSpeed = Math.hypot(velocityRef.current.x, velocityRef.current.z);
      const speedNorm = clamp(horizSpeed / Math.max(speed, 0.1), 0, 1);
      bobAmountRef.current += (speedNorm - bobAmountRef.current) * (1 - Math.exp(-safeDt * 7.0));
      if (bobAmountRef.current > 0.01) {
        bobPhaseRef.current += safeDt * (6.2 + speedNorm * 2.2);
      }
    }

    const bobOffset = Math.sin(bobPhaseRef.current) * 0.045 * bobAmountRef.current;
    const finalYaw = manualYawPitchRef.current[0] + gyroSmoothOffsetRef.current[0];
    const finalPitch = clamp(
      manualYawPitchRef.current[1] + gyroSmoothOffsetRef.current[1],
      -1.25,
      1.25
    );

    poseRef.current.camPos[0] = basePosRef.current[0];
    poseRef.current.camPos[1] = basePosRef.current[1] + bobOffset;
    poseRef.current.camPos[2] = basePosRef.current[2];
    poseRef.current.yawPitch[0] = finalYaw;
    poseRef.current.yawPitch[1] = finalPitch;

    return poseRef.current;
  }, []);

  return {
    poseRef,
    step,
    setJoystickVector,
    resetView,
    requestGyroPermission,
    lookHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerUpOrCancel,
      onPointerCancel: onPointerUpOrCancel,
    },
  };
}

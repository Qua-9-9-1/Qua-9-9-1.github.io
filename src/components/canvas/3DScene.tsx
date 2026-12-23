import { useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Suspense, useRef, type ReactNode } from 'react';
import SafeCanvas from './SafeCanvas';
import Model3D from './3DModel';
import Shape3D from './3DShape';
import type { ScreenOptions } from './ScreenTexture';

type ModelProps = {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  wireframe?: boolean;
  fit?: number;
  screen?: ScreenOptions;
};

type ShapeProps = {
  type?: 'sphere' | 'cube' | 'cone' | 'cylinder' | 'torus' | 'pyramid';
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  color?: string;
  wireframe?: boolean;
  size?: number;
  textureUrl?: string;
  fragmentShaderUrl?: string;
  vertexShaderUrl?: string;
};

export type Scene3DProps = {
  models?: ModelProps[];
  shapes?: ShapeProps[];
  cursor?: boolean;
  debug?: boolean;
  /** Gentle left/right sway of the camera around the model (not a full turn). */
  autoRotate?: boolean;
  /** Max sway angle on each side, in radians. */
  swayAngle?: number;
  rotationSpeed?: number;
  fov?: number;
  cameraPosition?: [number, number, number];
  /** 'always' = animated, 'demand' = render only when needed, 'never' = paused */
  frameloop?: 'always' | 'demand' | 'never';
  /** Shown instead of the scene when WebGL is unavailable. */
  fallback?: ReactNode;
};

const TARGET: [number, number, number] = [0, 0, 0];

function CameraController({
  autoRotate = false,
  rotationSpeed = 0.5,
  swayAngle = 0.45,
  enableControls = false,
}) {
  // Distance / height of the initial camera, kept while swaying.
  const base = useRef<{ radius: number; y: number } | null>(null);
  useFrame((state) => {
    if (!autoRotate || enableControls) return;
    const cam = state.camera;
    base.current ??= {
      radius: Math.hypot(cam.position.x, cam.position.z),
      y: cam.position.y,
    };
    const angle =
      Math.sin(state.clock.getElapsedTime() * rotationSpeed) * swayAngle;
    cam.position.set(
      Math.sin(angle) * base.current.radius,
      base.current.y,
      Math.cos(angle) * base.current.radius
    );
    cam.lookAt(TARGET[0], TARGET[1], TARGET[2]);
  });

  if (enableControls) {
    return <OrbitControls enableRotate={!autoRotate} />;
  }
  return null;
}

export default function Scene3D({
  models,
  shapes,
  cursor = false,
  debug = false,
  autoRotate = false,
  rotationSpeed = 0.5,
  swayAngle,
  fov = 55,
  cameraPosition = [0, 0, 5],
  frameloop = 'always',
  fallback,
}: Scene3DProps) {
  return (
    <SafeCanvas
      fallback={fallback}
      style={{ width: '100%', height: '100%' }}
      frameloop={frameloop}
      dpr={[1, 1.5]}
      gl={{ powerPreference: 'high-performance', antialias: true }}
      camera={{
        position: cameraPosition,
        fov: fov,
        near: 0.1,
        far: 1000,
      }}
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.95} />
        <directionalLight position={[2, 2, 2]} />
        {models?.map((props, i) => (
          <Model3D key={i} {...props} />
        ))}
        {shapes?.map((props, i) => (
          <Shape3D key={`shape-${i}`} {...props} />
        ))}

        {debug && <axesHelper args={[100]} />}
        {(cursor || autoRotate) && (
          <CameraController
            autoRotate={autoRotate}
            rotationSpeed={rotationSpeed}
            swayAngle={swayAngle}
            enableControls={cursor}
          />
        )}
      </Suspense>
    </SafeCanvas>
  );
}

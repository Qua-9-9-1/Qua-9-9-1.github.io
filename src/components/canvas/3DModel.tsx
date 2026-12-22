import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import ScreenTexture, { type ScreenOptions } from './ScreenTexture';

type Model3DProps = {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  /** Ignored when `fit` is set. */
  scale?: number | [number, number, number];
  /**
   * Size (world units) of the model's largest dimension. The model is also
   * re-centred on its bounding box, so it rotates / sways around its middle
   * whatever the pivot of the GLB file.
   */
  fit?: number;
  wireframe?: boolean;
  /** Animated code editor on the model's screen material. */
  screen?: ScreenOptions;
};

/** Bounding box of the model in its own space (independent of where it's mounted). */
function measure(scene: THREE.Object3D) {
  scene.updateMatrixWorld(true);
  const toLocal = scene.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  const m = new THREE.Matrix4();
  scene.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    part
      .copy(mesh.geometry.boundingBox!)
      .applyMatrix4(m.multiplyMatrices(toLocal, mesh.matrixWorld));
    box.union(part);
  });
  const size = box.getSize(new THREE.Vector3());
  return {
    offset: box.getCenter(new THREE.Vector3()).negate().toArray(),
    largest: Math.max(size.x, size.y, size.z) || 1,
  };
}

export default function Model3D({
  url,
  position,
  rotation,
  scale,
  fit,
  wireframe = false,
  screen,
}: Model3DProps) {
  const { scene } = useGLTF(url);
  const { offset, largest } = useMemo(() => measure(scene), [scene]);

  // Layout effect: applied before the first frame is drawn.
  useLayoutEffect(() => {
    scene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((mat) => {
        if ('wireframe' in mat) mat.wireframe = wireframe;
      });
    });
  }, [scene, wireframe]);

  return (
    <>
      {fit ? (
        <group position={position} rotation={rotation} scale={fit / largest}>
          <primitive object={scene} position={offset} />
        </group>
      ) : (
        <primitive
          object={scene}
          position={position}
          rotation={rotation}
          scale={scale}
        />
      )}
      {screen && <ScreenTexture scene={scene} {...screen} />}
    </>
  );
}

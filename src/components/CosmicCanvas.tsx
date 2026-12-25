/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useRef, useEffect, useMemo, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { themeColor, useTheme } from '../lib/theme';
import { Particles } from './Particles';
import { ForceFields } from './ForceFields';
import { OtherPlayers, LocalCursor } from './OtherPlayers';

function SceneInteraction({ mousePosRef }: { mousePosRef: React.MutableRefObject<THREE.Vector3 | null> }) {
  const sendCursor = useGameStore((state) => state.sendCursor);
  const addForce = useGameStore((state) => state.addForce);
  const { camera, gl } = useThree();

  useEffect(() => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const updateMousePos = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const target = new THREE.Vector3();
      raycaster.ray.intersectPlane(plane, target);
      mousePosRef.current = target;
      return target;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const pos = updateMousePos(e.clientX, e.clientY);
      sendCursor({ x: pos.x, y: pos.y, z: pos.z });
    };

    const handlePointerDown = (e: PointerEvent) => {
      window.focus(); // Ensure window has focus for keyboard events
      // Ignore clicks on links, buttons and form fields
      const target = e.target as HTMLElement | null;
      if (target?.closest('a, button, input, textarea, select, label, [data-no-force]')) return;
      // Only react while the canvas is on screen
      const rect = gl.domElement.getBoundingClientRect();
      if (e.clientY < rect.top || e.clientY > rect.bottom) return;
      // Only trigger on left click or touch
      if (e.button === 0 || e.pointerType === 'touch') {
        const pos = updateMousePos(e.clientX, e.clientY);
        addForce({ x: pos.x, y: pos.y, z: pos.z }, 'attractor');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (mousePosRef.current) {
          addForce({ x: mousePosRef.current.x, y: mousePosRef.current.y, z: mousePosRef.current.z }, 'repulsor');
        }
      }
    };

    const handleContextMenu = (e: Event) => e.preventDefault();

    // Attach to window to catch everything, even if scaled or outside canvas
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('contextmenu', handleContextMenu);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [camera, gl, addForce, sendCursor, mousePosRef]);

  return null;
}

function RotatingStars() {
  const groupRef = useRef<THREE.Group>(null);
  
  useFrame((state, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.02;
      groupRef.current.rotation.x += delta * 0.01;
    }
  });

  return (
    <group ref={groupRef}>
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
    </group>
  );
}

export function CosmicCanvas() {
  const mousePosRef = useRef<THREE.Vector3 | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const theme = useTheme((state) => state.theme);
  const { background, ember } = useMemo(() => ({ background: themeColor('--color-night'), ember: themeColor('--ember') }), [theme]);

  // Pause rendering when the hero is scrolled out of view
  useEffect(() => {
    if (!wrapRef.current) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="w-full h-full absolute inset-0">
      <Canvas camera={{ position: [0, 0, 20], fov: 60 }} frameloop={visible ? 'always' : 'never'} dpr={[1, 1.75]}>
        <color attach="background" args={[background]} />
        
        <ambientLight intensity={0.2} />
        
        {!theme.light && <RotatingStars />}
        
        <Particles mousePosRef={mousePosRef} ember={ember} light={theme.light} />
        <ForceFields />
        <OtherPlayers />
        <LocalCursor mousePosRef={mousePosRef} />
        
        <SceneInteraction mousePosRef={mousePosRef} />
        
        {/* On a light page the glow would wash everything out */}
        {!theme.light && (
          <EffectComposer>
            <Bloom luminanceThreshold={0.2} mipmapBlur intensity={1.5} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}

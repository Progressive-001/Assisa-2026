// The paper: a real-feeling sheet floating in Assisa's world. A thin three.js plane whose surface
// ripples in a slow travelling wave (a sheet held up in a light breeze), turned and lifted by the
// scene, lit from above-left so the ripples catch the light, with the form drawn on it (formCanvas).
// Everything moves by frame number, so every render is the same.
import { ThreeCanvas } from '@remotion/three'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import * as THREE from 'three'
import { lettering } from '../theme'
import { drawForm, type FormState } from './formCanvas'

/** A4, in scene units. */
const W = 2.1
const H = 2.97

export type PaperPose = {
  /** Where the sheet sits (scene units; 0,0 is the centre of the frame). */
  x: number
  y: number
  /** Size (1 = the sheet fills about two-thirds of the frame's height). */
  scale: number
  /** Turn, in radians. */
  rotX: number
  rotY: number
  rotZ: number
  /** How much it ripples: 0 = flat, 1 = a gentle breeze. */
  wave: number
  /** 0 → 1: fades in. */
  opacity: number
}

function Sheet({ form, pose, shadow }: { form: FormState; pose: PaperPose; shadow: number }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  // The form is drawn on a canvas, which only uses a font that has already arrived: wait for
  // Inter (every weight the form uses) before the first frame is taken, then draw again.
  const [fonts, setFonts] = useState(0)
  const [waiting] = useState(() => delayRender('The form’s lettering (Inter) for the paper'))
  useEffect(() => {
    void lettering().finally(() => {
      setFonts(1)
      continueRender(waiting)
    })
  }, [waiting])

  const canvas = useMemo(() => document.createElement('canvas'), [])
  const texture = useMemo(() => {
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    return tex
  }, [canvas])
  const geometry = useMemo(() => new THREE.PlaneGeometry(W, H, 48, 68), [])
  // The shadow under the sheet (a bright stage only): a soft dark shape, a little larger than the paper.
  const shade = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 362
    const g = c.getContext('2d')
    if (g) {
      g.filter = 'blur(16px)'
      g.fillStyle = 'rgba(15, 25, 50, 0.6)'
      g.fillRect(34, 34, 188, 294)
    }
    return new THREE.CanvasTexture(c)
  }, [])
  const rest = useMemo(() => Float32Array.from(geometry.attributes.position.array as Float32Array), [geometry])
  // What is on the canvas now: the form is only drawn again when what is written on it changes.
  const drawn = useRef('')

  // Before each frame is taken: the form as it is now, and the ripple.
  useLayoutEffect(() => {
    const now = JSON.stringify(form) + fonts
    if (drawn.current !== now) {
      drawn.current = now
      drawForm(canvas, form)
      // three.js objects are changed in place, by design (one texture and one sheet for the whole film).
      // oxlint-disable-next-line react/immutability
      texture.needsUpdate = true
    }
    // Two slow waves across the sheet, a little stronger towards the free right edge and the
    // corners, so it reads as paper (stiff enough to hold its shape), not cloth.
    const pos = geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3]
    const y = rest[i * 3 + 1]
    const edge = 0.35 + 0.65 * ((x + W / 2) / W)
    const corner = Math.max(0, Math.abs(y) / (H / 2) - 0.55)
    const z =
      pose.wave *
      (0.075 * Math.sin(x * 2.1 - t * 1.5 + y * 0.6) * edge +
        0.035 * Math.sin(y * 1.9 + t * 1.05 + x * 0.8) +
        0.06 * corner * corner * Math.sin(t * 1.3 + x * 1.7))
      pos.setZ(i, z)
    }
    // oxlint-disable-next-line react/immutability
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }, [canvas, texture, geometry, rest, form, pose.wave, t, fonts])

  useEffect(() => () => {
    texture.dispose()
    geometry.dispose()
  }, [texture, geometry])

  return (
    <>
      {shadow > 0 && (
        <mesh position={[pose.x + 0.05 * pose.scale, pose.y - 0.1 * pose.scale, -0.1]} rotation={[pose.rotX, pose.rotY, pose.rotZ]} scale={pose.scale * 1.3}>
          <planeGeometry args={[W, H]} />
          <meshBasicMaterial map={shade} transparent opacity={shadow * pose.opacity} depthWrite={false} />
        </mesh>
      )}
      <mesh geometry={geometry} position={[pose.x, pose.y, 0]} rotation={[pose.rotX, pose.rotY, pose.rotZ]} scale={pose.scale}>
        <meshStandardMaterial map={texture} roughness={0.93} metalness={0} side={THREE.DoubleSide} transparent opacity={pose.opacity} />
      </mesh>
    </>
  )
}

/** The paper, filling the frame's layer; the scene places it with `pose`. */
export default function PaperSheet({ form, pose, shadow = 0 }: { form: FormState; pose: PaperPose; shadow?: number }) {
  const { width, height } = useVideoConfig()
  return (
    // `flat`: no film-style tone curve, so the paper stays its own warm white.
    <ThreeCanvas flat width={width} height={height} camera={{ fov: 32, position: [0, 0, 6.4] }} gl={{ antialias: true, alpha: true }}>
      {/* Soft room light, a key light from above-left (the ripples catch it), and a faint lime
          fill from below: Assisa's world. */}
      <ambientLight intensity={2.1} color="#fff6e8" />
      <directionalLight position={[-2.5, 3.2, 4]} intensity={1.25} />
      <pointLight position={[-3, -3, 2.5]} intensity={3.5} color="#e4f222" distance={9} />
      <Sheet form={form} pose={pose} shadow={shadow} />
    </ThreeCanvas>
  )
}

"use client";

import { useEffect, useRef, useState } from "react";
import "./hardware.css";

/**
 * The Ashwin desk device, modelled procedurally (millimetres, Y up, front faces +Z):
 * a rounded enclosure with the twin arcade buttons on top (Nasatya blue, Dasra orange),
 * an LED status ring between them, a speaker grille on the front, a small OLED, and a
 * 58 mm thermal slip coming out of the back.
 */
const BODY = { w: 150, h: 44, d: 100, r: 10 };
const BTN = { x: 42, z: 10, r: 19, bezel: 23, cap: 8, travel: 4 };
const RING = { z: -6, R: 12, tube: 1.7 };

const KIT: { name: string; note: string; size?: string }[] = [
  { name: "ESP32-S3 + INMP441 mic", note: "Push-to-talk audio over Wi-Fi", size: "₹900" },
  { name: "MAX98357A amp + 3 W speaker", note: "Loud enough for a crowded OPD", size: "₹450" },
  { name: "2 arcade buttons", note: "Nasatya (doctor) and Dasra (patient)", size: "₹200" },
  { name: "WS2812 LED ring", note: "Listening, thinking, speaking, red flag", size: "₹250" },
  { name: "58 mm thermal printer", note: "Optional: the take-home slip with a QR voice note", size: "add-on" },
];

function labelTexture(THREE: typeof import("three"), text: string, color: string, w = 256, h = 64) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.font = "600 34px Inter, system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function slipTexture(THREE: typeof import("three")) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 200;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fbfaf6";
  g.fillRect(0, 0, 256, 200);
  g.fillStyle = "#1b1b1b";
  g.font = "700 22px Inter, system-ui, sans-serif";
  g.fillText("Pantoprazole 40 mg", 16, 40);
  g.font = "500 18px system-ui, sans-serif";
  g.fillText("☀  ·  ·  ☾     14 days", 16, 72);
  g.fillStyle = "#555";
  for (let i = 0; i < 3; i++) g.fillRect(16, 96 + i * 18, 150 + ((i * 37) % 60), 6);
  // a little QR-ish block
  g.fillStyle = "#1b1b1b";
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if ((x * 7 + y * 3) % 5 < 3) g.fillRect(190 + x * 7, 110 + y * 7, 6, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The device in 3D. Three.js loads only when the section is near the screen; rendering pauses
 * while it is off screen. The buttons take turns pressing, and the ring lights in the speaker's colour.
 */
export function Hardware() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let disposed = false;
    let cleanup = () => {};

    const start = async () => {
      setStatus("loading");
      try {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        const { RoundedBoxGeometry } = await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
        if (disposed) return;

        const disposables: { dispose: () => void }[] = [];
        const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;

        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6f2, 1.6));
        const key = new THREE.DirectionalLight(0xffffff, 2.4);
        key.position.set(120, 260, 200);
        scene.add(key);
        const rim = new THREE.DirectionalLight(0xa9d8ff, 1.2);
        rim.position.set(-220, 120, -160);
        scene.add(rim);

        const camera = new THREE.PerspectiveCamera(30, 1, 1, 6000);
        const controls = new OrbitControls(camera, canvas);
        controls.enableZoom = false;
        controls.enablePan = false;
        controls.enableDamping = true;
        controls.minPolarAngle = 0.2;
        controls.maxPolarAngle = Math.PI / 2.05;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const rig = new THREE.Group();
        const top = BODY.h;

        // ---- enclosure
        const shell = keep(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.7, metalness: 0 }));
        const body = new THREE.Mesh(keep(new RoundedBoxGeometry(BODY.w, BODY.h, BODY.d, 6, BODY.r)), shell);
        body.position.y = BODY.h / 2;
        rig.add(body);
        // a darker top plate inset, like a printed faceplate
        const plate = new THREE.Mesh(
          keep(new RoundedBoxGeometry(BODY.w - 14, 1.2, BODY.d - 14, 4, 6)),
          keep(new THREE.MeshStandardMaterial({ color: 0x0b1d3a, roughness: 0.55, metalness: 0.05 })),
        );
        plate.position.y = top + 0.3;
        rig.add(plate);

        // ---- the twin buttons
        const bezelMat = keep(new THREE.MeshStandardMaterial({ color: 0x1a2436, roughness: 0.4, metalness: 0.2 }));
        const mkButton = (x: number, color: number) => {
          const g = new THREE.Group();
          const bezel = new THREE.Mesh(keep(new THREE.CylinderGeometry(BTN.bezel, BTN.bezel, 3, 64)), bezelMat);
          bezel.position.y = 1.5;
          g.add(bezel);
          const capMat = keep(
            new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.2, emissive: color, emissiveIntensity: 0.08 }),
          );
          const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(BTN.r * 0.92, BTN.r, BTN.cap, 64)), capMat);
          cap.position.y = 3 + BTN.cap / 2;
          g.add(cap);
          const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(BTN.r * 0.92, 48, 16, 0, Math.PI * 2, 0, 0.35)), capMat);
          dome.scale.y = 0.6;
          dome.position.y = 3 + BTN.cap - BTN.r * 0.92 * Math.cos(0.35) * 0.6;
          g.add(dome);
          g.position.set(x, top + 0.9, BTN.z);
          rig.add(g);
          return { cap, dome, capMat, rest: cap.position.y, restDome: dome.position.y };
        };
        const nasatya = mkButton(-BTN.x, 0x2f6fe4);
        const dasra = mkButton(BTN.x, 0xf2780c);

        // labels under each button
        const mkLabel = (text: string, x: number, color: string) => {
          const tex = keep(labelTexture(THREE, text, color));
          const m = new THREE.Mesh(
            keep(new THREE.PlaneGeometry(40, 10)),
            keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true })),
          );
          m.rotation.x = -Math.PI / 2;
          m.position.set(x, top + 1, BTN.z + BTN.bezel + 8);
          rig.add(m);
        };
        mkLabel("NASATYA", -BTN.x, "#9fc0ff");
        mkLabel("DASRA", BTN.x, "#ffc58f");

        // ---- LED ring
        const ringMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9c8cff, emissiveIntensity: 1.4, roughness: 0.3 }));
        const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(RING.R, RING.tube, 16, 72)), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, top + 1.6, RING.z);
        rig.add(ring);
        const glow = new THREE.PointLight(0x9c8cff, 0, 90, 2);
        glow.position.set(0, top + 12, RING.z);
        rig.add(glow);

        // ---- OLED strip
        const oledTex = keep(labelTexture(THREE, "Ashwin · தமிழ்", "#e9f2ff", 320, 64));
        const oled = new THREE.Mesh(
          keep(new THREE.BoxGeometry(46, 1.2, 11)),
          keep(new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.2 })),
        );
        oled.position.set(0, top + 0.9, -30);
        rig.add(oled);
        const oledFace = new THREE.Mesh(
          keep(new THREE.PlaneGeometry(42, 8.4)),
          keep(new THREE.MeshBasicMaterial({ map: oledTex, transparent: true })),
        );
        oledFace.rotation.x = -Math.PI / 2;
        oledFace.position.set(0, top + 1.55, -30);
        rig.add(oledFace);

        // ---- speaker grille on the front
        const hole = keep(new THREE.CylinderGeometry(1.3, 1.3, 1, 16));
        const holeMat = keep(new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.9 }));
        const cols = 13;
        const rows = 3;
        const grille = new THREE.InstancedMesh(hole, holeMat, cols * rows);
        const m4 = new THREE.Matrix4();
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
        let k = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            m4.compose(new THREE.Vector3((c - (cols - 1) / 2) * 5, BODY.h / 2 + (r - 1) * 5, BODY.d / 2), q, new THREE.Vector3(1, 1, 1));
            grille.setMatrixAt(k++, m4);
          }
        rig.add(grille);

        // ---- the printed slip, curling out of the back
        const slip = new THREE.Mesh(
          keep(new THREE.PlaneGeometry(48, 38, 1, 8)),
          keep(new THREE.MeshStandardMaterial({ map: keep(slipTexture(THREE)), side: THREE.DoubleSide, roughness: 0.95 })),
        );
        const pos = slip.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          pos.setZ(i, -(((y + 19) / 38) ** 2) * 8);
        }
        slip.geometry.computeVertexNormals();
        slip.position.set(0, top + 19, -BODY.d / 2 + 6);
        slip.rotation.x = -0.18;
        rig.add(slip);
        const slot = new THREE.Mesh(
          keep(new THREE.BoxGeometry(56, 1.4, 4)),
          keep(new THREE.MeshStandardMaterial({ color: 0x1a2436 })),
        );
        slot.position.set(0, top + 0.8, -BODY.d / 2 + 6);
        rig.add(slot);

        scene.add(rig);
        rig.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(rig);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        // soft contact shadow on the "table"
        const shadowTex = (() => {
          const c = document.createElement("canvas");
          c.width = c.height = 128;
          const g = c.getContext("2d")!;
          const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
          grd.addColorStop(0, "rgba(11,29,58,0.32)");
          grd.addColorStop(1, "rgba(11,29,58,0)");
          g.fillStyle = grd;
          g.fillRect(0, 0, 128, 128);
          return keep(new THREE.CanvasTexture(c));
        })();
        const shadow = new THREE.Mesh(
          keep(new THREE.PlaneGeometry(size.x * 1.5, size.z * 1.6)),
          keep(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })),
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(center.x, 0.2, center.z);
        scene.add(shadow);

        // three-quarter front view, from above (it's a desk device)
        const radius = size.length() / 2;
        const dist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.78;
        controls.target.set(center.x, center.y * 0.7, center.z);
        const home = new THREE.Vector3(0.55, 0.85, 1).normalize().multiplyScalar(dist).add(controls.target);
        camera.position.copy(home);
        camera.near = dist / 40;
        camera.far = dist * 8;

        const resize = () => {
          const cw = canvas.clientWidth;
          const ch = canvas.clientHeight;
          if (!cw || !ch) return;
          renderer.setSize(cw, ch, false);
          camera.aspect = cw / ch;
          camera.updateProjectionMatrix();
        };
        resize();
        controls.update();
        const ro = new ResizeObserver(resize);
        ro.observe(canvas);

        // The buttons take turns: doctor speaks (blue), patient replies (orange), Ashwin thinks (violet)
        const BLUE = new THREE.Color(0x2f6fe4);
        const ORANGE = new THREE.Color(0xf2780c);
        const IDLE = new THREE.Color(0x9c8cff);
        const ringColor = IDLE.clone();
        const press = (b: typeof nasatya, amount: number) => {
          b.cap.position.y = b.rest - amount * BTN.travel;
          b.dome.position.y = b.restDome - amount * BTN.travel;
          b.capMat.emissiveIntensity = 0.08 + amount * 0.5;
        };

        let touched = false;
        controls.addEventListener("start", () => (touched = true));
        let raf = 0;
        let onScreen = true;
        const t0 = performance.now();
        const sph = new THREE.Spherical().setFromVector3(home.clone().sub(controls.target));
        const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          if (!onScreen) return;
          const t = (now - t0) / 1000;
          if (!touched && !still) {
            const sw = sph.clone();
            sw.theta = sph.theta + Math.sin(t * 0.3) * 0.5;
            camera.position.setFromSpherical(sw).add(controls.target);
          }
          if (!still) {
            const ph = t % 6; // 0-2 doctor, 2.5-4.5 patient
            const pd = ease(Math.min(ph / 0.15, 1)) * (1 - ease((ph - 1.8) / 0.15));
            const pp = ph > 2.5 ? ease(Math.min((ph - 2.5) / 0.15, 1)) * (1 - ease((ph - 4.3) / 0.15)) : 0;
            press(nasatya, ph < 2 ? pd : 0);
            press(dasra, pp);
            const target = ph < 2 ? BLUE : ph > 2.5 && ph < 4.5 ? ORANGE : IDLE;
            ringColor.lerp(target, 0.08);
            ringMat.emissive.copy(ringColor);
            glow.color.copy(ringColor);
            glow.intensity = 0.6 + Math.sin(t * 6) * 0.25;
            ring.rotation.z = t * 0.8;
          }
          controls.update();
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(loop);
        const vis = new IntersectionObserver(([e]) => (onScreen = e.isIntersecting));
        vis.observe(canvas);

        setStatus("ready");

        cleanup = () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          vis.disconnect();
          controls.dispose();
          grille.dispose();
          disposables.forEach((d) => d.dispose());
          renderer.dispose();
        };
      } catch (err) {
        console.error("Hardware viewer", err);
        if (!disposed) setStatus("error");
      }
    };

    // load three.js only when the section is about to be seen
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        void start();
      },
      { rootMargin: "400px 0px" },
    );
    near.observe(wrap);

    return () => {
      disposed = true;
      near.disconnect();
      cleanup();
    };
  }, []);

  return (
    <section className="hw" id="hardware" aria-label="Ashwin hardware">
      <div className="hw-copy">
        <p className="eyebrow">Hardware</p>
        <h2>Two buttons. One speaker. Under ₹2,500.</h2>
        <p className="hw-lede">
          The patient needs no phone, app, literacy or login. They press the orange button and talk. The button pressed
          tells Ashwin who is speaking, so it never guesses in a crowded OPD. Drag the model to look around it.
        </p>
        <ul className="hw-kit">
          {KIT.map((k) => (
            <li key={k.name}>
              <span className="tx">
                <strong>{k.name}</strong>
                <small>{k.note}</small>
              </span>
              {k.size && <span className="dim">{k.size}</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="hw-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className="hw-canvas" aria-label="3D model of the Ashwin desk device" role="img" />
        {status !== "ready" && (
          <div className="hw-status" aria-live="polite">
            {status === "error" ? "3D preview isn't available in this browser" : "Loading 3D model…"}
          </div>
        )}
        <span className="hw-hint" aria-hidden>
          <svg viewBox="0 0 20 20">
            <path d="M3 10a7 3.2 0 0 0 14 0M17 10a7 3.2 0 0 0-14 0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2.4" />
            <path d="m14.6 6.6 2.4.9-.9 2.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Drag to rotate
        </span>
      </div>
    </section>
  );
}

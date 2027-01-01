import { Component, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { PLACES, type Place } from "@/data/places";
import { useGlobe } from "@/lib/globe-store";
import { focusLocalPoint, globeSpin, latLonToVector3, markDragSample, noteInteraction, stepSpin } from "./math";

const FOCUS_DIR = new THREE.Vector3(0, 0.045, 1).normalize();
const SUN = new THREE.Vector3(4.2, 1.35, 2.4).normalize();

const earthVert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const earthFrag = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform vec3 sunDirection;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 sun = normalize(sunDirection);
    vec3 viewDir = normalize(cameraPosition - vWorld);
    float ndl = dot(n, sun);
    float dayMix = smoothstep(-0.08, 0.3, ndl);
    vec3 dayC = sRGBTransferEOTF(texture2D(dayMap, vUv)).rgb;
    vec3 nightC = sRGBTransferEOTF(texture2D(nightMap, vUv)).rgb;
    vec3 color = mix(nightC * 1.35 + dayC * 0.04, dayC, dayMix);
    float terminator = smoothstep(-0.04, 0.02, ndl) * (1.0 - smoothstep(0.16, 0.45, ndl));
    color += vec3(0.45, 0.28, 0.16) * terminator * 0.16;
    vec3 halfDir = normalize(sun + viewDir);
    float spec = pow(max(dot(n, halfDir), 0.0), 42.0);
    float water = smoothstep(0.02, 0.18, dayC.b - max(dayC.r, dayC.g * 0.92));
    color += vec3(0.72, 0.82, 0.9) * spec * water * dayMix * 0.45;
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.4);
    color += vec3(0.42, 0.55, 0.66) * rim * 0.16;
    gl_FragColor = linearToOutputTexel(vec4(color, 1.0));
  }
`;

const cloudVert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const cloudFrag = /* glsl */ `
  uniform sampler2D cloudMap;
  uniform vec3 sunDirection;
  varying vec2 vUv;
  varying vec3 vNormalW;
  void main() {
    float mask = texture2D(cloudMap, vUv).a;
    float ndl = dot(normalize(vNormalW), normalize(sunDirection));
    float day = smoothstep(-0.12, 0.35, ndl);
    float alpha = mask * (0.05 + 0.42 * day);
    vec3 col = vec3(0.9, 0.93, 0.96) * (0.4 + 0.6 * day);
    gl_FragColor = linearToOutputTexel(vec4(col, alpha));
  }
`;

const atmosVert = /* glsl */ `
  varying vec3 vNormalV;
  void main() {
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const atmosFrag = /* glsl */ `
  varying vec3 vNormalV;
  void main() {
    float intensity = pow(0.62 - dot(normalize(vNormalV), vec3(0.0, 0.0, 1.0)), 3.1);
    vec3 col = vec3(0.5, 0.64, 0.74) * intensity * 0.72;
    gl_FragColor = linearToOutputTexel(vec4(col, 1.0));
  }
`;

function buildGraticule(radius: number) {
  const positions: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const push = (lat0: number, lon0: number, lat1: number, lon1: number) => {
    latLonToVector3(lat0, lon0, radius, a);
    latLonToVector3(lat1, lon1, radius, b);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };
  for (let lat = -60; lat <= 60; lat += 30) {
    for (let lon = -180; lon < 180; lon += 3) push(lat, lon, lat, lon + 3);
  }
  for (let lon = -180; lon < 180; lon += 30) {
    for (let lat = -78; lat < 78; lat += 3) push(lat, lon, lat + 3, lon);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function buildStars(count: number) {
  const positions = new Float32Array(count * 3);
  let seed = 0xdecaf;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const r = 14 + rand() * 18;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return geo;
}

function Starfield() {
  const geo = useMemo(() => buildStars(520), []);
  const ref = useRef<THREE.Points>(null);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    if (ref.current && !globeSpin.reduced) ref.current.rotation.y += dt * 0.006;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial
        color="#d5dde6"
        size={0.042}
        sizeAttenuation
        transparent
        opacity={0.7}
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  );
}

function Earth() {
  const maps = useTexture({
    day: `${import.meta.env.BASE_URL}textures/earth-day.jpg`,
    night: `${import.meta.env.BASE_URL}textures/earth-night.jpg`,
    clouds: `${import.meta.env.BASE_URL}textures/earth-clouds.png`,
  });
  const clouds = useRef<THREE.Mesh>(null);

  const materials = useMemo(() => {
    for (const tex of [maps.day, maps.night, maps.clouds]) {
      tex.colorSpace = THREE.NoColorSpace;
      tex.anisotropy = 8;
    }
    const earth = new THREE.ShaderMaterial({
      uniforms: {
        dayMap: { value: maps.day },
        nightMap: { value: maps.night },
        sunDirection: { value: SUN },
      },
      vertexShader: earthVert,
      fragmentShader: earthFrag,
    });
    const cloud = new THREE.ShaderMaterial({
      uniforms: {
        cloudMap: { value: maps.clouds },
        sunDirection: { value: SUN },
      },
      vertexShader: cloudVert,
      fragmentShader: cloudFrag,
      transparent: true,
      depthWrite: false,
    });
    return { earth, cloud };
  }, [maps]);

  useEffect(
    () => () => {
      materials.earth.dispose();
      materials.cloud.dispose();
    },
    [materials],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    if (
      clouds.current &&
      !globeSpin.reduced &&
      !globeSpin.dragging &&
      useGlobe.getState().autoEnabled
    ) {
      clouds.current.rotation.y += dt * 0.012;
    }
  });

  return (
    <group>
      <mesh
        material={materials.earth}
        onClick={(event) => {
          event.stopPropagation();
          if (globeSpin.dragged) return;
          useGlobe.getState().clearSelection();
        }}
      >
        <sphereGeometry args={[1, 80, 56]} />
      </mesh>
      <mesh ref={clouds} material={materials.cloud}>
        <sphereGeometry args={[1.014, 64, 40]} />
      </mesh>
    </group>
  );
}

function Graticule() {
  const geo = useMemo(() => buildGraticule(1.006), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color="#9aa8b5" transparent opacity={0.16} depthWrite={false} />
    </lineSegments>
  );
}

function Atmosphere() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosVert,
        fragmentShader: atmosFrag,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh material={material} scale={1.07}>
      <sphereGeometry args={[1, 48, 32]} />
    </mesh>
  );
}

let glowTexture: THREE.Texture | null = null;

function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    glowTexture = new THREE.Texture();
    return glowTexture;
  }
  const fill = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  fill.addColorStop(0, "rgba(255,255,255,1)");
  fill.addColorStop(0.16, "rgba(236,242,247,0.95)");
  fill.addColorStop(0.38, "rgba(186,204,218,0.28)");
  fill.addColorStop(1, "rgba(186,204,218,0)");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  glowTexture = tex;
  return tex;
}

function Marker({ place }: { place: Place }) {
  const selected = useGlobe((state) => state.selectedId === place.id);
  const hovered = useGlobe((state) => state.hoverId === place.id);
  const pose = useMemo(() => {
    const p = latLonToVector3(place.lat, place.lon, 1.02);
    const normal = p.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    return { p, q, label: normal.clone().multiplyScalar(0.09) };
  }, [place]);
  const halo = useRef<THREE.Sprite>(null);
  const phase = useMemo(() => place.lat * 0.17 + place.lon * 0.05, [place.lat, place.lon]);
  const map = useMemo(() => getGlowTexture(), []);

  useFrame(({ clock }) => {
    const sprite = halo.current;
    if (!sprite) return;
    const beat = globeSpin.reduced ? 1 : 1 + Math.sin(clock.elapsedTime * 1.7 + phase) * 0.08;
    const size = (selected ? 0.2 : hovered ? 0.16 : 0.13) * beat;
    sprite.scale.set(size, size, 1);
  });

  return (
    <group position={pose.p}>
      <mesh
        onClick={(event) => {
          event.stopPropagation();
          if (globeSpin.dragged) return;
          useGlobe.getState().select(place.id);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          useGlobe.getState().setHover(place.id);
          const canvas = event.nativeEvent.target;
          if (canvas instanceof HTMLElement) canvas.style.cursor = "pointer";
        }}
        onPointerOut={(event) => {
          if (useGlobe.getState().hoverId === place.id) useGlobe.getState().setHover(null);
          const canvas = event.nativeEvent.target;
          if (canvas instanceof HTMLElement && !globeSpin.dragging) canvas.style.cursor = "";
        }}
      >
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <sprite ref={halo} renderOrder={2}>
        <spriteMaterial
          map={map}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          opacity={selected ? 0.95 : 0.8}
        />
      </sprite>
      <mesh quaternion={pose.q} renderOrder={2}>
        <torusGeometry args={[selected ? 0.034 : 0.026, 0.0022, 8, 28]} />
        <meshBasicMaterial color="#f4f7fb" toneMapped={false} />
      </mesh>
      <mesh renderOrder={3}>
        <sphereGeometry args={[selected ? 0.012 : 0.008, 12, 12]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      {(selected || hovered) && (
        <Html position={pose.label} center zIndexRange={[4, 0]} style={{ pointerEvents: "none" }}>
          <div className="pin-label">{place.name}</div>
        </Html>
      )}
    </group>
  );
}

function GlobeBody() {
  const group = useRef<THREE.Group>(null);
  const focusNonce = useGlobe((state) => state.focusNonce);
  const selectedId = useGlobe((state) => state.selectedId);

  useEffect(() => {
    if (!selectedId) {
      globeSpin.focusing = false;
      return;
    }
    const place = PLACES.find((item) => item.id === selectedId);
    if (!place) return;
    const local = latLonToVector3(place.lat, place.lon, 1);
    focusLocalPoint(local, FOCUS_DIR);
  }, [selectedId, focusNonce]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    stepSpin(dt, useGlobe.getState().autoEnabled);
    group.current?.quaternion.copy(globeSpin.quat);
  });

  return (
    <group ref={group}>
      <Earth />
      <Graticule />
      {PLACES.map((place) => (
        <Marker key={place.id} place={place} />
      ))}
    </group>
  );
}

function CameraRig() {
  const focused = useGlobe((state) => state.selectedId !== null);
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const narrow = state.size.width < 860;
    const z = narrow ? (focused ? 2.72 : 3.35) : focused ? 2.32 : 2.86;
    const y = narrow ? (focused ? 0.16 : 0.28) : focused ? 0.1 : 0.28;
    const cam = state.camera;
    cam.position.y = THREE.MathUtils.damp(cam.position.y, y, 3.1, dt);
    cam.position.z = THREE.MathUtils.damp(cam.position.z, z, 3.1, dt);
    cam.lookAt(0, 0, 0);
  });
  return null;
}

function PointerDrag() {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const el = gl.domElement;
    let active = false;
    let moved = false;
    let lx = 0;
    let ly = 0;
    let lt = 0;

    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      active = true;
      moved = false;
      globeSpin.dragged = false;
      lx = event.clientX;
      ly = event.clientY;
      lt = performance.now();
      noteInteraction(2800);
    };

    const move = (event: PointerEvent) => {
      if (!active) return;
      const dx = event.clientX - lx;
      const dy = event.clientY - ly;
      if (!moved) {
        if (dx * dx + dy * dy < 16) return;
        moved = true;
        globeSpin.dragged = true;
        globeSpin.dragging = true;
        el.classList.add("is-dragging");
      }
      const now = performance.now();
      markDragSample(dx, dy, (now - lt) / 1000);
      lx = event.clientX;
      ly = event.clientY;
      lt = now;
    };

    const up = () => {
      if (!active) return;
      active = false;
      globeSpin.dragging = false;
      el.classList.remove("is-dragging");
      if (moved) noteInteraction(2400);
    };

    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [gl]);
  return null;
}

function Scene() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      globeSpin.reduced = media.matches;
      if (media.matches) useGlobe.getState().setAuto(false);
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  return (
    <>
      <ambientLight intensity={0.22} color="#c9d4e2" />
      <hemisphereLight args={["#e7e2d6", "#0c1018", 0.38]} />
      <directionalLight position={[4.2, 1.6, 2.6]} intensity={1.15} color="#f4f1ea" />
      <directionalLight position={[-3.5, -0.8, -2]} intensity={0.18} color="#7f93a8" />
      <Starfield />
      <GlobeBody />
      <Atmosphere />
      <CameraRig />
      <PointerDrag />
    </>
  );
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="fallback-note">
          L’affichage du globe n’est pas disponible dans ce navigateur.
        </p>
      );
    }
    return this.props.children;
  }
}

export default function GlobeCanvas() {
  return (
    <div className="canvas-wrap">
      <Boundary>
        <Canvas
          dpr={[1, 1.7]}
          camera={{ position: [0, 0.28, 2.86], fov: 36, near: 0.1, far: 80 }}
          gl={{
            antialias: true,
            alpha: true,
            preserveDrawingBuffer: true,
            powerPreference: "high-performance",
          }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
          }}
        >
          <Scene />
        </Canvas>
      </Boundary>
    </div>
  );
}

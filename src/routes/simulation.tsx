import { createFileRoute, Link } from "@tanstack/react-router";
import { Component, useEffect, useRef, useState, Suspense, useMemo, type ReactNode } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Gauge,
  Box,
  Save,
  Loader2,
  AlertTriangle,
  Mountain,
} from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { getCurrentDetection, resolveWeedInfo, type DetectionRecord } from "@/data/mock";
import { saveDetectionRecord } from "@/lib/firebaseService";
import { useAuth } from "@/lib/auth";
import { DensityBadge } from "./dashboard";

// 3D Imports
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, useTexture, useGLTF, Sky } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

if (typeof window !== "undefined") {
  useGLTF.preload("/models/drone_for_agriculturelow_poly.glb");
}

export const Route = createFileRoute("/simulation")({
  head: () => ({
    meta: [
      { title: "3D Simulation — AgriScan AI" },
      { name: "description", content: "3D visualization and spraying simulation." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <SimPage />
    </RequireAuth>
  ),
});

interface WeedSpot {
  x: number;
  y: number;
  size: number;
}

class WebGLErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
          <AlertTriangle className="h-8 w-8 text-amber-500" />
          <p className="text-sm font-medium">3D WebGL view could not initialize on this device.</p>
          <p className="text-xs">
            Try refreshing or enabling hardware acceleration in your browser.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

// --- 3D Components ---

function FieldMap({
  imageUrl,
  weedSpots,
  terrainDepth,
}: {
  imageUrl: string;
  weedSpots: WeedSpot[];
  terrainDepth: number;
}) {
  const texture = useTexture(imageUrl);
  const markerY = 0.15 + terrainDepth * 0.85;

  return (
    <group>
      {/* 128x128 segments enable smooth 3D uneven terrain elevation when terrainDepth > 0 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 8, 128, 128]} />
        <meshStandardMaterial
          map={texture}
          displacementMap={terrainDepth > 0 ? texture : undefined}
          displacementScale={terrainDepth}
          side={THREE.DoubleSide}
        />
      </mesh>

      {weedSpots.map((w, i) => (
        <mesh key={i} position={[-6 + w.x * 12, markerY, -4 + w.y * 8]} castShadow>
          <sphereGeometry args={[0.12 * w.size, 16, 16]} />
          <meshStandardMaterial color="#DC3C3C" transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function SprayParticles({ isSprayingRef }: { isSprayingRef: React.MutableRefObject<boolean> }) {
  const count = 150;
  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.2;
      pos[i * 3 + 1] = Math.random() * -2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
    }
    return pos;
  }, [count]);

  const pointsRef = useRef<THREE.Points>(null);
  const materialRef = useRef<THREE.PointsMaterial>(null);

  useFrame((_, delta) => {
    if (!pointsRef.current || !materialRef.current) return;
    if (!isSprayingRef.current) {
      materialRef.current.opacity = 0;
      return;
    }

    materialRef.current.opacity = 0.8;
    const pos = pointsRef.current.geometry.attributes.position.array as Float32Array;

    for (let i = 0; i < count; i++) {
      pos[i * 3 + 1] -= delta * 4;
      const fallDist = Math.abs(pos[i * 3 + 1]);
      const spread = fallDist * 0.5;

      if (pos[i * 3 + 1] < -2) {
        pos[i * 3 + 1] = 0;
        pos[i * 3] = (Math.random() - 0.5) * 0.2;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
      } else {
        pos[i * 3] += (Math.random() - 0.5) * delta * spread;
        pos[i * 3 + 2] += (Math.random() - 0.5) * delta * spread;
      }
    }
    pointsRef.current.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} position={[0, -0.2, 0]}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        ref={materialRef}
        size={0.05}
        color="#A0E0FF"
        transparent
        opacity={0}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

interface SprayerDroneProps {
  playing: boolean;
  speed: number;
  progress: number;
  setProgress: (val: number) => void;
  weedSpots: WeedSpot[];
  terrainDepth: number;
}

function SprayerDrone({
  playing,
  speed,
  progress,
  setProgress,
  weedSpots,
  terrainDepth,
}: SprayerDroneProps) {
  const droneRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF("/models/drone_for_agriculturelow_poly.glb");
  const clone = useMemo(() => {
    const c = scene.clone();
    c.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) child.castShadow = true;
    });
    return c;
  }, [scene]);

  const hoverY = 2.0 + terrainDepth * 0.5;
  const waypoints = useMemo(
    () => weedSpots.map((w) => new THREE.Vector3(-6 + w.x * 12, hoverY, -4 + w.y * 8)),
    [weedSpots, hoverY],
  );

  const targetIndexRef = useRef(0);
  const isSprayingRef = useRef(false);
  const hoverTime = useRef(0);
  const coneRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (progress === 0) {
      targetIndexRef.current = 0;
      isSprayingRef.current = false;
      if (coneRef.current) coneRef.current.visible = false;
      hoverTime.current = 0;
      if (droneRef.current && waypoints.length > 0) {
        droneRef.current.position.copy(waypoints[0]);
      }
    }
  }, [progress, waypoints]);

  useFrame((_, delta) => {
    if (!playing || waypoints.length === 0 || progress >= 1 || !droneRef.current) return;

    const safeIdx = Math.min(targetIndexRef.current, waypoints.length - 1);
    const current = droneRef.current.position;
    const target = waypoints[safeIdx];
    const dist = current.distanceTo(target);

    if (dist > 0.1) {
      current.lerp(target, Math.min(1, delta * 2 * speed));
      isSprayingRef.current = false;
      if (coneRef.current) coneRef.current.visible = false;

      const dir = target.clone().sub(current).normalize();
      if (dir.lengthSq() > 0.001) {
        const targetRotation = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(1, 0, 0),
          dir,
        );
        droneRef.current.quaternion.slerp(targetRotation, Math.min(1, delta * 4 * speed));
      }
    } else {
      if (!isSprayingRef.current) {
        isSprayingRef.current = true;
        if (coneRef.current) coneRef.current.visible = true;
        hoverTime.current = 0;
      }

      droneRef.current.quaternion.slerp(new THREE.Quaternion(), Math.min(1, delta * 4 * speed));
      hoverTime.current += delta * speed;

      if (hoverTime.current > 3) {
        const nextIndex = safeIdx + 1;
        isSprayingRef.current = false;
        if (coneRef.current) coneRef.current.visible = false;
        if (nextIndex < waypoints.length) {
          targetIndexRef.current = nextIndex;
          setProgress(nextIndex / waypoints.length);
        } else {
          setProgress(1);
        }
      }
    }
  });

  return (
    <group ref={droneRef} position={[-6, 2.0, 0]}>
      <primitive object={clone} scale={6.5} />
      <SprayParticles isSprayingRef={isSprayingRef} />
      <mesh ref={coneRef} position={[0, -1.5, 0]} visible={false}>
        <coneGeometry args={[1.5, 3, 16]} />
        <meshStandardMaterial color="#78C8FF" transparent opacity={0.3} depthWrite={false} />
      </mesh>
    </group>
  );
}

function LoadingFallback() {
  return (
    <mesh>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#94a3b8" wireframe />
    </mesh>
  );
}

const ACRES_PER_HECTARE = 2.47105;

function SimPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [rec, setRec] = useState<DetectionRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [terrainDepth, setTerrainDepth] = useState(0.45);
  const [progress, setProgress] = useState(0);
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const weedSpots = useMemo<WeedSpot[]>(() => {
    if (rec?.boundingBoxes && rec.boundingBoxes.length > 0) {
      return rec.boundingBoxes.map((b) => ({
        x: Math.min(1, Math.max(0, (b.x + b.w / 2) / 100)),
        y: Math.min(1, Math.max(0, (b.y + b.h / 2) / 100)),
        size: Math.min(2, Math.max(0.7, Math.sqrt((b.w * b.h) / 100))),
      }));
    }
    return [];
  }, [rec]);

  useEffect(() => {
    setRec(getCurrentDetection());
  }, []);

  const restart = () => {
    setProgress(0);
    setPlaying(true);
  };

  const resetView = () => {
    controlsRef.current?.reset();
  };

  if (!rec) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <p className="text-muted-foreground">Complete a scan to view simulation.</p>
        <Button asChild className="mt-4 bg-gradient-primary">
          <Link to="/scan">Go to Scan</Link>
        </Button>
      </Card>
    );
  }

  const weed = resolveWeedInfo(rec);
  const isGranular = weed.herbicide.formulationType === "granular";
  const productUnit = isGranular ? "kg" : "L";
  const acres = rec.areaUnit === "Acre" ? rec.fieldArea : rec.fieldArea * ACRES_PER_HECTARE;
  const sprayArea = acres * (rec.coverage / 100);
  const herbicideV = sprayArea * weed.herbicide.ratePerAcre;
  const waterV = sprayArea * 200;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Card className="overflow-hidden p-0">
        <div className="relative aspect-[16/10] cursor-grab bg-gradient-to-b from-[#dcefe0] to-[#a3d4b0] active:cursor-grabbing">
          <WebGLErrorBoundary>
            <Canvas shadows camera={{ position: [0, 6, 8], fov: 50 }}>
              <color attach="background" args={["#87CEEB"]} />
              <ambientLight intensity={0.6} />
              <directionalLight
                position={[10, 10, 5]}
                intensity={1.5}
                castShadow
                shadow-mapSize={[1024, 1024]}
              />
              <Sky sunPosition={[10, 20, 10]} />

              <Suspense fallback={<LoadingFallback />}>
                <FieldMap imageUrl={rec.image} weedSpots={weedSpots} terrainDepth={terrainDepth} />
                <SprayerDrone
                  playing={playing}
                  speed={speed}
                  progress={progress}
                  setProgress={setProgress}
                  weedSpots={weedSpots}
                  terrainDepth={terrainDepth}
                />
              </Suspense>

              <OrbitControls
                ref={controlsRef}
                makeDefault
                maxPolarAngle={Math.PI / 2 - 0.1}
                minDistance={2}
                maxDistance={20}
              />
            </Canvas>
          </WebGLErrorBoundary>

          <div className="pointer-events-none absolute left-4 top-4 rounded-lg bg-black/50 px-3 py-1.5 text-xs text-white backdrop-blur">
            Drag to rotate · Scroll to zoom
          </div>
          <div className="pointer-events-none absolute right-4 top-4 rounded-lg bg-black/50 px-3 py-1.5 text-xs text-white backdrop-blur">
            {Math.round(progress * 100)}% sprayed
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t p-4">
          <Button size="sm" onClick={() => setPlaying((p) => !p)} className="bg-gradient-primary">
            {playing ? (
              <>
                <Pause className="mr-2 h-4 w-4" />
                {t("pause")}
              </>
            ) : (
              <>
                <Play className="mr-2 h-4 w-4" />
                {t("play")}
              </>
            )}
          </Button>
          <Button size="sm" variant="outline" onClick={restart}>
            <RotateCcw className="mr-2 h-4 w-4" />
            {t("restart")}
          </Button>
          <div className="flex items-center gap-1 rounded-lg border p-1">
            <Gauge className="ml-2 h-4 w-4 text-muted-foreground" />
            {[0.5, 1, 2].map((s) => (
              <Button
                key={s}
                size="sm"
                variant={speed === s ? "default" : "ghost"}
                className="h-7 px-2 text-xs"
                onClick={() => setSpeed(s)}
              >
                {s}x
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-lg border p-1">
            <Mountain className="ml-2 h-4 w-4 text-muted-foreground" />
            {[
              { label: "Flat", val: 0 },
              { label: "Low", val: 0.25 },
              { label: "3D", val: 0.45 },
              { label: "High", val: 0.75 },
            ].map((opt) => (
              <Button
                key={opt.label}
                size="sm"
                variant={terrainDepth === opt.val ? "default" : "ghost"}
                className="h-7 px-2 text-xs"
                onClick={() => setTerrainDepth(opt.val)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={resetView}>
              Reset View
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-5 shadow-md">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground">
              <Box className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold">{t("spraying")}</h3>
              <div className="text-xs text-muted-foreground">
                Visual representation only — verify actual application rates on the product label.
              </div>
            </div>
          </div>
          <DensityBadge d={rec.density} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label={t("fieldArea")} value={`${rec.fieldArea} ${rec.areaUnit}`} />
          <Stat label={t("density")} value={rec.density} />
          <Stat label="Spray Area" value={`${sprayArea.toFixed(2)} Ac`} />
          <Stat
            label="Herbicide"
            value={
              weed.herbicide.ratePerAcre > 0
                ? `${herbicideV.toFixed(2)} ${productUnit}`
                : "Verify label"
            }
          />
          <Stat label="Water" value={`${waterV.toFixed(0)} L`} />
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            <Link to="/recommendation">Recommendation</Link>
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              if (!user || !rec || saving) return;
              try {
                setSaving(true);
                toast.loading("Saving record...", { id: "sim_save_toast" });
                await saveDetectionRecord(user.id, rec);
                toast.success(t("savedSuccess"), { id: "sim_save_toast" });
              } catch {
                toast.error("Failed to save record", { id: "sim_save_toast" });
              } finally {
                setSaving(false);
              }
            }}
            className="bg-gradient-primary"
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            {t("saveRecord")}
          </Button>
        </div>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-gradient-card p-3 shadow-sm transition-shadow hover:shadow-md">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate text-base font-bold">{value}</div>
    </div>
  );
}

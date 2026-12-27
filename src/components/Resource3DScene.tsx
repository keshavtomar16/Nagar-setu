import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw, Truck, Users } from 'lucide-react';
import type { DepartmentId, DepartmentInfo } from '../shared/types';

interface Resource3DSceneProps {
  departments: DepartmentInfo[];
  initialDepartmentId?: DepartmentId;
  heightClass?: string;
  compact?: boolean;
  onSelectDepartment?: (id: DepartmentId) => void;
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Composite 8-part procedural emergency/utility vehicle grounded at y=0 */
function buildVehicleGroup(colorHex: string, isShortage: boolean): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = isShortage
    ? new THREE.MeshStandardMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.24,
        roughness: 0.35,
        metalness: 0.2,
        wireframe: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colorHex),
        roughness: 0.28,
        metalness: 0.65,
        clearcoat: 0.85,
        clearcoatRoughness: 0.18,
      });

  const trimMat = isShortage
    ? new THREE.MeshBasicMaterial({ color: 0xf87171, wireframe: true, transparent: true, opacity: 0.72 })
    : new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.2 });

  const glassMat = isShortage
    ? new THREE.MeshBasicMaterial({ color: 0xfca5a5, wireframe: true, transparent: true, opacity: 0.5 })
    : new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.9 });

  const wheelMat = new THREE.MeshStandardMaterial({
    color: isShortage ? 0x7f1d1d : 0x0f172a,
    roughness: 0.9,
    metalness: 0.1,
    transparent: isShortage,
    opacity: isShortage ? 0.35 : 1,
  });

  // Chassis base
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 2.2), trimMat);
  chassis.position.y = 0.32;
  chassis.castShadow = !isShortage;
  group.add(chassis);

  // Rear utility/tank compartment
  const rear = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.78, 1.35), bodyMat);
  rear.position.set(0, 0.8, -0.35);
  rear.castShadow = !isShortage;
  rear.receiveShadow = true;
  group.add(rear);

  // Front cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.62, 0.78), bodyMat);
  cab.position.set(0, 0.72, 0.66);
  cab.castShadow = !isShortage;
  group.add(cab);

  // Windshield visor
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.26, 0.08), glassMat);
  windshield.position.set(0, 0.82, 1.04);
  group.add(windshield);

  // Roof beacon bar
  const beaconMat = new THREE.MeshStandardMaterial({
    color: isShortage ? 0xef4444 : 0x38bdf8,
    emissive: isShortage ? 0xef4444 : 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.18), beaconMat);
  beacon.position.set(0, 1.09, 0.66);
  group.add(beacon);

  // 4 Wheels grounded cleanly at y = 0 (radius 0.24)
  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.2, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelOffsets: [number, number][] = [
    [-0.56, 0.65],
    [0.56, 0.65],
    [-0.56, -0.68],
    [0.56, -0.68],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(wx, 0.24, wz);
    wheel.castShadow = !isShortage;
    group.add(wheel);
  }

  return group;
}

/** Composite 6-part procedural crew figure grounded at y=0 */
function buildCrewGroup(colorHex: string, status: 'ready' | 'deployed' | 'shortage'): THREE.Group {
  const group = new THREE.Group();
  const isShortage = status === 'shortage';

  const padMat = new THREE.MeshStandardMaterial({
    color: isShortage ? 0xef4444 : status === 'deployed' ? 0x38bdf8 : 0x10b981,
    roughness: 0.45,
    metalness: 0.2,
    transparent: isShortage,
    opacity: isShortage ? 0.5 : 0.9,
  });
  const torsoMat = isShortage
    ? new THREE.MeshBasicMaterial({ color: 0xf87171, wireframe: true, transparent: true, opacity: 0.72 })
    : new THREE.MeshStandardMaterial({
        color: status === 'deployed' ? 0x0ea5e9 : new THREE.Color(colorHex),
        roughness: 0.4,
        metalness: 0.35,
      });
  const headMat = isShortage
    ? new THREE.MeshBasicMaterial({ color: 0xfca5a5, wireframe: true, transparent: true, opacity: 0.7 })
    : new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.1 });

  // Ground pedestal
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.08, 16), padMat);
  pad.position.y = 0.04;
  group.add(pad);

  // Legs
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.48, 10), torsoMat);
  legs.position.y = 0.32;
  legs.castShadow = !isShortage;
  group.add(legs);

  // Torso vest
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.54, 12), torsoMat);
  torso.position.y = 0.8;
  torso.castShadow = !isShortage;
  group.add(torso);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), headMat);
  head.position.y = 1.24;
  head.castShadow = !isShortage;
  group.add(head);

  // Helmet brim
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    padMat,
  );
  helmet.position.y = 1.27;
  group.add(helmet);

  return group;
}

export function Resource3DScene({
  departments,
  initialDepartmentId = 'fire',
  heightClass = 'h-[540px]',
  compact = false,
  onSelectDepartment,
}: Resource3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedDeptId, setSelectedDeptId] = useState<DepartmentId>(initialDepartmentId);
  const [cameraMode, setCameraMode] = useState<'overview' | 'vehicles' | 'crews'>('overview');
  const [dockOpen, setDockOpen] = useState(true);

  const selectedDept = useMemo(
    () => departments.find((d) => d.id === selectedDeptId) || departments[0],
    [departments, selectedDeptId],
  );

  const fleetRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const cameraGoalRef = useRef<{ pos: [number, number, number]; look: [number, number, number] } | null>(null);

  useEffect(() => {
    setSelectedDeptId(initialDepartmentId);
  }, [initialDepartmentId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.022);

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 680;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    camera.position.set(11.5, 8.8, 17.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Procedural studio environment map for PBR metals
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool 3-point lighting rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffedd5, 2.2);
    keyLight.position.set(14, 22, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-14, 8, -12);
    scene.add(rimLight);

    // Ground civic depot deck
    const deck = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.86, metalness: 0.14 }),
    );
    deck.rotation.x = -Math.PI / 2;
    deck.receiveShadow = true;
    scene.add(deck);

    const grid = new THREE.GridHelper(38, 38, 0x334155, 0x1e293b);
    grid.position.y = 0.01;
    scene.add(grid);

    // Subtle platform slabs separating Vehicles (left) and Crews (right)
    const bayMat = new THREE.MeshStandardMaterial({ color: 0x111a2e, roughness: 0.72, metalness: 0.25 });
    const leftBay = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.08, 12), bayMat);
    leftBay.position.set(-5.6, 0.04, 0);
    leftBay.receiveShadow = true;
    scene.add(leftBay);

    const rightBay = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.08, 12), bayMat);
    rightBay.position.set(5.6, 0.04, 0);
    rightBay.receiveShadow = true;
    scene.add(rightBay);

    const fleetGroup = new THREE.Group();
    scene.add(fleetGroup);
    fleetRef.current = fleetGroup;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 6;
    controls.maxDistance = 30;

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(clock.getDelta(), 0.05);

        if (cameraGoalRef.current) {
          _targetPos.set(...cameraGoalRef.current.pos);
          _targetLook.set(...cameraGoalRef.current.look);
          const alpha = isSoftwareGl ? 1 : 1 - Math.exp(-5.5 * dt);
          camera.position.lerp(_targetPos, alpha);
          controls.target.lerp(_targetLook, alpha);
          if (camera.position.distanceTo(_targetPos) < 0.08) {
            cameraGoalRef.current = null;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    requestRender();

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Populate 3D Vehicles & Crew members whenever selectedDept changes
  useEffect(() => {
    const group = fleetRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
    }

    const { fleet, accentHex } = selectedDept;

    // Vehicles Bay (Left: x = -5.6)
    const vTotal = Math.min(fleet.vehiclesRequired, 16);
    const vAvail = Math.min(fleet.vehiclesAvailable, vTotal);
    const colsV = 4;
    for (let i = 0; i < vTotal; i++) {
      const col = i % colsV;
      const row = Math.floor(i / colsV);
      const isShortage = i >= vAvail;
      const vehicle = buildVehicleGroup(accentHex, isShortage);
      vehicle.position.set(
        -5.6 + (col - 1.5) * 2.15,
        0.08,
        (row - 1.2) * 3.1,
      );
      group.add(vehicle);
    }

    // Crew Formation Bay (Right: x = +5.6)
    const cTotal = Math.min(fleet.crewRequired, 32);
    const cAvail = Math.min(fleet.crewAvailable, cTotal);
    const cDeployed = Math.min(fleet.crewDeployed, cAvail);
    const colsC = 6;
    for (let i = 0; i < cTotal; i++) {
      const col = i % colsC;
      const row = Math.floor(i / colsC);
      const status: 'ready' | 'deployed' | 'shortage' =
        i >= cAvail ? 'shortage' : i < cDeployed ? 'deployed' : 'ready';
      const figure = buildCrewGroup(accentHex, status);
      figure.position.set(
        5.6 + (col - 2.5) * 1.45,
        0.08,
        (row - 2.0) * 1.75,
      );
      group.add(figure);
    }

    requestRenderRef.current?.();
  }, [selectedDept]);

  // Smooth camera preset goals
  useEffect(() => {
    if (cameraMode === 'overview') {
      cameraGoalRef.current = { pos: [12.5, 9.2, 16], look: [0, 0.8, 0] };
    } else if (cameraMode === 'vehicles') {
      cameraGoalRef.current = { pos: [-9.5, 6.2, 9.5], look: [-5.6, 0.7, 0] };
    } else {
      cameraGoalRef.current = { pos: [9.5, 6.2, 9.5], look: [5.6, 0.9, 0] };
    }
    requestRenderRef.current?.();
  }, [cameraMode]);

  const crewShort = Math.max(0, selectedDept.fleet.crewRequired - selectedDept.fleet.crewAvailable);
  const vehShort = Math.max(0, selectedDept.fleet.vehiclesRequired - selectedDept.fleet.vehiclesAvailable);

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#070b14] ${heightClass}`}>
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="h-full w-full touch-none cursor-grab active:cursor-grabbing" />

      {/* Minimal top-left title & shortage legend */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex flex-wrap items-start justify-between gap-2 sm:gap-3">
        <div className="bg-[#0b1220]/90 border border-slate-800/90 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5">
          <p className="text-[11px] sm:text-xs text-slate-400">3D Depot · Drag to orbit, pinch/scroll to zoom</p>
          <p className="font-display text-sm sm:text-base font-semibold text-white mt-0.5">
            {selectedDept.name} Fleet & Crew Capacity
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 bg-[#0b1220]/90 border border-slate-800/90 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 text-[11px] sm:text-xs tabular-nums">
          <div className="flex items-center gap-2">
            <Truck className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-300">
              {selectedDept.fleet.vehiclesAvailable}/{selectedDept.fleet.vehiclesRequired} Vehicles
            </span>
            <span className="text-red-400 font-semibold">({vehShort} short)</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-300">
              {selectedDept.fleet.crewAvailable}/{selectedDept.fleet.crewRequired} Crews
            </span>
            <span className="text-red-400 font-semibold">({crewShort} short)</span>
          </div>
        </div>
      </div>

      {/* Centered Collapsible Bottom Control Dock (100% Accessible) */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-4 px-4 flex flex-col items-center transition-transform duration-300 z-20"
        style={{ transform: dockOpen ? 'translateY(0)' : 'translateY(calc(100% - 34px))' }}
      >
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 text-[11px] font-medium text-slate-200 bg-[#0b1220] border border-slate-700/80 border-b-0 rounded-t-lg hover:text-white transition-colors"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show 3D Controls'}
        </button>

        <div className="pointer-events-auto w-full max-w-5xl rounded-xl border border-slate-700/80 bg-[#0b1220]/95 px-4 py-3 flex flex-col items-center gap-2.5 shadow-2xl">
          {/* Row 1: Camera presets + Color key */}
          <div className="w-full flex flex-wrap items-center justify-center gap-4">
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
              {(['overview', 'vehicles', 'crews'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCameraMode(preset)}
                  className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    cameraMode === preset
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset === 'overview' ? 'Full Depot' : preset === 'vehicles' ? 'Vehicles Bay' : 'Crews Bay'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCameraMode('overview');
                  cameraGoalRef.current = { pos: [12.5, 9.2, 16], look: [0, 0.8, 0] };
                  requestRenderRef.current?.();
                }}
                aria-label="Reset 3D camera"
                className="px-2 py-1 text-slate-400 hover:text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: selectedDept.accentHex }} />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
                Deployed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm border border-red-400 bg-red-500/25" />
                Shortage
              </span>
            </div>
          </div>

          {/* Row 2: All 9 Departments centered & fully accessible */}
          {!compact && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {departments.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelectedDeptId(d.id);
                    onSelectDepartment?.(d.id);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    selectedDeptId === d.id
                      ? 'text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white bg-slate-900/80 border border-slate-800 hover:border-slate-600'
                  }`}
                  style={selectedDeptId === d.id ? { backgroundColor: d.accentHex } : undefined}
                >
                  {d.shortName}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

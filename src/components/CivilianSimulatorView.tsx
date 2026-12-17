import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Fuel,
  Maximize2,
  Minimize2,
  Navigation,
  Power,
  Radio,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { buildAkinciEducationalModel } from '../three/akinciModel';
import { SimulatorAttempt, SimulatorScenarioId } from '../types/curriculum';
import { flightAudio } from '../utils/flightAudio';
import { PrimaryFlightDisplay } from './gcs/PrimaryFlightDisplay';
import { TouchFlightStick } from './gcs/TouchFlightStick';

type FlightMode = 'manual' | 'stabilized' | 'auto' | 'rtl';

interface CivilianSimulatorViewProps {
  savedScenarios: Partial<Record<SimulatorScenarioId, number>>;
  recentAttempts: SimulatorAttempt[];
  onRecordScenario: (
    scenarioId: SimulatorScenarioId,
    score: number,
    scenarioTitle?: string
  ) => void;
  onCompleteExperience: () => void;
}

interface ScenarioConfig {
  id: SimulatorScenarioId;
  title: string;
  shortTitle: string;
  goalText: string;
  init: {
    altM: number;
    speedKmh: number;
    headingDeg: number;
    pitchDeg: number;
    rollDeg: number;
    flapsDeg: 0 | 15 | 30;
    gearDeployed: boolean;
    leftThrottle: number;
    rightThrottle: number;
    posX: number;
    posZ: number;
    fuelPct?: number;
  };
}

export const SIMULATOR_SCENARIOS: ScenarioConfig[] = [
  {
    id: 'takeoff',
    title: '1. الإقلاع الآمن والتسلق الأولي',
    shortTitle: '1. الإقلاع',
    goalText:
      'اضبط الفلابس 15°، ارفع الدفع فوق 75%، تسلق فوق ارتفاع 150م ثم اطوِ معدات الهبوط.',
    init: {
      altM: 0,
      speedKmh: 0,
      headingDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      flapsDeg: 15,
      gearDeployed: true,
      leftThrottle: 20,
      rightThrottle: 20,
      posX: 0,
      posZ: 0,
    },
  },
  {
    id: 'cruise',
    title: '2. التسلق والطيران المستوي (30 ثانية)',
    shortTitle: '2. الطيران المستوي',
    goalText:
      'حافظ على ارتفاع 500م (±50م) واستواء الجناحين لمدة 30 ثانية متواصلة يدوياً أو بالطيار الآلي.',
    init: {
      altM: 340,
      speedKmh: 175,
      headingDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      flapsDeg: 0,
      gearDeployed: false,
      leftThrottle: 68,
      rightThrottle: 68,
      posX: 0,
      posZ: 500,
    },
  },
  {
    id: 'turn',
    title: '3. الدوران المنسق على المسار',
    shortTitle: '3. الدوران',
    goalText:
      'نفّذ دوراناً منسقاً من الاتجاه 120° إلى 240° (±12°) مع البقاء بين 450م و700م دون ميل حاد.',
    init: {
      altM: 560,
      speedKmh: 185,
      headingDeg: 120,
      pitchDeg: 0,
      rollDeg: 0,
      flapsDeg: 0,
      gearDeployed: false,
      leftThrottle: 70,
      rightThrottle: 70,
      posX: 400,
      posZ: 700,
    },
  },
  {
    id: 'fault_rtl',
    title: '4. الاستجابة لعطل المحرك والعودة (RTL)',
    shortTitle: '4. طوارئ وRTL',
    goalText:
      'يتعطل المحرك الأيسر تلقائياً؛ وازن الطائرة وفعّل العودة للقاعدة (RTL) للوصول والهبوط الآمن.',
    init: {
      altM: 420,
      speedKmh: 175,
      headingDeg: 45,
      pitchDeg: 0,
      rollDeg: 0,
      flapsDeg: 0,
      gearDeployed: false,
      leftThrottle: 72,
      rightThrottle: 72,
      posX: 520,
      posZ: 620,
    },
  },
  {
    id: 'landing',
    title: '5. الاقتراب والهبوط الآمن',
    shortTitle: '5. الهبوط',
    goalText:
      'مدّد العجلات، ضع الفلابس 30°، خفّض الدفع، واهبط بسلاسة تحت ارتفاع 2م بميل جانبي أقل من 8°.',
    init: {
      altM: 250,
      speedKmh: 148,
      headingDeg: 0,
      pitchDeg: -2,
      rollDeg: 0,
      flapsDeg: 15,
      gearDeployed: false,
      leftThrottle: 42,
      rightThrottle: 42,
      posX: 0,
      posZ: -950,
    },
  },
];

interface ActiveWarning {
  id: string;
  level: 'red' | 'yellow';
  title: string;
  detail: string;
}

interface TelemetrySnapshot {
  speedKmh: number;
  altitudeM: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  verticalSpeedMs: number;
  aoaDeg: number;
  leftRpmPct: number;
  rightRpmPct: number;
  fuelPct: number;
  distanceKm: number;
  stallSpeedKmh: number;
  stallWarning: boolean;
  lowAltWarning: boolean;
  lowFuelWarning: boolean;
  linkLossWarning: boolean;
  overspeedWarning: boolean;
  excessiveBankWarning: boolean;
  cruiseHoldSec: number;
  rtlPhaseText: string;
  stepChecks: { label: string; done: boolean }[];
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const CivilianSimulatorView: React.FC<CivilianSimulatorViewProps> = ({
  savedScenarios,
  recentAttempts,
  onRecordScenario,
  onCompleteExperience,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Fullscreen & Audio & Collapsible Console Panels
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(() => flightAudio.isMuted());
  const [openPanels, setOpenPanels] = useState({
    autopilotPfd: true,
    scenarios: true,
    trimFaults: false,
  });

  // Pilot & Systems Controls
  const [activeScenarioId, setActiveScenarioId] = useState<SimulatorScenarioId>('takeoff');
  const [flightMode, setFlightMode] = useState<FlightMode>('stabilized');
  const [apDisengageBanner, setApDisengageBanner] = useState(false);

  const [pitchCmd, setPitchCmd] = useState(0);
  const [rollCmd, setRollCmd] = useState(0);
  const [yawCmd, setYawCmd] = useState(0);

  const [leftEngineOn, setLeftEngineOn] = useState(true);
  const [rightEngineOn, setRightEngineOn] = useState(true);
  const [leftThrottle, setLeftThrottle] = useState(20);
  const [rightThrottle, setRightThrottle] = useState(20);
  const [flapsDeg, setFlapsDeg] = useState<0 | 15 | 30>(15);
  const [gearDeployed, setGearDeployed] = useState(true);
  const [trimDeg, setTrimDeg] = useState(0);

  // Autopilot Targets (individual activation buttons)
  const [apAltM, setApAltM] = useState(500);
  const [apHdgDeg, setApHdgDeg] = useState(240);
  const [apSpdKmh, setApSpdKmh] = useState(180);
  const [apAltHold, setApAltHold] = useState(true);
  const [apHdgHold, setApHdgHold] = useState(false);
  const [apSpdHold, setApSpdHold] = useState(true);

  // Educational Fault Injection
  const [simulatedLinkLoss, setSimulatedLinkLoss] = useState(false);
  const [linkLossCountdown, setLinkLossCountdown] = useState(0);

  // Mission Result Banner
  const [scenarioResult, setScenarioResult] = useState<{
    scenarioId: SimulatorScenarioId;
    score: number;
    stars: 1 | 2 | 3;
    passed: boolean;
    message: string;
  } | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    speedKmh: 0,
    altitudeM: 0,
    headingDeg: 0,
    pitchDeg: 0,
    rollDeg: 0,
    verticalSpeedMs: 0,
    aoaDeg: 0,
    leftRpmPct: 20,
    rightRpmPct: 20,
    fuelPct: 100,
    distanceKm: 0,
    stallSpeedKmh: 88,
    stallWarning: false,
    lowAltWarning: false,
    lowFuelWarning: false,
    linkLossWarning: false,
    overspeedWarning: false,
    excessiveBankWarning: false,
    cruiseHoldSec: 0,
    rtlPhaseText: '',
    stepChecks: [],
  });

  // Shared mutable physics & PID state
  const simRef = useRef({
    flightMode: 'stabilized' as FlightMode,
    pitchCmd: 0,
    rollCmd: 0,
    yawCmd: 0,
    leftEngineOn: true,
    rightEngineOn: true,
    leftThrottle: 20,
    rightThrottle: 20,
    flapsDeg: 15 as 0 | 15 | 30,
    gearDeployed: true,
    trimDeg: 0,
    apAltM: 500,
    apHdgDeg: 240,
    apSpdKmh: 180,
    apAltHold: true,
    apHdgHold: false,
    apSpdHold: true,
    simulatedLinkLoss: false,
    // Dynamic aircraft state
    altM: 0,
    speedKmh: 0,
    headingDeg: 0,
    pitchDeg: 0,
    rollDeg: 0,
    verticalSpeedMs: 0,
    leftRpmPct: 20,
    rightRpmPct: 20,
    fuelPct: 100,
    posX: 0,
    posZ: 0,
    // PID accumulators
    altIntegral: 0,
    altPrevErr: 0,
    hdgIntegral: 0,
    hdgPrevErr: 0,
    spdIntegral: 0,
    spdPrevErr: 0,
    // Scenario evaluation helpers
    activeScenarioId: 'takeoff' as SimulatorScenarioId,
    scenarioElapsedSec: 0,
    faultInjectedInScenario: false,
    cruiseHoldSec: 0,
    scenarioPenalty: 0,
    scenarioDone: false,
  });

  simRef.current.flightMode = flightMode;
  simRef.current.pitchCmd = pitchCmd;
  simRef.current.rollCmd = rollCmd;
  simRef.current.yawCmd = yawCmd;
  simRef.current.leftEngineOn = leftEngineOn;
  simRef.current.rightEngineOn = rightEngineOn;
  simRef.current.leftThrottle = leftThrottle;
  simRef.current.rightThrottle = rightThrottle;
  simRef.current.flapsDeg = flapsDeg;
  simRef.current.gearDeployed = gearDeployed;
  simRef.current.trimDeg = trimDeg;
  simRef.current.apAltM = apAltM;
  simRef.current.apHdgDeg = apHdgDeg;
  simRef.current.apSpdKmh = apSpdKmh;
  simRef.current.apAltHold = apAltHold;
  simRef.current.apHdgHold = apHdgHold;
  simRef.current.apSpdHold = apSpdHold;
  simRef.current.simulatedLinkLoss = simulatedLinkLoss;
  simRef.current.activeScenarioId = activeScenarioId;

  const callbacksRef = useRef({
    onRecordScenario,
    onCompleteExperience,
    setFlapsDeg,
    setGearDeployed,
    setLeftEngineOn,
    setRightEngineOn,
    setLeftThrottle,
    setRightThrottle,
  });
  callbacksRef.current = {
    onRecordScenario,
    onCompleteExperience,
    setFlapsDeg,
    setGearDeployed,
    setLeftEngineOn,
    setRightEngineOn,
    setLeftThrottle,
    setRightThrottle,
  };

  const resetPidIntegrators = () => {
    const s = simRef.current;
    s.altIntegral = 0;
    s.altPrevErr = 0;
    s.hdgIntegral = 0;
    s.hdgPrevErr = 0;
    s.spdIntegral = 0;
    s.spdPrevErr = 0;
  };

  const disengageAutopilotByPilot = () => {
    const curMode = simRef.current.flightMode;
    if (curMode === 'auto' || curMode === 'rtl') {
      setFlightMode('stabilized');
      flightAudio.playAutopilotDisengage();
      setApDisengageBanner(true);
      window.setTimeout(() => setApDisengageBanner(false), 2600);
    }
  };

  const loadScenario = (id: SimulatorScenarioId) => {
    const cfg = SIMULATOR_SCENARIOS.find((sc) => sc.id === id) ?? SIMULATOR_SCENARIOS[0];
    setActiveScenarioId(cfg.id);
    setFlightMode('stabilized');
    setPitchCmd(0);
    setRollCmd(0);
    setYawCmd(0);
    setLeftEngineOn(true);
    setRightEngineOn(true);
    setLeftThrottle(cfg.init.leftThrottle);
    setRightThrottle(cfg.init.rightThrottle);
    setFlapsDeg(cfg.init.flapsDeg);
    setGearDeployed(cfg.init.gearDeployed);
    setTrimDeg(0);
    setSimulatedLinkLoss(false);
    setLinkLossCountdown(0);
    setScenarioResult(null);

    if (cfg.id === 'cruise') {
      setApAltM(500);
      setApSpdKmh(180);
    } else if (cfg.id === 'turn') {
      setApAltM(560);
      setApHdgDeg(240);
      setApSpdKmh(185);
    }

    const s = simRef.current;
    s.altM = cfg.init.altM;
    s.speedKmh = cfg.init.speedKmh;
    s.headingDeg = cfg.init.headingDeg;
    s.pitchDeg = cfg.init.pitchDeg;
    s.rollDeg = cfg.init.rollDeg;
    s.verticalSpeedMs = 0;
    s.leftRpmPct = cfg.init.leftThrottle;
    s.rightRpmPct = cfg.init.rightThrottle;
    s.fuelPct = cfg.init.fuelPct ?? 100;
    s.posX = cfg.init.posX;
    s.posZ = cfg.init.posZ;
    s.scenarioElapsedSec = 0;
    s.faultInjectedInScenario = false;
    s.cruiseHoldSec = 0;
    s.scenarioPenalty = 0;
    s.scenarioDone = false;
    resetPidIntegrators();
  };

  // Timed Link Loss countdown (educational drill)
  useEffect(() => {
    if (linkLossCountdown <= 0) {
      if (simulatedLinkLoss) setSimulatedLinkLoss(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setLinkLossCountdown((c) => c - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [linkLossCountdown, simulatedLinkLoss]);

  // Keyboard flight controls (also triggers autopilot disengage on manual input)
  useEffect(() => {
    const keys: Record<string, boolean> = {};
    const sync = (isNewKeyPress: boolean) => {
      let p = 0;
      let r = 0;
      let y = 0;
      if (keys['KeyW'] || keys['ArrowUp']) p += 1;
      if (keys['KeyS'] || keys['ArrowDown']) p -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) r += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) r -= 1;
      if (keys['KeyE']) y += 1;
      if (keys['KeyQ']) y -= 1;

      if (isNewKeyPress && (p !== 0 || r !== 0)) {
        const curMode = simRef.current.flightMode;
        if (curMode === 'auto' || curMode === 'rtl') {
          setFlightMode('stabilized');
          flightAudio.playAutopilotDisengage();
          setApDisengageBanner(true);
          window.setTimeout(() => setApDisengageBanner(false), 2600);
        }
      }
      setPitchCmd(p);
      setRollCmd(r);
      setYawCmd(y);
    };
    const onDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      const wasDown = keys[e.code];
      keys[e.code] = true;
      sync(!wasDown);
    };
    const onUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
      sync(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Three.js 3D Viewport + Realistic Flight Physics + PID Autopilot + Automated RTL Landing
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 210);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !isSoftwareGl;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.maxWidth = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    const skyHex = 0x182b46;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(skyHex, 0.0085);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 320);
    camera.position.set(0, 2.7, -8.3);
    camera.lookAt(0, 0.25, 1.5);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x263244, 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4e6, 1.85);
    sun.position.set(14, 22, 12);
    scene.add(sun);

    const akinci = buildAkinciEducationalModel(renderer, isSoftwareGl);
    scene.add(akinci.root);

    // Terrain, Runway & Volumetric Clouds
    const worldGroup = new THREE.Group();
    const groundGeo = new THREE.PlaneGeometry(360, 360);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x2a251d,
      roughness: 0.94,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    worldGroup.add(ground);

    const groundGrid = new THREE.GridHelper(320, 40, 0x3b5370, 0x1e293b);
    groundGrid.position.y = 0.04;
    worldGroup.add(groundGrid);

    const runwayGeo = new THREE.PlaneGeometry(5.6, 80);
    runwayGeo.rotateX(-Math.PI / 2);
    const runwayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const runway = new THREE.Mesh(runwayGeo, runwayMat);
    runway.position.set(0, 0.06, 0);
    worldGroup.add(runway);

    const centerlineGeo = new THREE.PlaneGeometry(0.26, 70);
    centerlineGeo.rotateX(-Math.PI / 2);
    const centerlineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const centerline = new THREE.Mesh(centerlineGeo, centerlineMat);
    centerline.position.set(0, 0.07, 0);
    worldGroup.add(centerline);

    const cloudGeo = new THREE.SphereGeometry(1.8, 12, 10);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.95,
      transparent: true,
      opacity: 0.65,
    });
    const cloudCount = 30;
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    clouds.frustumCulled = false;
    const cloudSeeds = Array.from({ length: cloudCount }, (_, i) => ({
      x: ((i % 6) - 2.5) * 26 + (i % 2 === 0 ? 5 : -5),
      y: 12 + (i % 5) * 6,
      z: Math.floor(i / 6) * 38 - 60,
      s: 1.0 + (i % 4) * 0.55,
    }));
    const dummy = new THREE.Object3D();
    worldGroup.add(clouds);
    scene.add(worldGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 180);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastHudSync = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function shortestAngleDiffDeg(target: number, current: number): number {
      return ((target - current + 540) % 360) - 180;
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const s = simRef.current;
      s.scenarioElapsedSec += delta;

      // Fault & RTL scenario automatic trigger (left engine shutdown at 2s)
      if (
        s.activeScenarioId === 'fault_rtl' &&
        !s.faultInjectedInScenario &&
        s.scenarioElapsedSec >= 2.0
      ) {
        s.faultInjectedInScenario = true;
        if (s.leftEngineOn) {
          s.leftEngineOn = false;
          callbacksRef.current.setLeftEngineOn(false);
        }
      }

      const hasFuel = s.fuelPct > 0.2;
      const targetLeftRpm = s.leftEngineOn && hasFuel ? s.leftThrottle : 0;
      const targetRightRpm = s.rightEngineOn && hasFuel ? s.rightThrottle : 0;

      let cmdRoll = s.rollCmd;
      let cmdPitch = s.pitchCmd;
      const cmdYaw = s.yawCmd;
      let rtlPhaseText = '';

      const distanceToBaseM = Math.hypot(s.posX, s.posZ);

      // 1. PID Autopilot & Automated RTL Return + Touchdown
      if (s.flightMode === 'auto' || s.flightMode === 'rtl') {
        let desiredAlt = s.apAltM;
        let desiredSpd = s.apSpdKmh;
        let desiredHdg = s.apHdgDeg;
        let activeAlt = s.apAltHold;
        let activeHdg = s.apHdgHold;
        let activeSpd = s.apSpdHold;

        if (s.flightMode === 'rtl') {
          activeAlt = true;
          activeHdg = true;
          activeSpd = true;
          const toHomeRad = Math.atan2(-s.posX, -s.posZ);
          desiredHdg = ((THREE.MathUtils.radToDeg(toHomeRad) % 360) + 360) % 360;

          if (distanceToBaseM > 450) {
            rtlPhaseText = 'RTL: التوجه نحو نقطة الإقلاع';
            desiredAlt = Math.max(220, Math.min(s.altM, 360));
            desiredSpd = 180;
          } else if (s.altM > 2.0) {
            rtlPhaseText = 'RTL: إنزال العجلات وهبوط آلي تدريجي';
            if (!s.gearDeployed) {
              s.gearDeployed = true;
              callbacksRef.current.setGearDeployed(true);
            }
            if (s.flapsDeg !== 30) {
              s.flapsDeg = 30;
              callbacksRef.current.setFlapsDeg(30);
            }
            desiredAlt = Math.max(0, (distanceToBaseM / 450) * 160 - 15);
            desiredSpd = s.altM < 45 ? 115 : 132;
          } else {
            rtlPhaseText = 'RTL: تم الهبوط وتقليص الدفع';
            desiredAlt = 0;
            desiredSpd = 0;
          }
        }

        if (activeAlt) {
          const altErr = desiredAlt - s.altM;
          s.altIntegral = THREE.MathUtils.clamp(s.altIntegral + altErr * delta, -120, 120);
          const altDeriv = (altErr - s.altPrevErr) / Math.max(delta, 0.016);
          s.altPrevErr = altErr;
          const targetPitch = THREE.MathUtils.clamp(
            altErr * 0.09 + s.altIntegral * 0.008 + altDeriv * 0.035,
            -12,
            15
          );
          cmdPitch = THREE.MathUtils.clamp((targetPitch - s.pitchDeg) * 0.16, -1, 1);
        }

        if (activeHdg) {
          const hdgErr = shortestAngleDiffDeg(desiredHdg, s.headingDeg);
          s.hdgIntegral = THREE.MathUtils.clamp(s.hdgIntegral + hdgErr * delta, -60, 60);
          const hdgDeriv = (hdgErr - s.hdgPrevErr) / Math.max(delta, 0.016);
          s.hdgPrevErr = hdgErr;
          const targetRoll = THREE.MathUtils.clamp(
            hdgErr * 0.72 + s.hdgIntegral * 0.025 + hdgDeriv * 0.1,
            -28,
            28
          );
          cmdRoll = THREE.MathUtils.clamp((targetRoll - s.rollDeg) * 0.1, -1, 1);
        }

        if (activeSpd) {
          if (s.flightMode === 'rtl' && s.altM <= 2.0 && distanceToBaseM <= 450) {
            s.leftRpmPct = THREE.MathUtils.damp(s.leftRpmPct, 0, 4, delta);
            s.rightRpmPct = THREE.MathUtils.damp(s.rightRpmPct, 0, 4, delta);
            if (s.leftThrottle !== 0) callbacksRef.current.setLeftThrottle(0);
            if (s.rightThrottle !== 0) callbacksRef.current.setRightThrottle(0);
          } else {
            const spdErr = desiredSpd - s.speedKmh;
            s.spdIntegral = THREE.MathUtils.clamp(s.spdIntegral + spdErr * delta, -80, 80);
            const spdDeriv = (spdErr - s.spdPrevErr) / Math.max(delta, 0.016);
            s.spdPrevErr = spdErr;
            const apThrottle = THREE.MathUtils.clamp(
              56 + spdErr * 0.85 + s.spdIntegral * 0.07 + spdDeriv * 0.14,
              15,
              96
            );
            s.leftRpmPct = THREE.MathUtils.damp(
              s.leftRpmPct,
              s.leftEngineOn && hasFuel ? apThrottle : 0,
              2.6,
              delta
            );
            s.rightRpmPct = THREE.MathUtils.damp(
              s.rightRpmPct,
              s.rightEngineOn && hasFuel ? apThrottle : 0,
              2.6,
              delta
            );
          }
        } else {
          s.leftRpmPct = THREE.MathUtils.damp(s.leftRpmPct, targetLeftRpm, 3, delta);
          s.rightRpmPct = THREE.MathUtils.damp(s.rightRpmPct, targetRightRpm, 3, delta);
        }
      } else {
        s.leftRpmPct = THREE.MathUtils.damp(s.leftRpmPct, targetLeftRpm, 3, delta);
        s.rightRpmPct = THREE.MathUtils.damp(s.rightRpmPct, targetRightRpm, 3, delta);
      }

      const avgRpm = (s.leftRpmPct + s.rightRpmPct) / 2;
      s.fuelPct = Math.max(0, s.fuelPct - (avgRpm / 100) * 0.15 * delta);

      // 2. Aerodynamics: Stall, Lift, Drag, Thrust, Gravity & Asymmetric Engine Torque
      const stallSpeedKmh = s.flapsDeg === 30 ? 74 : s.flapsDeg === 15 ? 88 : 104;
      const isAirborne = s.altM > 1.5;

      const effectivePitchRate = cmdPitch * 28 + (s.trimDeg - s.pitchDeg * 0.25) * 0.8;
      if (isAirborne || s.speedKmh > 75) {
        s.pitchDeg = THREE.MathUtils.clamp(s.pitchDeg + effectivePitchRate * delta, -35, 35);
      } else {
        s.pitchDeg = THREE.MathUtils.damp(s.pitchDeg, 0, 6, delta);
      }

      if (isAirborne) {
        s.rollDeg = THREE.MathUtils.clamp(s.rollDeg + cmdRoll * 48 * delta, -56, 56);
        if (s.flightMode === 'stabilized' && Math.abs(cmdRoll) < 0.05) {
          s.rollDeg = THREE.MathUtils.damp(s.rollDeg, 0, 3.2, delta);
        }
        if (s.flightMode === 'stabilized' && Math.abs(cmdPitch) < 0.05) {
          s.pitchDeg = THREE.MathUtils.damp(s.pitchDeg, s.trimDeg, 2.6, delta);
        }
      } else {
        s.rollDeg = THREE.MathUtils.damp(s.rollDeg, 0, 8, delta);
      }

      const asymYaw = (s.leftRpmPct - s.rightRpmPct) * 0.13;
      const bankTurnRate = isAirborne ? Math.sin(THREE.MathUtils.degToRad(s.rollDeg)) * 28 : 0;
      const rudderTurnRate = cmdYaw * (isAirborne ? 22 : 16) + asymYaw;
      s.headingDeg = ((s.headingDeg + (bankTurnRate + rudderTurnRate) * delta) % 360 + 360) % 360;

      const flightPathDeg =
        s.speedKmh > 30
          ? THREE.MathUtils.radToDeg(Math.atan2(s.verticalSpeedMs, s.speedKmh / 3.6))
          : 0;
      const aoaDeg = THREE.MathUtils.clamp(
        s.pitchDeg - flightPathDeg + s.flapsDeg * 0.12,
        -12,
        26
      );

      const stallWarning = isAirborne && (s.speedKmh < stallSpeedKmh || aoaDeg > 15.5);
      const lowAltWarning =
        isAirborne && s.altM < 35 && s.verticalSpeedMs < -2.2 && !s.gearDeployed;
      const overspeedWarning = s.speedKmh > 365 || (s.gearDeployed && s.speedKmh > 250);
      const lowFuelWarning = s.fuelPct < 20;
      const excessiveBankWarning = Math.abs(s.rollDeg) > 45;
      const distanceKm = distanceToBaseM / 1000;
      const linkLossWarning = s.simulatedLinkLoss || distanceKm > 18;

      if (stallWarning || overspeedWarning || excessiveBankWarning) {
        s.scenarioPenalty = Math.min(25, s.scenarioPenalty + 4 * delta);
      }

      const thrustForce = (avgRpm / 100) * 315;
      const gearDrag = s.gearDeployed ? 0.24 : 0;
      const flapDrag = (s.flapsDeg / 30) * 0.22;
      const inducedDrag = Math.pow(Math.max(0, aoaDeg) / 14, 2) * 0.45;
      const dragForce =
        Math.pow(s.speedKmh / 185, 2) * (135 + (gearDrag + flapDrag + inducedDrag) * 140);
      const gravityAxial = -Math.sin(THREE.MathUtils.degToRad(s.pitchDeg)) * 95;

      const groundRollBrake =
        s.altM <= 1.2 && s.leftRpmPct < 10 && s.rightRpmPct < 10 ? 22 : 0;
      const netAccelKmh = (thrustForce - dragForce + gravityAxial) * 0.42 - groundRollBrake;
      s.speedKmh = THREE.MathUtils.clamp(s.speedKmh + netAccelKmh * delta, 0, 420);

      const clBase = Math.max(0, 0.35 + aoaDeg * 0.095 + s.flapsDeg * 0.015);
      const liftEfficiency = stallWarning ? 0.42 : 1.0;
      const liftRatio =
        Math.pow(s.speedKmh / 138, 2) *
        clBase *
        liftEfficiency *
        Math.cos(THREE.MathUtils.degToRad(s.rollDeg));
      const verticalAccel = (liftRatio - 1.0) * 14.5;

      if (stallWarning) {
        s.pitchDeg = THREE.MathUtils.damp(s.pitchDeg, -8, 1.8, delta);
      }

      if (s.altM <= 0.1 && liftRatio < 1.02) {
        s.altM = 0;
        s.verticalSpeedMs = Math.max(0, s.verticalSpeedMs);
        if (s.pitchDeg < 0) s.pitchDeg = 0;
      } else {
        s.verticalSpeedMs = THREE.MathUtils.clamp(
          s.verticalSpeedMs + verticalAccel * delta - s.verticalSpeedMs * 0.55 * delta,
          -24,
          24
        );
        s.altM = Math.max(0, s.altM + s.verticalSpeedMs * delta * 2.2);
      }

      const speedMs = s.speedKmh / 3.6;
      const hdgRad = THREE.MathUtils.degToRad(s.headingDeg);
      s.posX += Math.sin(hdgRad) * speedMs * delta;
      s.posZ += Math.cos(hdgRad) * speedMs * delta;

      // 3. Evaluate Sequential Training Scenarios (5 Missions)
      const stepChecks: { label: string; done: boolean }[] = [];
      const completeScenario = (
        scId: SimulatorScenarioId,
        rawScore: number,
        successMsg: string
      ) => {
        s.scenarioDone = true;
        const score = Math.max(65, Math.min(100, Math.round(rawScore)));
        const stars: 1 | 2 | 3 = score >= 90 ? 3 : score >= 80 ? 2 : 1;
        const passed = score >= 80;
        const cfg = SIMULATOR_SCENARIOS.find((x) => x.id === scId);
        callbacksRef.current.onRecordScenario(scId, score, cfg?.title);
        callbacksRef.current.onCompleteExperience();
        flightAudio.playScenarioSuccess();
        setScenarioResult({
          scenarioId: scId,
          score,
          stars,
          passed,
          message: successMsg,
        });
      };

      if (s.activeScenarioId === 'takeoff') {
        const c1 = s.flapsDeg === 15;
        const c2 = s.leftRpmPct >= 70 && s.rightRpmPct >= 70;
        const c3 = s.altM >= 150;
        const c4 = !s.gearDeployed;
        stepChecks.push(
          { label: 'ضبط الفلابس على 15°', done: c1 },
          { label: 'رفع دفع المحركين فوق 70%', done: c2 || s.altM >= 100 },
          { label: 'التسلق فوق ارتفاع 150م', done: c3 },
          { label: 'طي معدات الهبوط بعد الإقلاع', done: c4 && c3 }
        );
        if (!s.scenarioDone && c3 && c4 && s.speedKmh >= 120) {
          completeScenario(
            'takeoff',
            100 - s.scenarioPenalty,
            'تم إتمام مهمة الإقلاع والتسلق الآمن وطي العجلات بنجاح!'
          );
        }
      } else if (s.activeScenarioId === 'cruise') {
        const inBand = Math.abs(s.altM - 500) <= 50;
        const levelWings = Math.abs(s.rollDeg) <= 8;
        if (!s.scenarioDone) {
          if (inBand && levelWings) {
            s.cruiseHoldSec = Math.min(30, s.cruiseHoldSec + delta);
          }
        }
        stepChecks.push(
          { label: 'الوصول لارتفاع 500م (±50م)', done: inBand },
          { label: 'الحفاظ على استواء الجناحين (±8°)', done: levelWings },
          {
            label: `الثبات المستمر لمدة 30 ثانية (${Math.floor(s.cruiseHoldSec)}/30 ث)`,
            done: s.cruiseHoldSec >= 30,
          }
        );
        if (!s.scenarioDone && s.cruiseHoldSec >= 30) {
          completeScenario(
            'cruise',
            100 - s.scenarioPenalty,
            'أحسنت! حافظت على ارتفاع 500م ±50م لمدة 30 ثانية متواصلة.'
          );
        }
      } else if (s.activeScenarioId === 'turn') {
        const hdgDiff = Math.abs(shortestAngleDiffDeg(240, s.headingDeg));
        const safeAlt = s.altM >= 450 && s.altM <= 700;
        const safeBank = Math.abs(s.rollDeg) <= 45;
        stepChecks.push(
          { label: 'الحفاظ على ارتفاع بين 450م و700م', done: safeAlt },
          { label: 'الالتفاف بسلاسة دون ميل حاد (>45°)', done: safeBank && !stallWarning },
          { label: 'بلوغ الاتجاه المستهدف 240° (±12°)', done: hdgDiff <= 12 }
        );
        if (!s.scenarioDone && hdgDiff <= 12 && safeAlt && safeBank && !stallWarning) {
          completeScenario(
            'turn',
            100 - s.scenarioPenalty,
            'ممتاز! أكملت الدوران المنسق نحو الاتجاه 240° بثبات تام.'
          );
        }
      } else if (s.activeScenarioId === 'fault_rtl') {
        const faultTriggered = s.faultInjectedInScenario || !s.leftEngineOn || !s.rightEngineOn;
        const rtlEngaged = s.flightMode === 'rtl';
        const returnedHome = distanceToBaseM <= 260 || (s.altM <= 2.5 && distanceToBaseM <= 480);
        stepChecks.push(
          { label: 'رصد عطل المحرك والسيطرة على الانحراف', done: faultTriggered && !stallWarning },
          { label: 'تفعيل نمط العودة للقاعدة (RTL)', done: rtlEngaged || returnedHome },
          { label: 'الوصول إلى محيط القاعدة بأمان', done: returnedHome }
        );
        if (!s.scenarioDone && faultTriggered && returnedHome && !stallWarning) {
          completeScenario(
            'fault_rtl',
            100 - s.scenarioPenalty,
            'استجابة ممتازة لطوارئ المحرك الواحد والعودة الآلية للقاعدة!'
          );
        }
      } else if (s.activeScenarioId === 'landing') {
        const gearOk = s.gearDeployed;
        const flapsOk = s.flapsDeg === 30;
        const softTouchdown = s.altM <= 2.0 && s.speedKmh < 140 && Math.abs(s.rollDeg) <= 8;
        stepChecks.push(
          { label: 'تمديد معدات الهبوط', done: gearOk },
          { label: 'ضبط الفلابس على 30°', done: flapsOk },
          { label: 'ملامسة المدرج بسلاسة (ارتفاع <2م وميل <8°)', done: softTouchdown }
        );
        if (!s.scenarioDone && gearOk && flapsOk && softTouchdown) {
          const hardLanding = s.verticalSpeedMs < -6;
          completeScenario(
            'landing',
            hardLanding ? 76 : 100 - s.scenarioPenalty,
            hardLanding
              ? 'تم الهبوط ولكن بمعدل نزول سريع نسبياً.'
              : 'هبوط مثالي وسلس بالفلابس ومعدات الهبوط!'
          );
        }
      }

      // 4. Update 3D Model Attitude, Control Surfaces & Moving World
      akinci.root.rotation.x = -THREE.MathUtils.degToRad(s.pitchDeg);
      akinci.root.rotation.z = -THREE.MathUtils.degToRad(s.rollDeg);
      akinci.root.rotation.y = cmdYaw * -0.14;

      akinci.applyFlightSimControls({
        delta,
        leftRpmPct: s.leftRpmPct,
        rightRpmPct: s.rightRpmPct,
        rollCmd: cmdRoll,
        pitchCmd: cmdPitch,
        yawCmd,
        flapsDeg: s.flapsDeg,
        gearDeployed: s.gearDeployed,
      });

      const visualY = -0.82 - Math.min(28, s.altM * 0.08);
      ground.position.y = visualY;
      groundGrid.position.y = visualY + 0.04;
      runway.position.y = visualY + 0.06;
      centerline.position.y = visualY + 0.07;

      const wrapX = ((s.posX * 0.22) % 32 + 32) % 32;
      const wrapZ = ((s.posZ * 0.22) % 32 + 32) % 32;
      groundGrid.position.x = -wrapX;
      groundGrid.position.z = -wrapZ;

      runway.position.x = -s.posX * 0.06;
      runway.position.z = -s.posZ * 0.06;
      centerline.position.x = runway.position.x;
      centerline.position.z = runway.position.z;

      for (let i = 0; i < cloudCount; i++) {
        const c = cloudSeeds[i];
        const relZ = ((c.z - s.posZ * 0.14) % 160 + 160) % 160 - 60;
        const relX = ((c.x - s.posX * 0.14) % 160 + 160) % 160 - 80;
        dummy.position.set(relX, c.y + visualY * 0.65, relZ);
        dummy.scale.set(c.s * 2.4, c.s * 0.75, c.s * 1.8);
        dummy.updateMatrix();
        clouds.setMatrixAt(i, dummy.matrix);
      }
      clouds.instanceMatrix.needsUpdate = true;

      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        Math.sin(THREE.MathUtils.degToRad(s.rollDeg)) * 1.55,
        4,
        delta
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        2.65 - Math.sin(THREE.MathUtils.degToRad(s.pitchDeg)) * 1.15,
        4,
        delta
      );
      camera.lookAt(0, 0.25, 1.4);

      renderer.render(scene, camera);

      const now = performance.now();
      if (now - lastHudSync > 90) {
        lastHudSync = now;
        setTelemetry({
          speedKmh: s.speedKmh,
          altitudeM: s.altM,
          headingDeg: s.headingDeg,
          pitchDeg: s.pitchDeg,
          rollDeg: s.rollDeg,
          verticalSpeedMs: s.verticalSpeedMs,
          aoaDeg,
          leftRpmPct: s.leftRpmPct,
          rightRpmPct: s.rightRpmPct,
          fuelPct: s.fuelPct,
          distanceKm,
          stallSpeedKmh,
          stallWarning,
          lowAltWarning,
          lowFuelWarning,
          linkLossWarning,
          overspeedWarning,
          excessiveBankWarning,
          cruiseHoldSec: s.cruiseHoldSec,
          rtlPhaseText,
          stepChecks,
        });
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      akinci.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      runwayGeo.dispose();
      runwayMat.dispose();
      centerlineGeo.dispose();
      centerlineMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, []);

  // Build prioritized active Red & Yellow warnings with cause + corrective action
  const activeWarnings: ActiveWarning[] = useMemo(() => {
    const list: ActiveWarning[] = [];
    if (telemetry.stallWarning) {
      list.push({
        id: 'stall',
        level: 'red',
        title: 'تحذير انهيار هوائي (STALL)',
        detail: 'السرعة دون الحد أو زاوية الهجوم حادة — اخفض أنف الطائرة وارفع الدفع فوراً.',
      });
    }
    if (telemetry.lowAltWarning) {
      list.push({
        id: 'low_alt',
        level: 'red',
        title: 'تحذير: ارتفاع منخفض جداً',
        detail: 'هبوط سريع تحت 35م دون عجلات — اسحب العصا للخلف وزد الدفع أو مدّد العجلات.',
      });
    }
    if (telemetry.linkLossWarning) {
      list.push({
        id: 'link',
        level: 'red',
        title: 'تحذير: فقد الاتصال بالمحطة الأرضية',
        detail: 'انقطع رابط البيانات — فعّل العودة الآلية للقاعدة (RTL) أو قلّص المسافة عن القاعدة.',
      });
    }
    if (telemetry.lowFuelWarning) {
      list.push({
        id: 'fuel',
        level: 'yellow',
        title: 'تنبيه: وقود منخفض',
        detail: 'الوقود أقل من 20% — فعّل العودة للقاعدة (RTL) أو ابدأ بالاقتراب للهبوط.',
      });
    }
    if (telemetry.overspeedWarning) {
      list.push({
        id: 'overspeed',
        level: 'yellow',
        title: 'تنبيه: سرعة زائدة',
        detail: 'تجاوزت الحد الآمن للهيكل أو العجلات — خفّض الدفع واطوِ العجلات إن أمكن.',
      });
    }
    if (telemetry.excessiveBankWarning) {
      list.push({
        id: 'bank',
        level: 'yellow',
        title: 'تنبيه: ميل جانبي أكبر من 45°',
        detail: 'زاوية الالتفاف حادة وتفقدك الرفع — حرر العصا أو انتقل للوضع المستقر.',
      });
    }
    return list;
  }, [telemetry]);

  // Play Web Audio alerts when warnings are active
  useEffect(() => {
    const hasRed = activeWarnings.some((w) => w.level === 'red');
    const hasYellow = activeWarnings.some((w) => w.level === 'yellow');
    if (hasRed) {
      flightAudio.playRedWarning();
    } else if (hasYellow) {
      flightAudio.playYellowCaution();
    }
  }, [activeWarnings]);

  const activeApModes = useMemo(() => {
    if (flightMode === 'rtl') return ['RTL AUTO · عودة وهبوط آلي'];
    if (flightMode !== 'auto') return [];
    const modes: string[] = [];
    if (apAltHold) modes.push('ALT HOLD');
    if (apHdgHold) modes.push('HDG HOLD');
    if (apSpdHold) modes.push('SPD HOLD');
    return modes;
  }, [flightMode, apAltHold, apHdgHold, apSpdHold]);

  const activeScenario =
    SIMULATOR_SCENARIOS.find((s) => s.id === activeScenarioId) ?? SIMULATOR_SCENARIOS[0];
  const passedCount = SIMULATOR_SCENARIOS.filter((s) => (savedScenarios[s.id] ?? 0) >= 80).length;

  const modeLabelMap: Record<FlightMode, string> = {
    manual: 'يدوي',
    stabilized: 'مستقر',
    auto: 'طيار آلي',
    rtl: 'عودة RTL',
  };

  const toggleSound = () => {
    const next = !isMuted;
    flightAudio.setMuted(next);
    setIsMuted(next);
  };

  const activateApAxis = (axis: 'alt' | 'hdg' | 'spd') => {
    resetPidIntegrators();
    if (axis === 'alt') setApAltHold((v) => !v);
    if (axis === 'hdg') setApHdgHold((v) => !v);
    if (axis === 'spd') setApSpdHold((v) => !v);
    if (flightMode !== 'auto') setFlightMode('auto');
  };

  const togglePanel = (key: keyof typeof openPanels) => {
    setOpenPanels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section
      aria-label="محاكي الطيران ومحطة التحكم الأرضية"
      className="h-full w-full max-w-full flex flex-col overflow-hidden bg-[#0B111A]"
    >
      {/* TOP ~45% FIXED 3D VIEWPORT (OR FULLSCREEN OVERLAY WHEN EXPANDED) */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-[#182B46] flex flex-col'
            : 'relative h-[45%] min-h-[210px] shrink-0 overflow-hidden border-b border-slate-800 bg-[#182B46]'
        }
      >
        <div ref={mountRef} className="h-full w-full" />

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0B111A] p-4 text-center text-xs text-slate-300">
            تعذر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز.
          </div>
        )}

        {/* Top Bar Inside 3D HUD: Warnings + Audio + Fullscreen Toggle */}
        <div className="pointer-events-none absolute top-2 inset-x-2 flex flex-col gap-1.5 z-10">
          <div className="flex items-start justify-between gap-2">
            {/* Compact HUD Telemetry Badges (no backdrop-blur over WebGL) */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-700/90 bg-[#0B111A]/85 px-2.5 py-1 text-[11px]">
              <span className="text-slate-400">
                السرعة:{' '}
                <strong className="font-mono-tech text-sky-300 tabular-nums">
                  {Math.round(telemetry.speedKmh)}
                </strong>{' '}
                كم/س
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400">
                الارتفاع:{' '}
                <strong className="font-mono-tech text-emerald-300 tabular-nums">
                  {Math.round(telemetry.altitudeM)}
                </strong>{' '}
                م
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400">
                الاتجاه:{' '}
                <strong className="font-mono-tech text-white tabular-nums">
                  {String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°
                </strong>
              </span>
              <span className="hidden sm:inline text-slate-600">|</span>
              <span className="hidden sm:inline text-slate-400">
                الوقود:{' '}
                <strong className="font-mono-tech text-amber-300 tabular-nums">
                  {Math.round(telemetry.fuelPct)}%
                </strong>
              </span>
              <span className="text-slate-600">|</span>
              <span className="font-bold text-emerald-400">{modeLabelMap[flightMode]}</span>
            </div>

            {/* Mute & Fullscreen Buttons */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleSound}
                aria-label={isMuted ? 'تشغيل التنبيهات الصوتية' : 'كتم التنبيهات الصوتية'}
                className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0B111A]/90 p-1.5 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                {isMuted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0B111A]/90 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>رجوع للتخطيط العادي</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5 text-sky-400" />
                    <span>تكبير المشهد</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Active Red/Yellow Warnings Bar (Cause + Corrective Action) */}
          {activeWarnings.length > 0 && (
            <div className="space-y-1">
              {activeWarnings.slice(0, 2).map((w) => (
                <div
                  key={w.id}
                  role="alert"
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                    w.level === 'red'
                      ? 'border-red-500 bg-red-950/92 text-red-100'
                      : 'border-amber-500 bg-amber-950/92 text-amber-100'
                  }`}
                >
                  {w.level === 'red' ? (
                    <AlertOctagon className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                  )}
                  <div>
                    <strong className="font-bold">{w.title}: </strong>
                    <span>{w.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Autopilot Disengage Notice */}
          {apDisengageBanner && (
            <div className="self-center rounded-md border border-amber-500/80 bg-[#0B111A]/95 px-3 py-1 text-[11px] font-bold text-amber-300">
              تم فصل الطيار الآلي بسبب حركة العصا — القيادة الآن بالوضع المستقر
            </div>
          )}

          {/* RTL Automated Status */}
          {flightMode === 'rtl' && telemetry.rtlPhaseText && (
            <div className="self-start rounded-md border border-amber-500/70 bg-[#0B111A]/90 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
              {telemetry.rtlPhaseText} · المسافة للقاعدة:{' '}
              <span className="font-mono-tech tabular-nums">
                {telemetry.distanceKm.toFixed(2)} كم
              </span>
            </div>
          )}
        </div>

        {/* Bottom-right Compact Aircraft Surface & Mission Progress Pill */}
        <div className="pointer-events-none absolute bottom-2 right-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B111A]/85 px-2.5 py-1 text-[10px] text-slate-200">
          <span>
            يسار: <strong className="font-mono-tech tabular-nums">{Math.round(telemetry.leftRpmPct)}%</strong>
          </span>
          <span className="text-slate-600">·</span>
          <span>
            يمين: <strong className="font-mono-tech tabular-nums">{Math.round(telemetry.rightRpmPct)}%</strong>
          </span>
          <span className="text-slate-600">·</span>
          <span>
            فلابس: <strong className="font-mono-tech">{flapsDeg}°</strong>
          </span>
          <span className="text-slate-600">·</span>
          <span>عجلات: <strong>{gearDeployed ? 'ممتدة' : 'مطوية'}</strong></span>
          {activeScenarioId === 'cruise' && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-300 font-bold tabular-nums">
                ثبات 500م: {Math.floor(telemetry.cruiseHoldSec)}/30 ث
              </span>
            </>
          )}
        </div>

        {/* Fullscreen Floating Multi-Touch Controls */}
        {isFullscreen && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
            <TouchFlightStick
              compactFloating
              pitchCmd={pitchCmd}
              rollCmd={rollCmd}
              yawCmd={yawCmd}
              onStickTouchStart={disengageAutopilotByPilot}
              onChangeStick={(p, r) => {
                setPitchCmd(p);
                setRollCmd(r);
              }}
              onChangeYaw={setYawCmd}
              leftThrottle={leftThrottle}
              rightThrottle={rightThrottle}
              leftRpmPct={telemetry.leftRpmPct}
              rightRpmPct={telemetry.rightRpmPct}
              leftEngineOn={leftEngineOn}
              rightEngineOn={rightEngineOn}
              onChangeLeftThrottle={setLeftThrottle}
              onChangeRightThrottle={setRightThrottle}
            />
          </div>
        )}
      </div>

      {/* BOTTOM ~55% INTERNALLY SCROLLABLE CONTROL CONSOLE */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pt-2.5 pb-6 sm:px-4 sm:py-3 space-y-2.5">
        <div className="mx-auto max-w-[1360px] space-y-2.5">
          {/* Scenario Pass Banner */}
          {scenarioResult && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                scenarioResult.passed
                  ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-100'
                  : 'border-amber-500/70 bg-amber-950/50 text-amber-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="font-semibold">{scenarioResult.message}</span>
              </div>
              <div className="flex items-center gap-2 font-mono-tech font-bold tabular-nums">
                <span className="text-amber-300">
                  {'★'.repeat(scenarioResult.stars)}
                  {'☆'.repeat(3 - scenarioResult.stars)}
                </span>
                <span>{scenarioResult.score}/100</span>
              </div>
            </div>
          )}

          {/* Row 1: Primary Multi-Touch Joystick + Dual Vertical Thrust Levers (Side-by-Side) */}
          <TouchFlightStick
            pitchCmd={pitchCmd}
            rollCmd={rollCmd}
            yawCmd={yawCmd}
            onStickTouchStart={disengageAutopilotByPilot}
            onChangeStick={(p, r) => {
              setPitchCmd(p);
              setRollCmd(r);
            }}
            onChangeYaw={setYawCmd}
            leftThrottle={leftThrottle}
            rightThrottle={rightThrottle}
            leftRpmPct={telemetry.leftRpmPct}
            rightRpmPct={telemetry.rightRpmPct}
            leftEngineOn={leftEngineOn}
            rightEngineOn={rightEngineOn}
            onChangeLeftThrottle={setLeftThrottle}
            onChangeRightThrottle={setRightThrottle}
          />

          {/* Row 2: Compact Flight Modes, Flaps & Gear Quick Strip */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] p-2.5 space-y-2">
            {/* 4 Flight Modes */}
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'manual' as const, label: 'يدوي' },
                { id: 'stabilized' as const, label: 'مستقر' },
                { id: 'auto' as const, label: 'طيار آلي' },
                { id: 'rtl' as const, label: 'عودة RTL' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    resetPidIntegrators();
                    setFlightMode(m.id);
                  }}
                  className={`rounded-lg border py-1.5 px-2 text-xs font-bold transition-colors cursor-pointer ${
                    flightMode === m.id
                      ? m.id === 'rtl'
                        ? 'border-amber-500 bg-amber-600 text-white'
                        : 'border-[#008B3D] bg-[#007229] text-white'
                      : 'border-slate-700 bg-[#0B111A] text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Flaps (3 steps) + Gear + Quick Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1">
                <span className="text-[11px] text-slate-400 ml-1">الفلابس:</span>
                {([0, 15, 30] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setFlapsDeg(deg)}
                    className={`rounded-md border px-2.5 py-1 font-mono-tech text-[11px] font-bold cursor-pointer ${
                      flapsDeg === deg
                        ? 'border-sky-500 bg-sky-900/60 text-white'
                        : 'border-slate-700 bg-[#0B111A] text-slate-400'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGearDeployed((g) => !g)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    gearDeployed
                      ? 'border-emerald-600 bg-emerald-950/50 text-emerald-300'
                      : 'border-slate-700 bg-[#0B111A] text-slate-300'
                  }`}
                >
                  العجلات: {gearDeployed ? 'ممتدة' : 'مطوية'}
                </button>

                <button
                  type="button"
                  onClick={() => loadScenario(activeScenarioId)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B111A] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>إعادة</span>
                </button>
              </div>
            </div>
          </div>

          {/* Collapsible Panel 1: Autopilot & Primary Flight Display (PFD) */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] overflow-hidden">
            <button
              type="button"
              onClick={() => togglePanel('autopilotPfd')}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-right text-xs font-bold text-white hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Navigation className="h-4 w-4 text-sky-400" />
                <span>الطيار الآلي (ALT / HDG / SPD) وشاشة PFD</span>
              </span>
              <span className="inline-flex items-center gap-2 text-[11px] text-emerald-400">
                {activeApModes.length > 0 && <span>{activeApModes.join(' · ')}</span>}
                {openPanels.autopilotPfd ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </span>
            </button>

            {openPanels.autopilotPfd && (
              <div className="border-t border-slate-800 p-3 space-y-3">
                {/* Individual ALT / HDG / SPD Hold Panels with Separate Activation Buttons */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300 font-semibold">الارتفاع (م)</span>
                      <span className="font-mono-tech text-slate-500">ALT</span>
                    </div>
                    <input
                      type="number"
                      min={50}
                      max={4000}
                      step={50}
                      value={apAltM}
                      onChange={(e) =>
                        setApAltM(Math.max(50, parseInt(e.target.value || '100', 10)))
                      }
                      className="w-full rounded border border-slate-700 bg-[#131C29] px-2 py-1 text-center font-mono-tech text-white tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => activateApAxis('alt')}
                      className={`w-full rounded py-1 text-[11px] font-bold cursor-pointer ${
                        flightMode === 'auto' && apAltHold
                          ? 'bg-[#007229] text-white'
                          : apAltHold
                          ? 'bg-sky-900/60 text-sky-200 border border-sky-700/60'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {flightMode === 'auto' && apAltHold ? 'ALT HOLD مفعّل' : 'تفعيل ALT'}
                    </button>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300 font-semibold">الاتجاه (°)</span>
                      <span className="font-mono-tech text-slate-500">HDG</span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={359}
                      step={5}
                      value={apHdgDeg}
                      onChange={(e) =>
                        setApHdgDeg(((parseInt(e.target.value || '0', 10) % 360) + 360) % 360)
                      }
                      className="w-full rounded border border-slate-700 bg-[#131C29] px-2 py-1 text-center font-mono-tech text-white tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => activateApAxis('hdg')}
                      className={`w-full rounded py-1 text-[11px] font-bold cursor-pointer ${
                        flightMode === 'auto' && apHdgHold
                          ? 'bg-[#007229] text-white'
                          : apHdgHold
                          ? 'bg-sky-900/60 text-sky-200 border border-sky-700/60'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {flightMode === 'auto' && apHdgHold ? 'HDG HOLD مفعّل' : 'تفعيل HDG'}
                    </button>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300 font-semibold">السرعة (كم/س)</span>
                      <span className="font-mono-tech text-slate-500">SPD</span>
                    </div>
                    <input
                      type="number"
                      min={110}
                      max={340}
                      step={5}
                      value={apSpdKmh}
                      onChange={(e) =>
                        setApSpdKmh(Math.max(110, parseInt(e.target.value || '160', 10)))
                      }
                      className="w-full rounded border border-slate-700 bg-[#131C29] px-2 py-1 text-center font-mono-tech text-white tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => activateApAxis('spd')}
                      className={`w-full rounded py-1 text-[11px] font-bold cursor-pointer ${
                        flightMode === 'auto' && apSpdHold
                          ? 'bg-[#007229] text-white'
                          : apSpdHold
                          ? 'bg-sky-900/60 text-sky-200 border border-sky-700/60'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {flightMode === 'auto' && apSpdHold ? 'SPD HOLD مفعّل' : 'تفعيل SPD'}
                    </button>
                  </div>
                </div>

                <PrimaryFlightDisplay
                  speedKmh={telemetry.speedKmh}
                  altitudeM={telemetry.altitudeM}
                  headingDeg={telemetry.headingDeg}
                  pitchDeg={telemetry.pitchDeg}
                  rollDeg={telemetry.rollDeg}
                  verticalSpeedMs={telemetry.verticalSpeedMs}
                  aoaDeg={telemetry.aoaDeg}
                  stallSpeedKmh={telemetry.stallSpeedKmh}
                  stallWarning={telemetry.stallWarning}
                  overspeedWarning={telemetry.overspeedWarning}
                  targetAltM={flightMode === 'auto' && apAltHold ? apAltM : null}
                  targetHdgDeg={flightMode === 'auto' && apHdgHold ? apHdgDeg : null}
                  targetSpdKmh={flightMode === 'auto' && apSpdHold ? apSpdKmh : null}
                  flightModeLabel={modeLabelMap[flightMode]}
                  activeApModes={activeApModes}
                />
              </div>
            )}
          </div>

          {/* Collapsible Panel 2: Sequential Training Scenarios (5 Missions) & Recent Attempts */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] overflow-hidden">
            <button
              type="button"
              onClick={() => togglePanel('scenarios')}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-right text-xs font-bold text-white hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Award className="h-4 w-4 text-emerald-400" />
                <span>سيناريوهات التدريب المتسلسلة (مكتمل {passedCount}/5 بنسبة ≥80%)</span>
              </span>
              {openPanels.scenarios ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {openPanels.scenarios && (
              <div className="border-t border-slate-800 p-3 space-y-3">
                {/* 5 Scenarios Selector */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {SIMULATOR_SCENARIOS.map((sc) => {
                    const best = savedScenarios[sc.id];
                    const isActive = activeScenarioId === sc.id;
                    const passed = (best ?? 0) >= 80;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => loadScenario(sc.id)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-right text-[11px] cursor-pointer ${
                          isActive
                            ? 'border-[#008B3D] bg-[#007229]/25 text-white font-bold'
                            : 'border-slate-800 bg-[#0B111A] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="truncate">{sc.shortTitle}</span>
                        <span
                          className={`font-mono-tech shrink-0 mr-1 tabular-nums ${
                            passed
                              ? 'text-emerald-400 font-bold'
                              : best !== undefined
                              ? 'text-amber-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {best !== undefined ? `${best}%` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Mission Steps Checklist */}
                <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-3 space-y-2">
                  <div className="text-xs font-bold text-sky-300">{activeScenario.title}</div>
                  <p className="text-[11px] text-slate-300">{activeScenario.goalText}</p>
                  <div className="space-y-1 pt-1">
                    {telemetry.stepChecks.map((st, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-[11px]">
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            st.done ? 'text-emerald-400' : 'text-slate-600'
                          }`}
                        />
                        <span className={st.done ? 'text-emerald-200' : 'text-slate-400'}>
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Attempts Log */}
                {recentAttempts.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">
                      سجل آخر المحاولات المحفوظة:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {recentAttempts.slice(0, 4).map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B111A]/80 px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="truncate text-slate-200">{att.scenarioTitle}</span>
                          <span className="inline-flex items-center gap-1.5 shrink-0 font-mono-tech tabular-nums">
                            <span className="text-amber-300 flex items-center">
                              {Array.from({ length: att.stars }).map((_, i) => (
                                <Star key={i} className="h-3 w-3 fill-amber-300" />
                              ))}
                            </span>
                            <span className={att.passed ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                              {att.score}%
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Panel 3: Trim, Engine Switches & Instructor Fault Simulation */}
          <div className="rounded-xl border border-slate-800 bg-[#131C29] overflow-hidden">
            <button
              type="button"
              onClick={() => togglePanel('trimFaults')}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-right text-xs font-bold text-white hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Wrench className="h-4 w-4 text-amber-400" />
                <span>التريم، مفاتيح المحركين، ومحاكاة الأعطال للمعلّم</span>
              </span>
              {openPanels.trimFaults ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {openPanels.trimFaults && (
              <div className="border-t border-slate-800 p-3 space-y-3 text-xs">
                {/* Engine Ignition & Pitch Trim */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setLeftEngineOn((v) => !v)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 font-semibold cursor-pointer ${
                        leftEngineOn
                          ? 'border-emerald-600 bg-emerald-950/40 text-emerald-300'
                          : 'border-red-600 bg-red-950/40 text-red-300'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>أيسر: {leftEngineOn ? 'يعمل' : 'متوقف'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightEngineOn((v) => !v)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 font-semibold cursor-pointer ${
                        rightEngineOn
                          ? 'border-emerald-600 bg-emerald-950/40 text-emerald-300'
                          : 'border-red-600 bg-red-950/40 text-red-300'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>أيمن: {rightEngineOn ? 'يعمل' : 'متوقف'}</span>
                    </button>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#0B111A] px-3 py-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">موازن الميل (Trim)</span>
                      <span className="font-mono-tech text-sky-300 tabular-nums">
                        {trimDeg > 0 ? `+${trimDeg}` : trimDeg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-5}
                      max={5}
                      step={0.5}
                      value={trimDeg}
                      onChange={(e) => setTrimDeg(Number(e.target.value))}
                      className="w-full accent-[#008B3D]"
                    />
                  </div>
                </div>

                {/* Instructor Fault Injection Buttons */}
                <div className="rounded-lg border border-amber-800/40 bg-[#0B111A] p-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-amber-300">
                    أزرار محاكاة الأعطال التعليمية (للمعلّم):
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLeftEngineOn(false)}
                      className="rounded-md border border-red-800/70 bg-red-950/30 px-2 py-1.5 text-[11px] text-red-200 hover:bg-red-950/60 cursor-pointer"
                    >
                      عطل المحرك الأيسر
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightEngineOn(false)}
                      className="rounded-md border border-red-800/70 bg-red-950/30 px-2 py-1.5 text-[11px] text-red-200 hover:bg-red-950/60 cursor-pointer"
                    >
                      عطل المحرك الأيمن
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSimulatedLinkLoss(true);
                        setLinkLossCountdown(8);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-amber-700/70 bg-amber-950/30 px-2 py-1.5 text-[11px] text-amber-200 hover:bg-amber-950/60 cursor-pointer"
                    >
                      <Radio className="h-3 w-3" />
                      <span>
                        {linkLossCountdown > 0
                          ? `فقد اتصال (${linkLossCountdown}ث)`
                          : 'فقد اتصال 8 ثوانٍ'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        simRef.current.fuelPct = 16;
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-amber-700/70 bg-amber-950/30 px-2 py-1.5 text-[11px] text-amber-200 hover:bg-amber-950/60 cursor-pointer"
                    >
                      <Fuel className="h-3 w-3" />
                      <span>وقود منخفض 16%</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setLeftEngineOn(true);
                      setRightEngineOn(true);
                      setSimulatedLinkLoss(false);
                      setLinkLossCountdown(0);
                      simRef.current.fuelPct = 100;
                    }}
                    className="w-full rounded-md border border-emerald-700/60 bg-emerald-950/30 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-950/50 cursor-pointer"
                  >
                    إصلاح جميع الأعطال وتعبئة الوقود 100%
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

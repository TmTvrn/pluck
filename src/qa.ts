import { CONFIG, TAU, roundParameters } from './config';
import { Game, reactorPhase } from './game';
import type { GameEvent } from './game';
import type { Input, InputSnapshot } from './input';
import { wrap } from './math';
import type { Renderer } from './render';

export interface QAControls {
  game: Game;
  input: Input;
  renderer: Renderer;
  canvas: HTMLCanvasElement;
  stepTick: (inputOverride?: Partial<InputSnapshot>) => GameEvent[];
  resetLoop: () => void;
  drawNow: (alpha?: number) => void;
  getLoopState: () => { hitStop: number; slowmo: number; slowmoTotal: number; paused: boolean };
  setPaused: (paused: boolean) => void;
}

export interface QATelemetry {
  scenario: string;
  round: number;
  clears: number;
  lives: number;
  state: Game['state'];
  transition: number;
  time: number;
  coreHealth: number;
  coreMax: number;
  reactorPhase: number;
  reverseTimer: number;
  reverseWarned: boolean;
  ship: {
    x: number; y: number; angle: number;
    vx: number; vy: number; speed: number;
    protection: number; stun: number;
    boostCooldown: number; boostTimer: number;
    thrusting: boolean; braking: boolean;
  };
  rings: { radius: number; alive: number; cracked: number; rebuild: string; warning: number }[];
  cannon: { mode: string; angle: number; elapsed: number; pattern: number; burstRemaining: number };
  phase: { mode: string; angle: number; elapsed: number; charge: number };
  /** playerProjectiles = bolts + ricochets (the game stores both in one list). */
  counts: { playerProjectiles: number; bolts: number; ricochets: number; sparks: number; pursuingSparks: number; orbs: number; blobs: number };
  loop: { hitStop: number; slowmo: number; slowmoTotal: number; paused: boolean };
  canvas: { width: number; height: number; cssWidth: number; cssHeight: number; dpr: number };
  recentEvents: string[];
}

const EMPTY_INPUT: InputSnapshot = {
  left: false, right: false, thrust: false, brake: false,
  fire: false, firePressed: false, boostPressed: false,
};

function clearSectorLane(game: Game, worldAngle: number, halfWidthSectors = 1): void {
  for (const ring of game.rings) {
    const n = ring.segments.length;
    const center = Math.floor(wrap(worldAngle - ring.angle, TAU) / (TAU / n)) % n;
    for (let offset = -halfWidthSectors; offset <= halfWidthSectors; offset++) {
      const idx = (center + offset + n) % n;
      const seg = ring.segments[idx];
      if (seg) { seg.hp = 0; seg.destroyedAt = 0; }
    }
  }
}

function crackAdjacentSectors(game: Game, worldAngle: number, halfWidthSectors = 1): void {
  for (const ring of game.rings) {
    const n = ring.segments.length;
    const center = Math.floor(wrap(worldAngle - ring.angle, TAU) / (TAU / n)) % n;
    for (const offset of [-(halfWidthSectors + 1), halfWidthSectors + 1]) {
      const idx = (center + offset + n) % n;
      const seg = ring.segments[idx];
      if (seg && seg.hp > 1) seg.hp = 1;
    }
  }
}

function setRound(game: Game, round: number, clears: number): void {
  game.round = round;
  game.clears = clears;
  const params = roundParameters(round);
  game.rings = CONFIG.castle.ringRadii.map((radius, index) => {
    const angle = CONFIG.castle.offsets[index] ?? 0;
    const speed = params.ringSpeeds[index] ?? 0;
    return {
      radius, angle, previousAngle: angle, speed, baseSpeed: speed,
      segments: Array.from({ length: CONFIG.castle.sectors }, () => ({ hp: CONFIG.castle.segmentHealth, destroyedAt: Infinity, lastHit: 0 })),
      rebuild: 'solid' as const, warning: 0, pendingTime: 0,
    };
  });
  game.threats.castle(game.rings, round === 1, params.sparkSpeed, params.sparks);
}

export function installQA(ctrl: QAControls): void {
  let currentScenario = 'opening';
  let recentEvents: string[] = [];

  const recordEvents = (events: GameEvent[]): void => {
    for (const ev of events) {
      recentEvents.push(ev.type);
      if (recentEvents.length > 40) recentEvents.shift();
    }
  };

  const stepSim = (seconds: number, inputOverride?: Partial<InputSnapshot>): GameEvent[] => {
    const ticks = Math.max(0, Math.round(seconds / CONFIG.simulation.step));
    const all: GameEvent[] = [];
    for (let i = 0; i < ticks; i++) {
      const merged: InputSnapshot = {
        ...EMPTY_INPUT,
        ...inputOverride,
        firePressed: i === 0 ? Boolean(inputOverride?.firePressed) : false,
        boostPressed: i === 0 ? Boolean(inputOverride?.boostPressed) : false,
      };
      const ev = ctrl.stepTick(merged);
      all.push(...ev);
      recordEvents(ev);
    }
    ctrl.drawNow(1);
    return all;
  };

  const restoreState = (): void => {
    recentEvents = [];
    currentScenario = 'opening';
    ctrl.setPaused(true);
    ctrl.game.reset();
    ctrl.resetLoop();
    ctrl.drawNow(1);
  };

  const jumpTo = (scenario: string): QATelemetry => {
    restoreState();
    currentScenario = scenario;
    const { game } = ctrl;
    const cx = CONFIG.castle.x;
    const cy = CONFIG.castle.y;

    if (scenario === 'opening') {
      stepSim(0.25);
    } else if (scenario === 'sniper_duel') {
      // Active breach + pump-action sniper cannon lock + player firing + flanking sparks
      const shipAngleFromCastle = -0.38;
      const dist = 285;
      const sx = cx + Math.cos(shipAngleFromCastle) * dist;
      const sy = cy + Math.sin(shipAngleFromCastle) * dist;
      const aimAtCore = Math.atan2(cy - sy, cx - sx);
      game.ship.x = sx; game.ship.y = sy; game.ship.angle = aimAtCore;
      game.ship.previous = { x: sx, y: sy, angle: aimAtCore };
      game.ship.vx = -Math.sin(shipAngleFromCastle) * 110;
      game.ship.vy = Math.cos(shipAngleFromCastle) * 110;
      game.ship.protection = 0;
      game.coreHealth = 6;
      clearSectorLane(game, shipAngleFromCastle, 0);
      crackAdjacentSectors(game, shipAngleFromCastle, 0);
      // Detach 2 flanking sparks
      if (game.threats.sparks[0]) {
        const sp = game.threats.sparks[0];
        sp.mode = 'pursuing'; sp.x = cx + 190; sp.y = cy - 175; sp.previous = { x: sp.x, y: sp.y, angle: 0.4 };
        sp.vx = 95; sp.vy = 45; sp.angle = 0.4; sp.detachedAge = 1.4;
      }
      if (game.threats.sparks[1]) {
        const sp = game.threats.sparks[1];
        sp.mode = 'pursuing'; sp.x = cx + 165; sp.y = cy + 125; sp.previous = { x: sp.x, y: sp.y, angle: -0.7 };
        sp.vx = 85; sp.vy = -80; sp.angle = -0.7; sp.detachedAge = 1.1;
      }
      // Step a few firing ticks to build trail & bullets + ricochets
      ctrl.renderer.syncForQA(game, true);
      stepSim(0.35, { fire: true, firePressed: true, thrust: true });
      // Lock the sniper cannon directly down the breach toward the ship
      const toShip = Math.atan2(game.ship.y - cy, game.ship.x - cx);
      clearSectorLane(game, toShip, 0);
      crackAdjacentSectors(game, toShip, 0);
      game.threats.cannon.angle = toShip;
      game.threats.cannon.previousAngle = toShip;
      game.threats.cannon.inhibit = 0;
      game.threats.cannon.mode = 'locked';
      // Mid-lock at capture (~0.10 s to release) so the countdown reads graded.
      game.threats.cannon.elapsed = CONFIG.cannon.charge - CONFIG.cannon.lockedDuration * 0.8;
      game.threats.cannon.pattern = 0;
      // Time a primary shot impacting the cracked outer-ring segment flanking the breach
      // so starburst hit sparks and twin ricochet splinters are visibly erupting at capture.
      const outerRing = game.rings[0];
      if (outerRing) {
        const n = outerRing.segments.length;
        const sectorAngle = TAU / n;
        const centerIdx = Math.floor(wrap(toShip - outerRing.angle, TAU) / sectorAngle) % n;
        const hitIdx = (centerIdx + 1) % n;
        const seg = outerRing.segments[hitIdx];
        if (seg) { seg.hp = 1; seg.destroyedAt = Infinity; }
        const hitAngle = outerRing.angle + (hitIdx + 0.5) * sectorAngle;
        const outerR = outerRing.radius + CONFIG.castle.thickness / 2;
        const hx = cx + Math.cos(hitAngle) * outerR;
        const hy = cy + Math.sin(hitAngle) * outerR;
        const shotAngle = Math.atan2(hy - game.ship.y, hx - game.ship.x);
        const startX = hx - Math.cos(shotAngle) * 10;
        const startY = hy - Math.sin(shotAngle) * 10;
        game.shots.push({
          id: 9001,
          x: startX, y: startY,
          previousX: startX, previousY: startY,
          vx: Math.cos(shotAngle) * CONFIG.bullet.speed,
          vy: Math.sin(shotAngle) * CONFIG.bullet.speed,
          angle: shotAngle,
          ricochet: false,
          life: Infinity,
        });
      }
      stepSim(0.06, { fire: true });
    } else if (scenario === 'phase_blob') {
      // Barrier-piercing space-warping homing phase blob mid-chase + player kiting & shooting it
      const sx = cx - 295; const sy = cy + 110;
      const aimAngle = Math.atan2((cy + 40) - sy, (cx - 110) - sx);
      game.ship.x = sx; game.ship.y = sy; game.ship.angle = aimAngle;
      game.ship.previous = { x: sx, y: sy, angle: aimAngle };
      game.ship.vx = -45; game.ship.vy = -120;
      game.ship.protection = 0;
      game.threats.phase.grace = 0;
      game.coreHealth = 7;
      // Spawn an active homing phase blob piercing out through the rings toward the ship
      const blobAngle = Math.atan2(sy - cy, sx - cx);
      const bx = cx + Math.cos(blobAngle) * 145;
      const by = cy + Math.sin(blobAngle) * 145;
      game.threats.blobs.push({
        id: 1, x: bx, y: by, angle: blobAngle,
        previous: { x: bx - Math.cos(blobAngle) * 12, y: by - Math.sin(blobAngle) * 12, angle: blobAngle },
        vx: Math.cos(blobAngle) * CONFIG.phaseBlob.speed,
        vy: Math.sin(blobAngle) * CONFIG.phaseBlob.speed,
        targetSpeed: CONFIG.phaseBlob.speed,
        hp: 4, killedAt: Infinity, expiresAt: Infinity, age: 0.65,
      });
      // Also show the phase launcher charging up the wavy barrier-piercing beam
      game.threats.phase.mode = 'charging';
      game.threats.phase.angle = blobAngle;
      game.threats.phase.previousAngle = blobAngle;
      // Ends ~0.55 s into the 0.75 s wind-up (halfway through its lock) at capture.
      game.threats.phase.elapsed = 0.27;
      game.threats.phase.charge = 1;
      ctrl.renderer.syncForQA(game, true);
      stepSim(0.22, { fire: true, firePressed: true, thrust: true });
      // Aim directly at the live phase blob and time a primary hit right before capture
      // so magenta/gold starburst sparks and twin ricochet splinters erupt on impact.
      const blob = game.threats.blobs[0];
      if (blob) {
        blob.hp = Math.max(3, blob.hp);
        const aimBlob = Math.atan2(blob.y - game.ship.y, blob.x - game.ship.x);
        game.ship.angle = aimBlob;
        game.ship.previous.angle = aimBlob;
        const leadDist = CONFIG.phaseBlob.radius + CONFIG.bullet.radius + 8;
        const startX = blob.x - Math.cos(aimBlob) * leadDist;
        const startY = blob.y - Math.sin(aimBlob) * leadDist;
        game.shots.push({
          id: 9002,
          x: startX, y: startY,
          previousX: startX, previousY: startY,
          vx: Math.cos(aimBlob) * CONFIG.bullet.speed,
          vy: Math.sin(aimBlob) * CONFIG.bullet.speed,
          angle: aimBlob,
          ricochet: false,
          life: Infinity,
        });
      }
      stepSim(0.06, { fire: true });
    } else if (scenario === 'round2_gravity') {
      // Round 2: orbital gravity field + boost trail + active ricochet combat + passing orb + 2 pursuing sparks
      setRound(game, 2, 1);
      game.coreHealth = 5;
      const orbitAngle = -0.65;
      const orbitRadius = 255;
      const sx = cx + Math.cos(orbitAngle) * orbitRadius;
      const sy = cy + Math.sin(orbitAngle) * orbitRadius;
      const tangentAngle = orbitAngle + Math.PI / 2;
      game.ship.x = sx; game.ship.y = sy; game.ship.angle = tangentAngle;
      game.ship.previous = { x: sx, y: sy, angle: tangentAngle };
      game.ship.vx = Math.cos(tangentAngle) * 110;
      game.ship.vy = Math.sin(tangentAngle) * 110;
      game.ship.protection = 0;
      // Crack nearby sectors on the outer ring while keeping shields intact for live ricochets
      crackAdjacentSectors(game, orbitAngle + 0.25, 0);
      // Position 2 pursuing sparks well clear of the ship's orbital path
      const sparkPositions: [number, number, number, number][] = [
        [cx + 175, cy + 160, 65, -95],
        [cx - 190, cy - 135, 110, 35],
      ];
      for (let i = 0; i < Math.min(2, game.threats.sparks.length); i++) {
        const sp = game.threats.sparks[i];
        const cfg = sparkPositions[i];
        if (!sp || !cfg) continue;
        sp.mode = 'pursuing';
        sp.x = cfg[0]; sp.y = cfg[1];
        sp.previous = { x: sp.x, y: sp.y, angle: Math.atan2(cfg[3], cfg[2]) };
        sp.vx = cfg[2]; sp.vy = cfg[3]; sp.angle = Math.atan2(cfg[3], cfg[2]);
        sp.detachedAge = 1.8;
      }
      ctrl.renderer.syncForQA(game, true);
      // Tangential boost along the gravity band so the ship stays alive around r ~ 255
      stepSim(0.05, { boostPressed: true });
      // Aim toward the castle to fire active shots + shield ricochets while still mid-boost
      const aimAtCastle = Math.atan2(cy - game.ship.y, cx - game.ship.x);
      game.ship.angle = aimAtCastle;
      game.ship.previous.angle = aimAtCastle;
      // Spawn a live sniper orb flying past on a clearly separated trajectory outside the outer ring
      const orbAngle = -1.02;
      const ox = cx + Math.cos(orbAngle) * 158;
      const oy = cy + Math.sin(orbAngle) * 158;
      game.threats.orbs.push({
        id: 10, x: ox, y: oy, angle: orbAngle,
        previous: { x: ox - Math.cos(orbAngle) * 16, y: oy - Math.sin(orbAngle) * 16, angle: orbAngle },
        vx: Math.cos(orbAngle) * CONFIG.cannon.orbSpeed,
        vy: Math.sin(orbAngle) * CONFIG.cannon.orbSpeed,
        expiresAt: Infinity, absorbed: undefined,
      });
      stepSim(0.20, { fire: true, firePressed: true });
    } else if (scenario === 'critical_boss') {
      // Round 3 Critical Reactor (2 HP): critical red/gold core, ring reversal warning, 3-way spread lock, chaos
      setRound(game, 3, 2);
      game.coreHealth = 2;
      game.reverseTimer = CONFIG.castle.reverseWarning * 0.55;
      game.reverseWarned = true;
      const sx = cx - 265; const sy = cy - 130;
      const aimAngle = Math.atan2(cy - sy, cx - sx);
      game.ship.x = sx; game.ship.y = sy; game.ship.angle = aimAngle;
      game.ship.previous = { x: sx, y: sy, angle: aimAngle };
      game.ship.vx = -60; game.ship.vy = 140;
      game.ship.protection = 0;
      const toShip = Math.atan2(sy - cy, sx - cx);
      clearSectorLane(game, toShip, 1);
      crackAdjacentSectors(game, toShip, 1);
      // 3-way spread charge that the warm-up step below carries naturally into
      // its lock (65% of the way through), without firing early.
      const warmUp = 0.16;
      game.threats.cannon.angle = toShip;
      game.threats.cannon.previousAngle = toShip;
      game.threats.cannon.inhibit = 0;
      game.threats.cannon.mode = 'charging';
      game.threats.cannon.pattern = 2;
      game.threats.cannon.elapsed = CONFIG.cannon.charge - CONFIG.cannon.lockedDuration * 0.35 - warmUp;
      // Every Round 3 spark detached and pursuing
      const sparkCoords: [number, number][] = [[cx - 170, cy + 165], [cx + 210, cy - 135], [cx + 120, cy + 195], [cx - 60, cy - 245]];
      for (let i = 0; i < Math.min(sparkCoords.length, game.threats.sparks.length); i++) {
        const sp = game.threats.sparks[i];
        const pos = sparkCoords[i];
        if (!sp || !pos) continue;
        sp.mode = 'pursuing'; sp.x = pos[0]; sp.y = pos[1];
        sp.previous = { x: sp.x, y: sp.y, angle: 0 };
        sp.vx = (sx - sp.x) * 0.4; sp.vy = (sy - sp.y) * 0.4; sp.detachedAge = 2.0;
      }
      ctrl.renderer.syncForQA(game, true);
      // Step to emit shots + particles; the cannon ends this step locked, unfired.
      stepSim(warmUp, { fire: true, firePressed: true, thrust: true });
    } else if (scenario === 'castle_climax') {
      // Peak mid-explosion castle-kill climax frame
      setRound(game, 2, 1);
      game.coreHealth = 1;
      const sx = cx + 225; const sy = cy;
      game.ship.x = sx; game.ship.y = sy; game.ship.angle = Math.PI;
      game.ship.previous = { x: sx, y: sy, angle: Math.PI };
      game.ship.vx = 0; game.ship.vy = -80;
      game.ship.protection = 0;
      clearSectorLane(game, 0, 1);
      // Put cannon charging so finishing hit triggers a double-damage COUNTER core kill!
      game.threats.cannon.mode = 'charging';
      game.threats.cannon.angle = 0;
      game.threats.cannon.elapsed = CONFIG.cannon.charge * 0.5;
      ctrl.renderer.syncForQA(game, true);
      stepSim(0.05, { fire: true, firePressed: true });
      // Advance until castle-destroyed triggers, then step 0.55s past hit-stop + slowmo
      // so starburst shrapnel, shattered shield arcs, dual shockwaves, and banner reach peak framing
      let guard = 0;
      while (game.state !== 'castle-destroyed' && guard < 45) {
        stepSim(CONFIG.simulation.step, { fire: true });
        guard++;
      }
      stepSim(0.55);
    } else if (scenario === 'game_over') {
      // Lethal final hit -> GAME OVER banner + wreckage + 0 lives
      setRound(game, 2, 1);
      game.lives = 1;
      game.coreHealth = 3;
      const sx = cx - 230; const sy = cy + 60;
      game.ship.x = sx; game.ship.y = sy; game.ship.angle = -0.25;
      game.ship.previous = { x: sx, y: sy, angle: -0.25 };
      game.ship.protection = 0;
      // Place an orb right onto the ship to trigger authentic lethal death -> game-over
      game.threats.orbs.push({
        id: 99, x: sx + 8, y: sy, angle: Math.PI,
        previous: { x: sx + 18, y: sy, angle: Math.PI },
        vx: -CONFIG.cannon.orbSpeed, vy: 0, expiresAt: Infinity, absorbed: undefined,
      });
      ctrl.renderer.syncForQA(game, true);
      let guard = 0;
      while (game.state !== 'game-over' && guard < 20) {
        stepSim(CONFIG.simulation.step);
        guard++;
      }
      // Step 0.55s past deathStop + slowmo so hull shards, dual shockwaves, and GAME OVER banner reach peak framing
      stepSim(0.55);
    }

    return getTelemetry();
  };

  const getTelemetry = (): QATelemetry => {
    const { game, canvas } = ctrl;
    return {
      scenario: currentScenario,
      round: game.round,
      clears: game.clears,
      lives: game.lives,
      state: game.state,
      transition: Number(game.transition.toFixed(3)),
      time: Number(game.time.toFixed(3)),
      coreHealth: game.coreHealth,
      coreMax: CONFIG.castle.coreHealth,
      reactorPhase: reactorPhase(game.coreHealth),
      reverseTimer: Number(game.reverseTimer.toFixed(3)),
      reverseWarned: game.reverseWarned,
      ship: {
        x: Number(game.ship.x.toFixed(1)),
        y: Number(game.ship.y.toFixed(1)),
        angle: Number(game.ship.angle.toFixed(3)),
        vx: Number(game.ship.vx.toFixed(1)),
        vy: Number(game.ship.vy.toFixed(1)),
        speed: Number(Math.hypot(game.ship.vx, game.ship.vy).toFixed(1)),
        protection: Number(game.ship.protection.toFixed(3)),
        stun: Number(game.ship.stun.toFixed(3)),
        boostCooldown: Number(game.ship.boostCooldown.toFixed(3)),
        boostTimer: Number(game.ship.boostTimer.toFixed(3)),
        thrusting: game.ship.thrusting,
        braking: game.ship.braking,
      },
      rings: game.rings.map((r) => ({
        radius: r.radius,
        alive: r.segments.filter((s) => s.hp > 0).length,
        cracked: r.segments.filter((s) => s.hp === 1).length,
        rebuild: r.rebuild,
        warning: Number(r.warning.toFixed(3)),
      })),
      cannon: {
        mode: game.threats.cannon.mode,
        angle: Number(game.threats.cannon.angle.toFixed(3)),
        elapsed: Number(game.threats.cannon.elapsed.toFixed(3)),
        pattern: game.threats.cannon.pattern,
        burstRemaining: game.threats.cannon.burstRemaining,
      },
      phase: {
        mode: game.threats.phase.mode,
        angle: Number(game.threats.phase.angle.toFixed(3)),
        elapsed: Number(game.threats.phase.elapsed.toFixed(3)),
        charge: Number(game.threats.phase.charge.toFixed(3)),
      },
      counts: {
        playerProjectiles: game.shots.length,
        bolts: game.shots.filter((s) => !s.ricochet).length,
        ricochets: game.shots.filter((s) => s.ricochet).length,
        sparks: game.threats.sparks.length,
        pursuingSparks: game.threats.sparks.filter((s) => s.mode === 'pursuing').length,
        orbs: game.threats.orbs.length,
        blobs: game.threats.blobs.length,
      },
      loop: ctrl.getLoopState(),
      canvas: {
        width: canvas.width,
        height: canvas.height,
        cssWidth: Math.round(canvas.getBoundingClientRect().width),
        cssHeight: Math.round(canvas.getBoundingClientRect().height),
        dpr: Math.min(window.devicePixelRatio || 1, CONFIG.limits.maxDpr),
      },
      recentEvents: [...recentEvents],
    };
  };

  Object.assign(window, {
    __starCastleQA: {
      stepSim,
      restoreState,
      jumpTo,
      getTelemetry,
      setPaused: ctrl.setPaused,
      drawNow: ctrl.drawNow,
    },
  });
}

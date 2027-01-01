(function (global) {
  'use strict';

  const TD = (global.TempleDash = global.TempleDash || {});

  const LANE_WIDTH = 2.45;
  const TRACK_WIDTH = LANE_WIDTH * 3 + 0.9;
  const CHUNK_LEN = 12;
  const CHECKPOINT_INTERVAL = 200;

  const BIOMES = [
    {
      name: 'SUNLIT JUNGLE RUINS',
      startDist: 0,
      night: 0.0,
      skyTop: [0.12, 0.44, 0.72],
      skyMid: [0.46, 0.72, 0.68],
      skyHorizon: [1.0, 0.78, 0.44],
      sunColor: [1.0, 0.9, 0.56],
      sunDir: [0.35, 0.64, -0.68],
      skyAmbient: [0.58, 0.62, 0.58],
      groundAmbient: [0.34, 0.26, 0.16],
      fog: [0.88, 0.72, 0.48],
      fogDensity: 0.0102,
      floorTint: [1.0, 0.95, 0.84],
      stoneTint: [0.98, 0.9, 0.76],
      leafColor: [0.22, 0.58, 0.22]
    },
    {
      name: 'AMBER CANYON SUNSET',
      startDist: 380,
      night: 0.25,
      skyTop: [0.2, 0.12, 0.36],
      skyMid: [0.78, 0.32, 0.24],
      skyHorizon: [1.0, 0.62, 0.24],
      sunColor: [1.0, 0.62, 0.28],
      sunDir: [0.42, 0.4, -0.82],
      skyAmbient: [0.64, 0.4, 0.32],
      groundAmbient: [0.32, 0.16, 0.1],
      fog: [0.82, 0.44, 0.24],
      fogDensity: 0.0112,
      floorTint: [1.0, 0.78, 0.62],
      stoneTint: [0.94, 0.66, 0.5],
      leafColor: [0.32, 0.4, 0.15]
    },
    {
      name: 'MOONLIT IDOL TEMPLE',
      startDist: 860,
      night: 1.0,
      skyTop: [0.04, 0.08, 0.22],
      skyMid: [0.09, 0.22, 0.4],
      skyHorizon: [0.22, 0.5, 0.56],
      sunColor: [0.65, 0.92, 1.0],
      sunDir: [-0.28, 0.72, -0.64],
      skyAmbient: [0.38, 0.52, 0.66],
      groundAmbient: [0.16, 0.2, 0.24],
      fog: [0.14, 0.3, 0.38],
      fogDensity: 0.0128,
      floorTint: [0.78, 0.88, 0.96],
      stoneTint: [0.68, 0.78, 0.88],
      leafColor: [0.12, 0.38, 0.32]
    }
  ];

  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerp3(out, a, b, t) {
    out[0] = lerp(a[0], b[0], t);
    out[1] = lerp(a[1], b[1], t);
    out[2] = lerp(a[2], b[2], t);
    return out;
  }

  class World {
    constructor() {
      this.LANE_WIDTH = LANE_WIDTH;
      this.TRACK_WIDTH = TRACK_WIDTH;
      this.CHUNK_LEN = CHUNK_LEN;
      this.CHECKPOINT_INTERVAL = CHECKPOINT_INTERVAL;
      this.chunks = [];
      this.obstacles = [];
      this.coins = [];
      this.powerups = [];
      this.particles = [];
      this.motes = [];
      this.nextChunkZ = 18;
      this.chunkCount = 0;
      this.nextCheckpointDist = CHECKPOINT_INTERVAL;
      this.currentBiomeIdx = 0;
      this.env = {
        night: 0,
        skyTop: BIOMES[0].skyTop.slice(),
        skyMid: BIOMES[0].skyMid.slice(),
        skyHorizon: BIOMES[0].skyHorizon.slice(),
        sunColor: BIOMES[0].sunColor.slice(),
        sunDir: BIOMES[0].sunDir.slice(),
        skyAmbient: BIOMES[0].skyAmbient.slice(),
        groundAmbient: BIOMES[0].groundAmbient.slice(),
        fog: BIOMES[0].fog.slice(),
        fogDensity: BIOMES[0].fogDensity,
        floorTint: BIOMES[0].floorTint.slice(),
        stoneTint: BIOMES[0].stoneTint.slice(),
        leafColor: BIOMES[0].leafColor.slice(),
        torchPos: [0, 2.2, 0],
        torchColor: [1.15, 0.68, 0.25]
      };
      this.initMotes();
      this.reset();
    }

    initMotes() {
      this.motes.length = 0;
      for (let i = 0; i < 34; i++) {
        this.motes.push({
          x: (Math.random() - 0.5) * 18,
          y: 0.8 + Math.random() * 6.5,
          z: -Math.random() * 64 + 6,
          phase: Math.random() * Math.PI * 2,
          size: 0.14 + Math.random() * 0.22
        });
      }
    }

    reset(startDist) {
      const baseDist = Number(startDist) || 0;
      this.chunks.length = 0;
      this.obstacles.length = 0;
      this.coins.length = 0;
      this.powerups.length = 0;
      this.particles.length = 0;
      this.nextChunkZ = 20;
      this.chunkCount = 0;
      this.nextCheckpointDist = (Math.floor(baseDist / CHECKPOINT_INTERVAL) + 1) * CHECKPOINT_INTERVAL;

      let targetIdx = 0;
      for (let i = BIOMES.length - 1; i >= 0; i--) {
        if (baseDist >= BIOMES[i].startDist) {
          targetIdx = i;
          break;
        }
      }
      this.currentBiomeIdx = targetIdx;
      const b = BIOMES[targetIdx];
      this.env.skyTop = b.skyTop.slice();
      this.env.skyMid = b.skyMid.slice();
      this.env.skyHorizon = b.skyHorizon.slice();
      this.env.sunColor = b.sunColor.slice();
      this.env.sunDir = b.sunDir.slice();
      this.env.skyAmbient = b.skyAmbient.slice();
      this.env.groundAmbient = b.groundAmbient.slice();
      this.env.fog = b.fog.slice();
      this.env.fogDensity = b.fogDensity;
      this.env.floorTint = b.floorTint.slice();
      this.env.stoneTint = b.stoneTint.slice();
      this.env.leafColor = b.leafColor.slice();
      this.env.night = b.night;

      for (let i = 0; i < 12; i++) {
        this.spawnChunk(i < 5, baseDist);
      }
    }

    spawnChunk(forceSafe, currentDist) {
      const zCenter = this.nextChunkZ - CHUNK_LEN * 0.5;
      this.nextChunkZ -= CHUNK_LEN;
      this.chunkCount++;

      const chunkArrivalDist = (Number(currentDist) || 0) + Math.max(0, -zCenter) * 0.55;
      let isCheckpoint = false;
      let checkpointNum = 0;
      let checkpointDist = 0;
      if (!forceSafe && chunkArrivalDist >= this.nextCheckpointDist) {
        isCheckpoint = true;
        checkpointNum = Math.round(this.nextCheckpointDist / CHECKPOINT_INTERVAL);
        checkpointDist = this.nextCheckpointDist;
        this.nextCheckpointDist += CHECKPOINT_INTERVAL;
      }

      const lastChunk = this.chunks[this.chunks.length - 1];
      const canGap = !forceSafe && !isCheckpoint && this.chunkCount > 8 && lastChunk && !lastChunk.isGap && Math.random() < 0.14;

      const chunk = {
        z: zCenter,
        len: CHUNK_LEN,
        isGap: canGap,
        isCheckpoint,
        checkpointNum,
        checkpointDist,
        checkpointReached: false,
        hasArch: !isCheckpoint && this.chunkCount % 4 === 0,
        hasBrazier: !isCheckpoint && this.chunkCount % 2 === 0,
        trees: [],
        pillars: [],
        bushes: []
      };

      for (let s = -1; s <= 1; s += 2) {
        if (!canGap && Math.random() < 0.9) {
          chunk.trees.push({
            x: s * (TRACK_WIDTH * 0.5 + 2.5 + Math.random() * 3.0),
            z: zCenter + (Math.random() - 0.5) * 6,
            h: 4.8 + Math.random() * 2.4,
            scale: 0.92 + Math.random() * 0.48,
            lean: s * (0.09 + Math.random() * 0.1),
            rotY: Math.random() * Math.PI * 2
          });
        }
        if (!canGap) {
          for (let b = 0; b < 2; b++) {
            chunk.bushes.push({
              x: s * (TRACK_WIDTH * 0.5 + 1.35 + Math.random() * 3.6),
              z: zCenter + (Math.random() - 0.5) * 9,
              scale: 0.75 + Math.random() * 0.7,
              rotY: Math.random() * Math.PI * 2
            });
          }
        }
        if (chunk.hasArch || Math.random() < 0.6) {
          chunk.pillars.push({
            x: s * (TRACK_WIDTH * 0.5 + 0.6),
            z: zCenter,
            h: chunk.hasArch ? 6.4 : (3.1 + Math.random() * 1.4),
            broken: !chunk.hasArch && Math.random() < 0.4
          });
        }
      }

      this.chunks.push(chunk);

      if (isCheckpoint) {
        this.spawnCoinLine(0, zCenter, 5);
        return;
      }

      if (canGap) {
        const lane = Math.floor(Math.random() * 3) - 1;
        this.spawnCoinArc(lane, zCenter, 5.2, 2.75);
        return;
      }

      if (forceSafe) {
        if (this.chunkCount === 2 || this.chunkCount === 3) {
          this.spawnCoinLine(0, zCenter, 5);
        }
        return;
      }

      const roll = Math.random();
      const diff = Math.min(1, this.chunkCount / 45);

      if (roll < 0.24) {
        const laneA = Math.floor(Math.random() * 3) - 1;
        this.addObstacle('low', laneA, zCenter);
        this.spawnCoinArc(laneA, zCenter, 3.6, 2.1);
        if (Math.random() < 0.45 + diff * 0.35) {
          const laneB = ((laneA + 2) % 3) - 1;
          this.addObstacle(Math.random() < 0.5 ? 'full' : 'low', laneB, zCenter);
        }
      } else if (roll < 0.46) {
        const laneA = Math.floor(Math.random() * 3) - 1;
        this.addObstacle('high', laneA, zCenter);
        this.spawnCoinLine(laneA, zCenter, 3, 0.55);
        if (Math.random() < 0.5 + diff * 0.3) {
          const laneB = ((laneA + 3) % 3) - 1;
          this.addObstacle('high', laneB, zCenter);
        }
      } else if (roll < 0.7) {
        const openLane = Math.floor(Math.random() * 3) - 1;
        for (let l = -1; l <= 1; l++) {
          if (l !== openLane && Math.random() < 0.72 + diff * 0.25) {
            this.addObstacle('full', l, zCenter);
          }
        }
        this.spawnCoinLine(openLane, zCenter, 5);
      } else if (roll < 0.88) {
        const type = Math.random() < 0.5 ? 'low' : 'high';
        const laneFree = Math.floor(Math.random() * 3) - 1;
        for (let l = -1; l <= 1; l++) {
          if (l !== laneFree) this.addObstacle(type, l, zCenter);
        }
        if (type === 'low') this.spawnCoinArc(laneFree === 0 ? 1 : 0, zCenter, 3.6, 2.2);
        else this.spawnCoinLine(laneFree, zCenter, 4);
      } else {
        const first = Math.random() < 0.5 ? -1 : 1;
        this.addObstacle('full', first, zCenter + 2.8);
        this.addObstacle('low', 0, zCenter - 2.6);
        this.spawnCoinLine(-first, zCenter + 2.8, 3);
      }

      if (this.chunkCount > 5 && Math.random() < 0.16) {
        const puLane = Math.floor(Math.random() * 3) - 1;
        const puZ = zCenter - 3.6;
        const blocked = this.obstacles.some(o => o.lane === puLane && Math.abs(o.z - puZ) < 2.2);
        if (!blocked) {
          const types = ['magnet', 'shield', 'boost'];
          this.powerups.push({
            type: types[Math.floor(Math.random() * types.length)],
            lane: puLane,
            x: puLane * LANE_WIDTH,
            y: 1.38,
            z: puZ,
            collected: false,
            phase: Math.random() * Math.PI * 2
          });
        }
      }
    }

    addObstacle(type, lane, z) {
      this.obstacles.push({
        type, lane,
        x: lane * LANE_WIDTH,
        z,
        hit: false,
        smashed: false,
        vy: 0, vx: 0, rot: 0
      });
    }

    spawnCoinLine(lane, zCenter, count, yOverride) {
      const y = yOverride || 1.05;
      const spacing = 1.65;
      const start = zCenter + ((count - 1) * spacing) * 0.5;
      for (let i = 0; i < count; i++) {
        this.coins.push({
          lane, x: lane * LANE_WIDTH, y,
          z: start - i * spacing,
          collected: false, phase: i * 0.45
        });
      }
    }

    spawnCoinArc(lane, zCenter, span, peakY) {
      const count = 5;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const z = zCenter + span * (0.5 - t);
        const arc = Math.sin(t * Math.PI);
        this.coins.push({
          lane, x: lane * LANE_WIDTH,
          y: 1.0 + arc * peakY,
          z, collected: false, phase: i * 0.5
        });
      }
    }

    emitParticles(x, y, z, count, color, speed, spread, life) {
      for (let i = 0; i < count; i++) {
        if (this.particles.length > 200) this.particles.shift();
        this.particles.push({
          x, y, z,
          vx: (Math.random() - 0.5) * spread,
          vy: (Math.random() * 0.8 + 0.2) * speed,
          vz: (Math.random() - 0.5) * spread,
          life: life * (0.65 + Math.random() * 0.55),
          maxLife: life,
          size: 0.16 + Math.random() * 0.26,
          color
        });
      }
    }

    update(dt, advanceZ, distMeters, time, onBiomeChange, onCheckpoint) {
      this.nextChunkZ += advanceZ;

      for (let i = this.chunks.length - 1; i >= 0; i--) {
        const ch = this.chunks[i];
        ch.z += advanceZ;
        for (let t = 0; t < ch.trees.length; t++) ch.trees[t].z += advanceZ;
        for (let p = 0; p < ch.pillars.length; p++) ch.pillars[p].z += advanceZ;
        for (let b = 0; b < ch.bushes.length; b++) ch.bushes[b].z += advanceZ;
        if (ch.isCheckpoint && !ch.checkpointReached && ch.z >= 0) {
          ch.checkpointReached = true;
          if (onCheckpoint) onCheckpoint(ch.checkpointNum, ch.checkpointDist);
        }
        if (ch.z > 28) this.chunks.splice(i, 1);
      }

      while (this.nextChunkZ > -136) {
        this.spawnChunk(false, distMeters);
      }

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const o = this.obstacles[i];
        o.z += advanceZ;
        if (o.smashed) {
          o.x += o.vx * dt;
          o.y = (o.y || 0) + o.vy * dt;
          o.vy -= 26 * dt;
          o.rot += 8 * dt;
        }
        if (o.z > 20 || (o.smashed && o.y < -12)) this.obstacles.splice(i, 1);
      }

      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        c.z += advanceZ;
        if (c.collected || c.z > 16) this.coins.splice(i, 1);
      }

      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const p = this.powerups[i];
        p.z += advanceZ;
        if (p.collected || p.z > 16) this.powerups.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt + advanceZ * 0.55;
        pt.vy -= 6.5 * dt;
      }

      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        m.z += advanceZ * 0.65;
        m.x += Math.sin(time * 0.9 + m.phase) * dt * 0.4;
        m.y += Math.cos(time * 1.1 + m.phase) * dt * 0.25;
        if (m.z > 10) {
          m.z = -58 - Math.random() * 14;
          m.x = (Math.random() - 0.5) * 18;
          m.y = 0.8 + Math.random() * 6.5;
        }
      }

      let targetIdx = 0;
      for (let i = BIOMES.length - 1; i >= 0; i--) {
        if (distMeters >= BIOMES[i].startDist) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx !== this.currentBiomeIdx) {
        this.currentBiomeIdx = targetIdx;
        if (onBiomeChange) onBiomeChange(BIOMES[targetIdx].name);
      }
      const b = BIOMES[this.currentBiomeIdx];
      const blend = Math.min(1, dt * 0.6);
      lerp3(this.env.skyTop, this.env.skyTop, b.skyTop, blend);
      lerp3(this.env.skyMid, this.env.skyMid, b.skyMid, blend);
      lerp3(this.env.skyHorizon, this.env.skyHorizon, b.skyHorizon, blend);
      lerp3(this.env.sunColor, this.env.sunColor, b.sunColor, blend);
      lerp3(this.env.sunDir, this.env.sunDir, b.sunDir, blend);
      lerp3(this.env.skyAmbient, this.env.skyAmbient, b.skyAmbient, blend);
      lerp3(this.env.groundAmbient, this.env.groundAmbient, b.groundAmbient, blend);
      lerp3(this.env.fog, this.env.fog, b.fog, blend);
      lerp3(this.env.floorTint, this.env.floorTint, b.floorTint, blend);
      lerp3(this.env.stoneTint, this.env.stoneTint, b.stoneTint, blend);
      lerp3(this.env.leafColor, this.env.leafColor, b.leafColor, blend);
      this.env.fogDensity = lerp(this.env.fogDensity, b.fogDensity, blend);
      this.env.night = lerp(this.env.night, b.night, blend);

      const flicker = 0.88 + Math.sin(time * 13) * 0.1 + Math.sin(time * 27) * 0.07;
      this.env.torchColor[0] = 1.15 * flicker;
      this.env.torchColor[1] = 0.65 * flicker;
      this.env.torchColor[2] = 0.22 * flicker;
    }

    isOverGap(z) {
      for (let i = 0; i < this.chunks.length; i++) {
        const ch = this.chunks[i];
        if (ch.isGap && Math.abs(z - ch.z) < ch.len * 0.42) return true;
      }
      return false;
    }

    render(eng, time) {
      const fTint = this.env.floorTint;
      const sTint = this.env.stoneTint;
      const lCol = this.env.leafColor;
      const nightGlow = this.env.night > 0.5 ? [0.25, 0.92, 1.0] : [1.0, 0.72, 0.22];

      for (let i = 0; i < this.chunks.length; i++) {
        const ch = this.chunks[i];
        if (ch.z > 24 || ch.z < -138) continue;

        if (!ch.isGap) {
          eng.drawMesh(
            'box', 'floor',
            0, -0.55, ch.z,
            0, 0, 0,
            TRACK_WIDTH, 1.1, ch.len + 0.05,
            { color: [fTint[0], fTint[1], fTint[2], 1], uvScale: [1, 2], spec: 22 }
          );
          eng.drawMesh(
            'box', 'stone',
            0, -3.1, ch.z,
            0, 0, 0,
            TRACK_WIDTH - 0.3, 4.2, ch.len + 0.05,
            { color: [sTint[0] * 0.65, sTint[1] * 0.65, sTint[2] * 0.65, 1], uvScale: [2, 1.5] }
          );
          for (let side = -1; side <= 1; side += 2) {
            const cx = side * (TRACK_WIDTH * 0.5 + 0.28);
            eng.drawMesh(
              'box', 'stone',
              cx, 0.28, ch.z,
              0, 0, 0,
              0.6, 0.88, ch.len + 0.05,
              { color: [sTint[0] * 0.95, sTint[1] * 0.92, sTint[2] * 0.86, 1], uvScale: [1, 2] }
            );
            eng.drawMesh(
              'box', 'white',
              side * (TRACK_WIDTH * 0.5 - 0.02), 0.72, ch.z,
              0, 0, 0,
              0.12, 0.06, ch.len + 0.05,
              { color: [0.95, 0.76, 0.28, 1], emissive: [0.22, 0.14, 0.02] }
            );
          }

          for (let side = -1; side <= 1; side += 2) {
            eng.drawMesh(
              'box', 'grass',
              side * (TRACK_WIDTH * 0.5 + 18.0), -2.4, ch.z,
              0, 0, 0,
              35.0, 2.2, ch.len + 0.08,
              { color: [lCol[0] * 2.2, lCol[1] * 1.9, lCol[2] * 1.6, 1], uvScale: [6, 2], spec: 6 }
            );
          }
        } else {
          const pulse = 0.55 + Math.sin(time * 3.5 + ch.z) * 0.15;
          eng.drawMesh(
            'plane', 'glow',
            0, -4.6, ch.z,
            0, 0, 0,
            TRACK_WIDTH * 2.2, 1, ch.len * 1.15,
            { color: [nightGlow[0], nightGlow[1], nightGlow[2], pulse], unlit: true, additive: true, noDepthWrite: true }
          );
          for (let edge = -1; edge <= 1; edge += 2) {
            eng.drawMesh(
              'box', 'stone',
              0, -0.65, ch.z + edge * (ch.len * 0.44),
              0, 0, 0,
              TRACK_WIDTH + 0.55, 0.95, 1.3,
              { color: [sTint[0] * 0.78, sTint[1] * 0.68, sTint[2] * 0.56, 1] }
            );
            eng.drawMesh(
              'box', 'white',
              0, -0.1, ch.z + edge * (ch.len * 0.39),
              0, 0, 0,
              TRACK_WIDTH - 0.1, 0.14, 0.2,
              { color: [nightGlow[0], nightGlow[1], nightGlow[2], 1], emissive: [nightGlow[0] * 0.7, nightGlow[1] * 0.5, nightGlow[2] * 0.3], unlit: true }
            );
          }
        }

        for (let p = 0; p < ch.pillars.length; p++) {
          const pil = ch.pillars[p];
          eng.drawMesh(
            'box', 'stone',
            pil.x, 0.42, pil.z,
            0, 0, 0,
            1.55, 0.84, 1.55,
            { color: [sTint[0] * 0.9, sTint[1] * 0.88, sTint[2] * 0.82, 1] }
          );
          eng.drawMesh(
            'box', 'stone',
            pil.x, pil.h * 0.5, pil.z,
            0, 0, pil.broken ? (pil.x > 0 ? 0.05 : -0.05) : 0,
            1.12, pil.h, 1.12,
            { color: [sTint[0], sTint[1], sTint[2], 1], uvScale: [1, 2] }
          );
          eng.drawMesh(
            'box', 'stone',
            pil.x, pil.h + 0.22, pil.z,
            0, 0, 0,
            1.6, 0.48, 1.6,
            { color: [sTint[0] * 1.06, sTint[1] * 1.02, sTint[2] * 0.9, 1] }
          );

          if (ch.hasBrazier && !ch.hasArch) {
            const by = pil.h + 0.7;
            const fl = 0.86 + Math.sin(time * 16 + pil.z) * 0.18;
            eng.drawMesh(
              'taper', 'white',
              pil.x, by - 0.15, pil.z,
              Math.PI, 0, 0,
              0.92, 0.45, 0.92,
              { color: [0.22, 0.17, 0.14, 1], spec: 48 }
            );
            eng.drawMesh(
              'sphere', 'glow',
              pil.x, by + 0.35, pil.z,
              0, 0, 0,
              1.65 * fl, 1.95 * fl, 1.65 * fl,
              { color: [1, 0.55, 0.12, 0.34], emissive: [1.0, 0.46, 0.06], unlit: true, additive: true, noDepthWrite: true }
            );
            eng.drawMesh(
              'cone', 'glow',
              pil.x, by + 0.32, pil.z,
              0, time * 4, Math.sin(time * 14 + pil.z) * 0.1,
              0.72 * fl, 1.05 * fl, 0.72 * fl,
              { color: [1, 0.68, 0.16, 0.95], emissive: [1.0, 0.55, 0.1], unlit: true, additive: true, noDepthWrite: true }
            );
            eng.drawMesh(
              'sphere', 'glow',
              pil.x, by + 0.25, pil.z,
              0, 0, 0,
              0.42 * fl, 0.58 * fl, 0.42 * fl,
              { color: [1, 0.96, 0.7, 1], emissive: [1, 0.9, 0.5], unlit: true, additive: true, noDepthWrite: true }
            );
          }
        }

        if (ch.isCheckpoint) {
          const reached = ch.checkpointReached;
          const beamCol = reached ? [0.25, 1.0, 0.65] : [0.2, 0.92, 1.0];
          const goldCol = [1.0, 0.84, 0.25];
          const pulse = 0.82 + Math.sin(time * 5.2 + ch.checkpointNum) * 0.18;

          // Glowing threshold strip across the floor
          eng.drawMesh(
            'box', 'white',
            0, 0.04, ch.z,
            0, 0, 0,
            TRACK_WIDTH - 0.1, 0.09, 0.95,
            { color: [beamCol[0], beamCol[1], beamCol[2], 1], emissive: [beamCol[0] * 0.85, beamCol[1] * 0.85, beamCol[2] * 0.85], unlit: true }
          );
          eng.drawMesh(
            'box', 'white',
            0, 0.06, ch.z,
            0, 0, 0,
            TRACK_WIDTH - 0.1, 0.08, 0.28,
            { color: [goldCol[0], goldCol[1], goldCol[2], 1], emissive: [0.95, 0.72, 0.18], unlit: true }
          );

          // Twin Checkpoint Gate pillars & vertical energy beacons
          for (let s = -1; s <= 1; s += 2) {
            const gx = s * (TRACK_WIDTH * 0.5 + 0.55);
            eng.drawMesh(
              'box', 'stone',
              gx, 3.3, ch.z,
              0, 0, 0,
              1.18, 6.6, 1.18,
              { color: [0.92, 0.96, 0.9, 1], uvScale: [1, 2.2] }
            );
            eng.drawMesh(
              'box', 'white',
              gx - s * 0.55, 3.2, ch.z,
              0, 0, 0,
              0.22, 5.9, 0.44,
              { color: [beamCol[0], beamCol[1], beamCol[2], 1], emissive: beamCol, unlit: true }
            );
            eng.drawMesh(
              'box', 'glow',
              gx, 6.9, ch.z,
              0, 0, 0,
              0.68 * pulse, 10.5, 0.68 * pulse,
              { color: [beamCol[0], beamCol[1], beamCol[2], 0.22], emissive: beamCol, unlit: true, additive: true, noDepthWrite: true }
            );
            eng.drawMesh(
              'sphere', 'glow',
              gx, 7.1, ch.z,
              0, 0, 0,
              0.78 * pulse, 0.78 * pulse, 0.78 * pulse,
              { color: [beamCol[0], beamCol[1], beamCol[2], 0.95], emissive: beamCol, unlit: true }
            );
            // Fluttering checkpoint banner
            const wave = Math.sin(time * 4.5 + ch.checkpointNum + s) * 0.14;
            eng.drawMesh(
              'box', 'white',
              s * (TRACK_WIDTH * 0.42), 5.05, ch.z + 0.65 + wave * 0.2,
              wave, 0, 0,
              0.82, 1.65, 0.08,
              { color: [beamCol[0] * 0.85, beamCol[1] * 0.85, beamCol[2] * 0.85, 1], emissive: [beamCol[0] * 0.25, beamCol[1] * 0.25, beamCol[2] * 0.25] }
            );
          }

          // Top crossbeam arch & spinning relic diamond
          eng.drawMesh(
            'box', 'stone',
            0, 6.65, ch.z,
            0, 0, 0,
            TRACK_WIDTH + 3.0, 1.15, 1.4,
            { color: [0.95, 0.98, 0.92, 1], uvScale: [3, 0.7] }
          );
          eng.drawMesh(
            'box', 'white',
            0, 6.08, ch.z + 0.56,
            0, 0, 0,
            TRACK_WIDTH + 0.9, 0.24, 0.24,
            { color: [beamCol[0], beamCol[1], beamCol[2], 1], emissive: beamCol, unlit: true }
          );
          eng.drawMesh(
            'ring', 'white',
            0, 7.85, ch.z,
            0, time * 1.8, 0,
            1.75 * pulse, 1.75 * pulse, 1.75 * pulse,
            { color: [goldCol[0], goldCol[1], goldCol[2], 0.95], emissive: [0.9, 0.68, 0.15], unlit: true, doubleSide: true }
          );
          eng.drawMesh(
            'box', 'white',
            0, 7.85 + Math.sin(time * 3.8) * 0.14, ch.z,
            0.78, time * 2.6, 0.78,
            0.76, 0.76, 0.76,
            { color: [beamCol[0], beamCol[1], beamCol[2], 1], emissive: beamCol, unlit: true }
          );
        }

        if (ch.hasArch) {
          eng.drawMesh(
            'box', 'stone',
            0, 6.55, ch.z,
            0, 0, 0,
            TRACK_WIDTH + 3.2, 1.35, 1.6,
            { color: [sTint[0] * 0.98, sTint[1] * 0.94, sTint[2] * 0.86, 1], uvScale: [3, 0.8] }
          );
          eng.drawMesh(
            'box', 'stone',
            0, 7.55, ch.z,
            0, 0, 0,
            TRACK_WIDTH * 0.6, 0.8, 1.32,
            { color: [sTint[0] * 1.06, sTint[1] * 0.98, sTint[2] * 0.84, 1] }
          );
          eng.drawMesh(
            'coin', 'coin',
            0, 6.72, ch.z + 0.82,
            Math.PI * 0.5, 0, 0,
            1.15, 0.22, 1.15,
            { color: [1, 0.92, 0.65, 1], emissive: [0.5, 0.34, 0.04], spec: 64 }
          );
          for (let s = -1; s <= 1; s += 2) {
            eng.drawMesh(
              'sphere', 'glow',
              s * (TRACK_WIDTH * 0.48), 6.55, ch.z + 0.85,
              0, 0, 0,
              0.42, 0.42, 0.42,
              { color: [nightGlow[0], nightGlow[1], nightGlow[2], 1], emissive: nightGlow, unlit: true }
            );
            const wave = Math.sin(time * 3.8 + ch.z + s) * 0.14;
            eng.drawMesh(
              'box', 'white',
              s * (TRACK_WIDTH * 0.43), 5.2, ch.z + 0.65 + wave * 0.25,
              wave, 0, 0,
              0.72, 1.55, 0.08,
              { color: [0.78, 0.15, 0.12, 1] }
            );
            eng.drawMesh(
              'box', 'white',
              s * (TRACK_WIDTH * 0.43), 4.5, ch.z + 0.66 + wave * 0.35,
              wave, 0, 0,
              0.74, 0.18, 0.09,
              { color: [0.98, 0.8, 0.28, 1] }
            );
          }
          for (let v = -2; v <= 2; v++) {
            if (v === 0) continue;
            const vh = 0.8 + ((Math.abs(v) * 7) % 3) * 0.35;
            const sway = Math.sin(time * 2.4 + v + ch.z) * 0.08;
            eng.drawMesh(
              'box', 'white',
              v * 1.45, 5.88 - vh * 0.5, ch.z + 0.5,
              0, 0, sway,
              0.14, vh, 0.14,
              { color: [lCol[0] * 0.9, lCol[1] * 1.15, lCol[2] * 0.8, 1] }
            );
          }
        }

        const baseGroundY = -1.3;
        for (let t = 0; t < ch.trees.length; t++) {
          const tr = ch.trees[t];
          const topX = tr.x + Math.sin(tr.lean) * (tr.h * 0.95);
          const topY = baseGroundY + tr.h;
          eng.drawMesh(
            'taper', 'bark',
            tr.x + Math.sin(tr.lean) * (tr.h * 0.45), baseGroundY + tr.h * 0.5, tr.z,
            0, 0, -tr.lean,
            0.78 * tr.scale, tr.h + 0.7, 0.78 * tr.scale,
            { color: [0.92, 0.82, 0.72, 1], uvScale: [1, 3] }
          );
          eng.drawShadow(tr.x, baseGroundY, tr.z, 3.0 * tr.scale, 3.0 * tr.scale, 0.58);
          eng.drawMesh('sphere', 'white', topX + 0.22, topY - 0.18, tr.z + 0.18, 0, 0, 0, 0.34, 0.34, 0.34, { color: [0.36, 0.22, 0.1, 1] });
          eng.drawMesh('sphere', 'white', topX - 0.2, topY - 0.2, tr.z - 0.12, 0, 0, 0, 0.32, 0.32, 0.32, { color: [0.32, 0.18, 0.08, 1] });

          const breeze = Math.sin(time * 2.1 + tr.z * 0.3) * 0.06;
          for (let f = 0; f < 6; f++) {
            const ang = tr.rotY + f * (Math.PI * 2 / 6);
            eng.drawMesh(
              'frond', 'leaf',
              topX, topY + 0.05, tr.z,
              0.18 + breeze, ang, 0,
              3.4 * tr.scale, 2.2 * tr.scale, 3.4 * tr.scale,
              { color: [lCol[0] * 2.6, lCol[1] * 2.2, lCol[2] * 2.2, 1], doubleSide: true, alphaCutoff: 0.3 }
            );
          }
        }

        for (let b = 0; b < ch.bushes.length; b++) {
          const bu = ch.bushes[b];
          for (let k = 0; k < 3; k++) {
            eng.drawMesh(
              'frond', 'leaf',
              bu.x, baseGroundY + 0.05, bu.z,
              -0.35, bu.rotY + k * 2.1, 0,
              1.6 * bu.scale, 1.5 * bu.scale, 1.6 * bu.scale,
              { color: [lCol[0] * 2.4, lCol[1] * 2.0, lCol[2] * 1.9, 1], doubleSide: true, alphaCutoff: 0.3 }
            );
          }
        }
      }

      for (let i = 0; i < this.obstacles.length; i++) {
        const o = this.obstacles[i];
        if (o.z > 14 || o.z < -126) continue;
        const oy = o.y || 0;

        if (o.type === 'low') {
          if (!o.smashed) eng.drawShadow(o.x, 0, o.z, 2.4, 1.15, 0.85);
          eng.drawMesh(
            'box', 'hazard',
            o.x, oy + 0.62, o.z,
            o.rot, o.rot * 0.4, 0,
            2.08, 1.16, 0.64,
            { color: [1, 0.94, 0.82, 1], uvScale: [2, 1], spec: 36 }
          );
          eng.drawMesh(
            'box', 'white',
            o.x, oy + 1.24, o.z,
            o.rot, 0, 0,
            2.18, 0.14, 0.72,
            { color: [1.0, 0.82, 0.24, 1], emissive: [0.35, 0.2, 0.02], spec: 64 }
          );
          for (let s = -1; s <= 1; s += 2) {
            eng.drawMesh(
              'box', 'stone',
              o.x + s * 1.08, oy + 0.66, o.z,
              o.rot, 0, 0,
              0.28, 1.38, 0.78,
              { color: [0.95, 0.76, 0.36, 1] }
            );
          }
        } else if (o.type === 'high') {
          if (!o.smashed) eng.drawShadow(o.x, 0, o.z, 2.35, 1.05, 0.65);
          if (!o.smashed) {
            for (let s = -1; s <= 1; s += 2) {
              eng.drawMesh(
                'box', 'stone',
                o.x + s * 1.06, 1.6, o.z,
                0, 0, 0,
                0.32, 3.2, 0.42,
                { color: [sTint[0] * 0.88, sTint[1] * 0.84, sTint[2] * 0.76, 1] }
              );
            }
          }
          eng.drawMesh(
            'box', 'hazard',
            o.x, oy + 2.18, o.z,
            o.rot * 0.5, 0, o.rot,
            2.32, 1.48, 0.68,
            { color: [1, 0.86, 0.72, 1], uvScale: [2, 1], spec: 36 }
          );
          eng.drawMesh(
            'box', 'white',
            o.x, oy + 1.4, o.z + 0.3,
            0, 0, 0,
            2.12, 0.16, 0.16,
            { color: [1, 0.76, 0.16, 1], emissive: [0.85, 0.42, 0.05], unlit: true }
          );
        } else {
          if (!o.smashed) eng.drawShadow(o.x, 0, o.z, 2.45, 1.65, 0.92);
          eng.drawMesh(
            'box', 'stone',
            o.x, oy + 1.72, o.z,
            o.rot, o.rot * 0.5, o.rot * 0.3,
            2.1, 3.44, 1.18,
            { color: [0.98, 0.82, 0.66, 1], uvScale: [1, 2] }
          );
          eng.drawMesh(
            'box', 'hazard',
            o.x, oy + 1.62, o.z + 0.61,
            o.rot, 0, 0,
            1.68, 1.18, 0.1,
            { color: [1, 0.88, 0.74, 1], spec: 48 }
          );
          for (let s = -1; s <= 1; s += 2) {
            eng.drawMesh(
              'sphere', 'glow',
              o.x + s * 0.38, oy + 2.55, o.z + 0.6,
              0, 0, 0,
              0.24, 0.18, 0.12,
              { color: [1, 0.32, 0.12, 1], emissive: [1, 0.28, 0.08], unlit: true }
            );
          }
          eng.drawMesh(
            'box', 'white',
            o.x, oy + 3.5, o.z,
            o.rot, 0, 0,
            2.32, 0.34, 1.38,
            { color: [0.92, 0.7, 0.28, 1], spec: 48 }
          );
        }
      }

      for (let i = 0; i < this.coins.length; i++) {
        const c = this.coins[i];
        if (c.collected || c.z > 12 || c.z < -118) continue;
        const bob = Math.sin(time * 4.5 + c.phase) * 0.12;
        const spin = time * 4.4 + c.phase;
        eng.drawShadow(c.x, 0, c.z, 0.78, 0.78, 0.56);
        eng.drawMesh(
          'coin', 'coin',
          c.x, c.y + bob, c.z,
          Math.PI * 0.5, spin, 0,
          0.78, 0.15, 0.78,
          { color: [1, 0.97, 0.82, 1], emissive: [0.38, 0.26, 0.02], spec: 72 }
        );
      }

      for (let i = 0; i < this.powerups.length; i++) {
        const p = this.powerups[i];
        if (p.collected || p.z > 12 || p.z < -118) continue;
        const bob = Math.sin(time * 3.8 + p.phase) * 0.18;
        const col = p.type === 'magnet' ? [0.28, 0.84, 1]
          : p.type === 'shield' ? [0.26, 0.98, 0.66]
          : [1, 0.78, 0.18];
        eng.drawShadow(p.x, 0, p.z, 1.3, 1.3, 0.65);
        eng.drawMesh(
          'sphere', 'glow',
          p.x, p.y + bob, p.z,
          0, 0, 0,
          1.65, 1.65, 1.65,
          { color: [col[0], col[1], col[2], 0.45], emissive: col, unlit: true, additive: true, noDepthWrite: true }
        );
        eng.drawMesh(
          'ring', 'white',
          p.x, p.y + bob, p.z,
          time * 2.4, time * 1.5, 0,
          1.25, 1.25, 1.25,
          { color: [col[0], col[1], col[2], 0.95], emissive: col, unlit: true, doubleSide: true }
        );
        eng.drawMesh(
          'ring', 'white',
          p.x, p.y + bob, p.z,
          -time * 1.8, Math.PI * 0.5, time * 2.2,
          1.05, 1.05, 1.05,
          { color: [1, 1, 1, 0.9], emissive: col, unlit: true, doubleSide: true }
        );
        eng.drawMesh(
          'box', 'white',
          p.x, p.y + bob, p.z,
          time * 2.2, time * 3.0, 0.65,
          0.56, 0.56, 0.56,
          { color: [col[0], col[1], col[2], 1], emissive: [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7], spec: 72 }
        );
      }

      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        const a = (0.35 + Math.sin(time * 2.6 + m.phase) * 0.25);
        eng.drawMesh(
          'quad', 'glow',
          m.x, m.y, m.z,
          0, 0, 0,
          m.size, m.size, 1,
          { color: [nightGlow[0], nightGlow[1], nightGlow[2], a], unlit: true, additive: true, noDepthWrite: true, doubleSide: true }
        );
      }

      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        const alpha = Math.max(0, pt.life / pt.maxLife);
        const s = pt.size * (0.6 + alpha * 0.75);
        eng.drawMesh(
          'quad', 'glow',
          pt.x, pt.y, pt.z,
          0, 0, 0,
          s, s, 1,
          { color: [pt.color[0], pt.color[1], pt.color[2], alpha], unlit: true, additive: true, noDepthWrite: true, doubleSide: true }
        );
      }
    }
  }

  TD.World = World;
  TD.BIOMES = BIOMES;
  TD.CHECKPOINT_INTERVAL = CHECKPOINT_INTERVAL;
})(window);

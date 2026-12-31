(function (global) {
  'use strict';

  const TD = (global.TempleDash = global.TempleDash || {});

  // Minimal high-speed 4x4 matrix helpers (column-major Float32Array)
  const Mat4 = {
    create() {
      const m = new Float32Array(16);
      m[0] = m[5] = m[10] = m[15] = 1;
      return m;
    },
    perspective(out, fovy, aspect, near, far) {
      const f = 1.0 / Math.tan(fovy * 0.5);
      const nf = 1 / (near - far);
      out.fill(0);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) * nf;
      out[11] = -1;
      out[14] = 2 * far * near * nf;
      return out;
    },
    lookAt(out, ex, ey, ez, cx, cy, cz, ux, uy, uz) {
      let zx = ex - cx, zy = ey - cy, zz = ez - cz;
      let len = Math.hypot(zx, zy, zz) || 1;
      zx /= len; zy /= len; zz /= len;

      let xx = uy * zz - uz * zy;
      let xy = uz * zx - ux * zz;
      let xz = ux * zy - uy * zx;
      len = Math.hypot(xx, xy, xz) || 1;
      xx /= len; xy /= len; xz /= len;

      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;

      out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
      out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
      out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
      out[12] = -(xx * ex + xy * ey + xz * ez);
      out[13] = -(yx * ex + yy * ey + yz * ez);
      out[14] = -(zx * ex + zy * ey + zz * ez);
      out[15] = 1;
      return out;
    },
    fromTRS(out, px, py, pz, rx, ry, rz, sx, sy, sz) {
      const cx = Math.cos(rx), sinx = Math.sin(rx);
      const cy = Math.cos(ry), siny = Math.sin(ry);
      const cz = Math.cos(rz), sinz = Math.sin(rz);

      const m00 = cy * cz + siny * sinx * sinz;
      const m01 = cx * sinz;
      const m02 = -siny * cz + cy * sinx * sinz;

      const m10 = -cy * sinz + siny * sinx * cz;
      const m11 = cx * cz;
      const m12 = siny * sinz + cy * sinx * cz;

      const m20 = siny * cx;
      const m21 = -sinx;
      const m22 = cy * cx;

      out[0] = m00 * sx; out[1] = m01 * sx; out[2] = m02 * sx; out[3] = 0;
      out[4] = m10 * sy; out[5] = m11 * sy; out[6] = m12 * sy; out[7] = 0;
      out[8] = m20 * sz; out[9] = m21 * sz; out[10] = m22 * sz; out[11] = 0;
      out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
      return out;
    }
  };

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function linkProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function createBoxGeo() {
    const p = [
      -0.5,-0.5, 0.5,  0.5,-0.5, 0.5,  0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
       0.5,-0.5,-0.5, -0.5,-0.5,-0.5, -0.5, 0.5,-0.5,  0.5, 0.5,-0.5,
      -0.5, 0.5, 0.5,  0.5, 0.5, 0.5,  0.5, 0.5,-0.5, -0.5, 0.5,-0.5,
      -0.5,-0.5,-0.5,  0.5,-0.5,-0.5,  0.5,-0.5, 0.5, -0.5,-0.5, 0.5,
       0.5,-0.5, 0.5,  0.5,-0.5,-0.5,  0.5, 0.5,-0.5,  0.5, 0.5, 0.5,
      -0.5,-0.5,-0.5, -0.5,-0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5,-0.5
    ];
    const n = [
      0,0,1, 0,0,1, 0,0,1, 0,0,1,
      0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
      0,1,0, 0,1,0, 0,1,0, 0,1,0,
      0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0,
      1,0,0, 1,0,0, 1,0,0, 1,0,0,
      -1,0,0, -1,0,0, -1,0,0, -1,0,0
    ];
    const u = [];
    const idx = [];
    for (let f = 0; f < 6; f++) {
      u.push(0, 0, 1, 0, 1, 1, 0, 1);
      const b = f * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return { positions: p, normals: n, uvs: u, indices: idx };
  }

  function createPlaneGeo() {
    return {
      positions: [-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5],
      normals: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      uvs: [0, 0, 1, 0, 1, 1, 0, 1],
      indices: [0, 1, 2, 0, 2, 3]
    };
  }

  function createQuadGeo() {
    return {
      positions: [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0],
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      uvs: [0, 0, 1, 0, 1, 1, 0, 1],
      indices: [0, 1, 2, 0, 2, 3]
    };
  }

  function createFrondGeo() {
    const segs = 5;
    const p = [], n = [], u = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = t * 1.0;
      const y = Math.sin(t * Math.PI * 0.78) * 0.22 - t * t * 0.34;
      const w = Math.sin(t * Math.PI) * 0.28 + (1 - t) * 0.04;
      const ny = 0.92;
      const nz = t * 0.35;
      p.push(-w, y, z, w, y, z);
      n.push(-0.2, ny, nz, 0.2, ny, nz);
      u.push(0, t, 1, t);
    }
    for (let i = 0; i < segs; i++) {
      const b = i * 2;
      idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }
    return { positions: p, normals: n, uvs: u, indices: idx };
  }

  function createRingGeo(segments, outerR, innerR) {
    const p = [], n = [], u = [], idx = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      p.push(ca * innerR, sa * innerR, 0, ca * outerR, sa * outerR, 0);
      n.push(0, 0, 1, 0, 0, 1);
      u.push(0, i / segments, 1, i / segments);
    }
    for (let i = 0; i < segments; i++) {
      const b = i * 2;
      idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }
    return { positions: p, normals: n, uvs: u, indices: idx };
  }

  function createCylinderGeo(segments, topR, botR) {
    const p = [], n = [], u = [], idx = [];
    const halfH = 0.5;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const a = t * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ny = (botR - topR);
      const nl = Math.hypot(ca, ny, sa) || 1;
      p.push(ca * botR, -halfH, sa * botR);
      n.push(ca / nl, ny / nl, sa / nl);
      u.push(t, 0);

      p.push(ca * topR, halfH, sa * topR);
      n.push(ca / nl, ny / nl, sa / nl);
      u.push(t, 1);
    }
    for (let i = 0; i < segments; i++) {
      const b = i * 2;
      idx.push(b, b + 2, b + 3, b, b + 3, b + 1);
    }
    if (topR > 0.001) {
      const tc = p.length / 3;
      p.push(0, halfH, 0); n.push(0, 1, 0); u.push(0.5, 0.5);
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        p.push(ca * topR, halfH, sa * topR);
        n.push(0, 1, 0);
        u.push(0.5 + ca * 0.5, 0.5 + sa * 0.5);
      }
      for (let i = 0; i < segments; i++) {
        idx.push(tc, tc + i + 2, tc + i + 1);
      }
    }
    if (botR > 0.001) {
      const bc = p.length / 3;
      p.push(0, -halfH, 0); n.push(0, -1, 0); u.push(0.5, 0.5);
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        p.push(ca * botR, -halfH, sa * botR);
        n.push(0, -1, 0);
        u.push(0.5 + ca * 0.5, 0.5 + sa * 0.5);
      }
      for (let i = 0; i < segments; i++) {
        idx.push(bc, bc + i + 1, bc + i + 2);
      }
    }
    return { positions: p, normals: n, uvs: u, indices: idx };
  }

  function createSphereGeo(latBands, lonBands) {
    const p = [], n = [], u = [], idx = [];
    for (let lat = 0; lat <= latBands; lat++) {
      const theta = (lat * Math.PI) / latBands;
      const st = Math.sin(theta), ct = Math.cos(theta);
      for (let lon = 0; lon <= lonBands; lon++) {
        const phi = (lon * 2 * Math.PI) / lonBands;
        const x = Math.cos(phi) * st;
        const y = ct;
        const z = Math.sin(phi) * st;
        p.push(x * 0.5, y * 0.5, z * 0.5);
        n.push(x, y, z);
        u.push(1 - lon / lonBands, 1 - lat / latBands);
      }
    }
    for (let lat = 0; lat < latBands; lat++) {
      for (let lon = 0; lon < lonBands; lon++) {
        const first = lat * (lonBands + 1) + lon;
        const second = first + lonBands + 1;
        idx.push(first, first + 1, second, second, first + 1, second + 1);
      }
    }
    return { positions: p, normals: n, uvs: u, indices: idx };
  }

  function makeCanvasTexture(gl, size, drawFn, repeat) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return tex;
  }

  function createProceduralTextures(gl) {
    const white = makeCanvasTexture(gl, 4, (ctx, s) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, s);
    }, true);

    const floor = makeCanvasTexture(gl, 512, (ctx, s) => {
      const rnd = makeRng(1042);
      ctx.fillStyle = '#53412b';
      ctx.fillRect(0, 0, s, s);

      const cols = 3, rows = 4, cw = s / cols, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw, y = r * rh;
          const v = Math.floor((rnd() - 0.5) * 26);
          const warm = c === 1 ? 10 : 0;
          const baseR = 166 + v + warm, baseG = 138 + v + Math.floor(warm * 0.7), baseB = 100 + v;

          const g = ctx.createLinearGradient(x, y, x + cw, y + rh);
          g.addColorStop(0, `rgb(${baseR + 12},${baseG + 10},${baseB + 8})`);
          g.addColorStop(0.55, `rgb(${baseR},${baseG},${baseB})`);
          g.addColorStop(1, `rgb(${baseR - 18},${baseG - 16},${baseB - 14})`);
          ctx.fillStyle = g;
          ctx.fillRect(x + 5, y + 5, cw - 10, rh - 10);

          for (let i = 0; i < 120; i++) {
            ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,244,214,0.1)' : 'rgba(34,22,12,0.14)';
            ctx.fillRect(x + 6 + rnd() * (cw - 12), y + 6 + rnd() * (rh - 12), 2 + rnd() * 5, 2 + rnd() * 4);
          }

          ctx.fillStyle = 'rgba(255,248,225,0.22)';
          ctx.fillRect(x + 6, y + 6, cw - 12, 6);
          ctx.fillRect(x + 6, y + 6, 5, rh - 12);
          ctx.fillStyle = 'rgba(28,18,8,0.34)';
          ctx.fillRect(x + 6, y + rh - 12, cw - 12, 6);
          ctx.fillRect(x + cw - 11, y + 6, 5, rh - 12);

          ctx.strokeStyle = 'rgba(68,48,24,0.36)';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 20, y + 18, cw - 40, rh - 36);

          if (c === 1) {
            const mx = x + cw * 0.5, my = y + rh * 0.5;
            ctx.strokeStyle = 'rgba(235,186,78,0.42)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(mx, my - 24);
            ctx.lineTo(mx + 22, my);
            ctx.lineTo(mx, my + 24);
            ctx.lineTo(mx - 22, my);
            ctx.closePath();
            ctx.stroke();
            ctx.fillStyle = 'rgba(248,205,102,0.2)';
            ctx.fill();
          }

          if (rnd() < 0.65) {
            ctx.strokeStyle = 'rgba(38,26,14,0.45)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            let cx = x + 14 + rnd() * (cw - 28), cy = y + 10 + rnd() * 20;
            ctx.moveTo(cx, cy);
            for (let k = 0; k < 4; k++) {
              cx += (rnd() - 0.5) * 32;
              cy += 16 + rnd() * 20;
              ctx.lineTo(cx, cy);
            }
            ctx.stroke();
          }
        }
      }

      for (let d = 1; d <= 2; d++) {
        const dx = cw * d;
        ctx.fillStyle = 'rgba(24,15,6,0.72)';
        ctx.fillRect(dx - 6, 0, 12, s);
        ctx.fillStyle = 'rgba(245,198,84,0.5)';
        ctx.fillRect(dx - 2, 0, 4, s);
      }

      for (let i = 0; i < 65; i++) {
        const side = i % 2 === 0 ? rnd() * 44 : s - rnd() * 44;
        ctx.fillStyle = `rgba(${52 + Math.floor(rnd() * 34)},${98 + Math.floor(rnd() * 42)},${36 + Math.floor(rnd() * 20)},${0.36 + rnd() * 0.25})`;
        ctx.beginPath();
        ctx.ellipse(side, rnd() * s, 8 + rnd() * 14, 10 + rnd() * 18, rnd() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }, true);

    const stone = makeCanvasTexture(gl, 512, (ctx, s) => {
      const rnd = makeRng(3097);
      ctx.fillStyle = '#473826';
      ctx.fillRect(0, 0, s, s);
      const rows = 6, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 64;
        for (let c = -1; c < 5; c++) {
          const x = c * 128 + offset, y = r * rh;
          const v = Math.floor((rnd() - 0.5) * 26);
          const g = ctx.createLinearGradient(x, y, x, y + rh);
          g.addColorStop(0, `rgb(${156 + v},${132 + v},${98 + v})`);
          g.addColorStop(1, `rgb(${114 + v},${94 + v},${70 + v})`);
          ctx.fillStyle = g;
          ctx.fillRect(x + 4, y + 4, 120, rh - 8);
          ctx.fillStyle = 'rgba(255,244,210,0.2)';
          ctx.fillRect(x + 5, y + 5, 118, 8);
          ctx.fillStyle = 'rgba(24,15,6,0.34)';
          ctx.fillRect(x + 5, y + rh - 12, 118, 8);
          for (let i = 0; i < 42; i++) {
            ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,240,200,0.08)' : 'rgba(26,18,10,0.16)';
            ctx.fillRect(x + 8 + rnd() * 112, y + 8 + rnd() * (rh - 16), 3 + rnd() * 7, 3 + rnd() * 5);
          }
        }
      }
      const fy = s * 0.43;
      ctx.fillStyle = 'rgba(54,36,16,0.75)';
      ctx.fillRect(0, fy, s, 44);
      ctx.fillStyle = 'rgba(232,178,62,0.58)';
      ctx.fillRect(0, fy + 4, s, 6);
      ctx.fillRect(0, fy + 34, s, 6);
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = 'rgba(242,192,76,0.65)';
        ctx.fillRect(x + 8, fy + 14, 16, 16);
        ctx.fillStyle = 'rgba(58,38,16,0.9)';
        ctx.fillRect(x + 12, fy + 18, 8, 8);
      }
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = `rgba(${48 + Math.floor(rnd() * 28)},${96 + Math.floor(rnd() * 36)},38,0.34)`;
        ctx.fillRect(rnd() * s, rnd() * s, 12 + rnd() * 22, 22 + rnd() * 44);
      }
    }, true);

    const hazard = makeCanvasTexture(gl, 256, (ctx, s) => {
      const rnd = makeRng(8812);
      ctx.fillStyle = '#5c2a12';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? 'rgba(255,190,95,0.12)' : 'rgba(22,8,2,0.28)';
        ctx.fillRect(0, y, s, 4);
      }
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = 'rgba(255,210,140,0.08)';
        ctx.fillRect(rnd() * s, rnd() * s, 18 + rnd() * 28, 2);
      }
      ctx.fillStyle = '#ffb429';
      ctx.fillRect(0, s * 0.34, s, s * 0.32);
      ctx.fillStyle = '#2d1406';
      for (let x = -s; x < s * 2; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, s * 0.34);
        ctx.lineTo(x + 24, s * 0.34);
        ctx.lineTo(x - 6, s * 0.66);
        ctx.lineTo(x - 30, s * 0.66);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#c8922d';
      ctx.fillRect(0, s * 0.31, s, 8);
      ctx.fillRect(0, s * 0.66, s, 8);
      for (let x = 16; x < s; x += 32) {
        ctx.fillStyle = '#ffe59c';
        ctx.beginPath();
        ctx.arc(x, s * 0.16, 6, 0, Math.PI * 2);
        ctx.arc(x, s * 0.84, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }, true);

    const grass = makeCanvasTexture(gl, 256, (ctx, s) => {
      const rnd = makeRng(5521);
      ctx.fillStyle = '#2f5922';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rnd() > 0.45
          ? `rgba(${46 + Math.floor(rnd() * 38)},${98 + Math.floor(rnd() * 50)},${32 + Math.floor(rnd() * 20)},0.48)`
          : 'rgba(26,42,18,0.42)';
        ctx.fillRect(rnd() * s, rnd() * s, 3 + rnd() * 6, 4 + rnd() * 9);
      }
    }, true);

    const bark = makeCanvasTexture(gl, 128, (ctx, s) => {
      const rnd = makeRng(912);
      ctx.fillStyle = '#6c4928';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = '#472d16';
        ctx.fillRect(0, y, s, 4);
        ctx.fillStyle = 'rgba(185,140,86,0.22)';
        ctx.fillRect(0, y + 4, s, 5);
      }
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = 'rgba(30,16,8,0.2)';
        ctx.fillRect(rnd() * s, rnd() * s, 2, 12);
      }
    }, true);

    const leaf = makeCanvasTexture(gl, 128, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.fillStyle = '#5fa338';
      ctx.fillRect(s * 0.46, 0, s * 0.08, s);
      for (let y = 4; y < s - 2; y += 9) {
        const taper = Math.sin((y / s) * Math.PI);
        const w = 14 + taper * (s * 0.46);
        ctx.fillStyle = y % 18 === 4 ? '#357824' : '#4a9830';
        ctx.beginPath();
        ctx.moveTo(s * 0.5, y);
        ctx.lineTo(s * 0.5 - w, y + 6);
        ctx.lineTo(s * 0.5 - w * 0.85, y + 10);
        ctx.lineTo(s * 0.5, y + 5);
        ctx.lineTo(s * 0.5 + w * 0.85, y + 10);
        ctx.lineTo(s * 0.5 + w, y + 6);
        ctx.closePath();
        ctx.fill();
      }
    }, false);

    const shadow = makeCanvasTexture(gl, 128, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.68)');
      g.addColorStop(0.5, 'rgba(0,0,0,0.34)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }, false);

    const glow = makeCanvasTexture(gl, 64, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.7)');
      g.addColorStop(0.75, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }, false);

    const coin = makeCanvasTexture(gl, 256, (ctx, s) => {
      const c = s / 2;
      const g = ctx.createRadialGradient(c * 0.78, c * 0.7, 6, c, c, c);
      g.addColorStop(0, '#ffffcc');
      g.addColorStop(0.45, '#ffd038');
      g.addColorStop(0.85, '#c97e0d');
      g.addColorStop(1, '#7a4504');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c, c, c - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#995804';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(c, c, c - 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff5a6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c, c, c - 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff8bd';
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const r = i % 2 === 0 ? 64 : 28;
        const px = c + Math.cos(a) * r;
        const py = c + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }, false);

    return { white, floor, stone, hazard, grass, bark, leaf, shadow, glow, coin };
  }

  const MESH_VS = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec2 aUV;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    uniform vec2 uUVScale;
    uniform vec2 uUVOffset;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUV;

    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(uModel) * aNormal);
      vUV = aUV * uUVScale + uUVOffset;
      gl_Position = uProj * uView * wp;
    }
  `;

  const MESH_FS = `
    precision mediump float;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUV;

    uniform sampler2D uTex;
    uniform vec4 uColor;
    uniform vec3 uEmissive;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uSkyAmbient;
    uniform vec3 uGroundAmbient;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    uniform vec3 uCamPos;
    uniform float uUnlit;
    uniform vec3 uTorchPos;
    uniform vec3 uTorchColor;
    uniform float uSpecPower;
    uniform float uAlphaCutoff;

    void main() {
      vec4 tex = texture2D(uTex, vUV);
      vec4 base = tex * uColor;
      if (base.a < uAlphaCutoff) discard;

      vec3 col;
      if (uUnlit > 0.5) {
        col = base.rgb + uEmissive;
      } else {
        vec3 N = normalize(vNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 H = normalize(L + V);

        float ndl = max(dot(N, L) * 0.8 + 0.2, 0.0);
        float hemi = N.y * 0.5 + 0.5;
        vec3 amb = mix(uGroundAmbient, uSkyAmbient, hemi);
        float spec = pow(max(dot(N, H), 0.0), uSpecPower) * max(dot(N, L), 0.0) * 0.48;

        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);
        vec3 rimLight = uSunColor * rim * 0.36;

        vec3 toTorch = uTorchPos - vWorldPos;
        float dist = length(toTorch);
        float att = 1.0 / (1.0 + dist * dist * 0.038);
        float tndl = max(dot(N, normalize(toTorch)), 0.0);
        vec3 torchLight = uTorchColor * (tndl * 0.85 + 0.15) * att;

        col = base.rgb * (amb + uSunColor * ndl + torchLight) + vec3(spec) * uSunColor + rimLight + uEmissive;
      }

      float fogDist = length(uCamPos - vWorldPos);
      float fogFactor = clamp(1.0 - exp(-pow(fogDist * uFogDensity, 2.0)), 0.0, 1.0);
      col = mix(col, uFogColor, fogFactor);

      gl_FragColor = vec4(col, base.a);
    }
  `;

  const SKY_VS = `
    attribute vec2 aPos;
    varying vec2 vUV;
    void main() {
      vUV = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.9999, 1.0);
    }
  `;

  const SKY_FS = `
    precision mediump float;
    varying vec2 vUV;
    uniform vec3 uTopColor;
    uniform vec3 uMidColor;
    uniform vec3 uHorizonColor;
    uniform vec3 uSunColor;
    uniform vec2 uSunPos;
    uniform float uTime;
    uniform float uNight;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    void main() {
      float y = clamp(vUV.y, 0.0, 1.0);
      vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.32, 0.62, y));
      sky = mix(sky, uTopColor, smoothstep(0.55, 1.0, y));

      if (uNight > 0.02 && y > 0.44) {
        vec2 cell = floor(vUV * vec2(88.0, 56.0));
        vec2 f = fract(vUV * vec2(88.0, 56.0)) - 0.5;
        float r = hash(cell);
        if (r > 0.955) {
          float tw = 0.55 + 0.45 * sin(uTime * 3.2 + r * 80.0);
          float star = smoothstep(0.22, 0.04, length(f)) * tw * uNight;
          sky += vec3(0.85, 0.94, 1.0) * star;
        }
      }

      vec2 cp = vec2(vUV.x * 4.2 + uTime * 0.012, vUV.y * 5.0);
      float c = noise(cp) * 0.6 + noise(cp * 2.2 + 3.4) * 0.4;
      float cloudMask = smoothstep(0.48, 0.74, c) * smoothstep(0.58, 0.72, y) * smoothstep(1.0, 0.82, y);
      vec3 cloudCol = mix(uHorizonColor * 1.08, vec3(1.0, 0.96, 0.88), 0.52);
      sky = mix(sky, cloudCol, cloudMask * 0.58);

      vec2 d = (vUV - uSunPos);
      d.x *= 1.35;
      float dist = length(d);
      float ang = atan(d.y, d.x);
      float rays = pow(max(0.0, sin(ang * 8.0 + uTime * 0.22) * 0.5 + 0.5), 4.0);
      float rayGlow = rays * exp(-dist * 3.8) * 0.2;
      float halo = exp(-dist * 7.5) * 0.46;
      float disc = smoothstep(0.072, 0.045, dist);
      sky += uSunColor * (halo + rayGlow + disc * 0.68);

      // Far misty mountain range rising cleanly above the visible horizon!
      float mFar = 0.64 + 0.07 * sin(vUV.x * 5.8 + 1.0) + 0.04 * sin(vUV.x * 14.0);
      if (y < mFar) {
        sky = mix(uHorizonColor * 0.76, uMidColor * 0.48, clamp((mFar - y) * 5.5, 0.0, 1.0));
      }

      // Near dramatic jungle mountain ridge + stepped Mayan sun pyramid
      float mNear = 0.56 + 0.055 * sin(vUV.x * 9.5 + 0.4) + 0.025 * sin(vUV.x * 23.0);
      float px = abs(vUV.x - 0.5);
      float pyrH = max(0.0, (0.16 - px * 1.3));
      float stepped = floor(pyrH * 24.0) / 24.0;
      float pyramid = step(px, 0.12) * (0.56 + stepped);
      mNear = max(mNear, pyramid);
      if (y < mNear) {
        sky = mix(uHorizonColor * 0.36, uMidColor * 0.16, clamp((mNear - y) * 6.0, 0.0, 1.0));
      }

      // Glowing summit beacons atop the distant stepped temple!
      vec2 b1 = (vUV - vec2(0.49, 0.728));
      vec2 b2 = (vUV - vec2(0.51, 0.728));
      float flick = 0.78 + 0.22 * sin(uTime * 11.0);
      float beacon = (exp(-length(b1) * 90.0) + exp(-length(b2) * 90.0)) * flick;
      sky += vec3(1.0, 0.68, 0.2) * beacon * 0.85;

      gl_FragColor = vec4(sky, 1.0);
    }
  `;

  class Engine3D {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
        || canvas.getContext('experimental-webgl');
      if (!gl) {
        this.supported = false;
        return;
      }
      this.supported = true;
      this.gl = gl;

      this.meshProg = linkProgram(gl, MESH_VS, MESH_FS);
      this.skyProg = linkProgram(gl, SKY_VS, SKY_FS);

      this.u = {
        proj: gl.getUniformLocation(this.meshProg, 'uProj'),
        view: gl.getUniformLocation(this.meshProg, 'uView'),
        model: gl.getUniformLocation(this.meshProg, 'uModel'),
        uvScale: gl.getUniformLocation(this.meshProg, 'uUVScale'),
        uvOffset: gl.getUniformLocation(this.meshProg, 'uUVOffset'),
        tex: gl.getUniformLocation(this.meshProg, 'uTex'),
        color: gl.getUniformLocation(this.meshProg, 'uColor'),
        emissive: gl.getUniformLocation(this.meshProg, 'uEmissive'),
        sunDir: gl.getUniformLocation(this.meshProg, 'uSunDir'),
        sunColor: gl.getUniformLocation(this.meshProg, 'uSunColor'),
        skyAmbient: gl.getUniformLocation(this.meshProg, 'uSkyAmbient'),
        groundAmbient: gl.getUniformLocation(this.meshProg, 'uGroundAmbient'),
        fogColor: gl.getUniformLocation(this.meshProg, 'uFogColor'),
        fogDensity: gl.getUniformLocation(this.meshProg, 'uFogDensity'),
        camPos: gl.getUniformLocation(this.meshProg, 'uCamPos'),
        unlit: gl.getUniformLocation(this.meshProg, 'uUnlit'),
        torchPos: gl.getUniformLocation(this.meshProg, 'uTorchPos'),
        torchColor: gl.getUniformLocation(this.meshProg, 'uTorchColor'),
        specPower: gl.getUniformLocation(this.meshProg, 'uSpecPower'),
        alphaCutoff: gl.getUniformLocation(this.meshProg, 'uAlphaCutoff')
      };
      this.a = {
        pos: gl.getAttribLocation(this.meshProg, 'aPos'),
        normal: gl.getAttribLocation(this.meshProg, 'aNormal'),
        uv: gl.getAttribLocation(this.meshProg, 'aUV')
      };

      this.skyU = {
        top: gl.getUniformLocation(this.skyProg, 'uTopColor'),
        mid: gl.getUniformLocation(this.skyProg, 'uMidColor'),
        horizon: gl.getUniformLocation(this.skyProg, 'uHorizonColor'),
        sunColor: gl.getUniformLocation(this.skyProg, 'uSunColor'),
        sunPos: gl.getUniformLocation(this.skyProg, 'uSunPos'),
        time: gl.getUniformLocation(this.skyProg, 'uTime'),
        night: gl.getUniformLocation(this.skyProg, 'uNight')
      };
      this.skyAPos = gl.getAttribLocation(this.skyProg, 'aPos');

      this.skyBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      this.meshes = {
        box: this.uploadMesh(createBoxGeo()),
        plane: this.uploadMesh(createPlaneGeo()),
        quad: this.uploadMesh(createQuadGeo()),
        frond: this.uploadMesh(createFrondGeo()),
        ring: this.uploadMesh(createRingGeo(18, 0.56, 0.44)),
        cyl: this.uploadMesh(createCylinderGeo(12, 0.5, 0.5)),
        taper: this.uploadMesh(createCylinderGeo(9, 0.34, 0.52)),
        cone: this.uploadMesh(createCylinderGeo(8, 0.01, 0.65)),
        coin: this.uploadMesh(createCylinderGeo(18, 0.5, 0.5)),
        sphere: this.uploadMesh(createSphereGeo(10, 14))
      };

      this.textures = createProceduralTextures(gl);
      this.projMat = Mat4.create();
      this.viewMat = Mat4.create();
      this.modelMat = Mat4.create();

      this.activeMesh = null;
      this.activeTex = null;
      this.camPos = [0, 4.5, 8.5];

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      this.resize();
    }

    uploadMesh(geo) {
      const gl = this.gl;
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.positions), gl.STATIC_DRAW);

      const nBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.normals), gl.STATIC_DRAW);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.uvs), gl.STATIC_DRAW);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geo.indices), gl.STATIC_DRAW);

      return { posBuf, nBuf, uvBuf, idxBuf, count: geo.indices.length };
    }

    resize() {
      if (!this.supported) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.aspect = w / h;
      this.gl.viewport(0, 0, w, h);
    }

    beginFrame(env, cam, time) {
      const gl = this.gl;
      this.resize();
      const baseFov = this.aspect < 0.78 ? 68 : this.aspect < 1.1 ? 62 : 56;
      const fovRad = ((baseFov + (cam.fovBoost || 0)) * Math.PI) / 180;
      Mat4.perspective(this.projMat, fovRad, this.aspect, 0.3, 190);
      Mat4.lookAt(
        this.viewMat,
        cam.ex, cam.ey, cam.ez,
        cam.tx, cam.ty, cam.tz,
        Math.sin(cam.roll || 0), Math.cos(cam.roll || 0), 0
      );
      this.camPos = [cam.ex, cam.ey, cam.ez];

      gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(this.skyProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
      gl.enableVertexAttribArray(this.skyAPos);
      gl.vertexAttribPointer(this.skyAPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(this.skyU.top, env.skyTop);
      gl.uniform3fv(this.skyU.mid, env.skyMid);
      gl.uniform3fv(this.skyU.horizon, env.skyHorizon);
      gl.uniform3fv(this.skyU.sunColor, env.sunColor);
      gl.uniform2f(this.skyU.sunPos, 0.5, 0.78);
      gl.uniform1f(this.skyU.time, time || 0);
      gl.uniform1f(this.skyU.night, env.night || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);

      gl.useProgram(this.meshProg);
      gl.uniformMatrix4fv(this.u.proj, false, this.projMat);
      gl.uniformMatrix4fv(this.u.view, false, this.viewMat);
      gl.uniform3fv(this.u.sunDir, env.sunDir);
      gl.uniform3fv(this.u.sunColor, env.sunColor);
      gl.uniform3fv(this.u.skyAmbient, env.skyAmbient);
      gl.uniform3fv(this.u.groundAmbient, env.groundAmbient);
      gl.uniform3fv(this.u.fogColor, env.fog);
      gl.uniform1f(this.u.fogDensity, env.fogDensity);
      gl.uniform3fv(this.u.camPos, this.camPos);
      gl.uniform3fv(this.u.torchPos, env.torchPos);
      gl.uniform3fv(this.u.torchColor, env.torchColor);
      gl.uniform1i(this.u.tex, 0);

      this.activeMesh = null;
      this.activeTex = null;
    }

    drawMesh(meshKey, texKey, px, py, pz, rx, ry, rz, sx, sy, sz, opts) {
      const gl = this.gl;
      const mesh = this.meshes[meshKey];
      const tex = this.textures[texKey || 'white'];

      if (this.activeMesh !== mesh) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
        gl.enableVertexAttribArray(this.a.pos);
        gl.vertexAttribPointer(this.a.pos, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nBuf);
        gl.enableVertexAttribArray(this.a.normal);
        gl.vertexAttribPointer(this.a.normal, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuf);
        gl.enableVertexAttribArray(this.a.uv);
        gl.vertexAttribPointer(this.a.uv, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxBuf);
        this.activeMesh = mesh;
      }

      if (this.activeTex !== tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        this.activeTex = tex;
      }

      Mat4.fromTRS(this.modelMat, px, py, pz, rx, ry, rz, sx, sy, sz);
      gl.uniformMatrix4fv(this.u.model, false, this.modelMat);

      const c = (opts && opts.color) || [1, 1, 1, 1];
      const em = (opts && opts.emissive) || [0, 0, 0];
      const uvs = (opts && opts.uvScale) || [1, 1];
      const uvo = (opts && opts.uvOffset) || [0, 0];
      gl.uniform4f(this.u.color, c[0], c[1], c[2], c[3] !== undefined ? c[3] : 1);
      gl.uniform3f(this.u.emissive, em[0], em[1], em[2]);
      gl.uniform2f(this.u.uvScale, uvs[0], uvs[1]);
      gl.uniform2f(this.u.uvOffset, uvo[0], uvo[1]);
      gl.uniform1f(this.u.unlit, opts && opts.unlit ? 1 : 0);
      gl.uniform1f(this.u.specPower, (opts && opts.spec) || 28);
      gl.uniform1f(this.u.alphaCutoff, (opts && opts.alphaCutoff) || 0.03);

      if (opts && opts.noDepthWrite) gl.depthMask(false);
      if (opts && opts.additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      if (opts && opts.doubleSide) gl.disable(gl.CULL_FACE);

      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);

      if (opts && opts.doubleSide) gl.enable(gl.CULL_FACE);
      if (opts && opts.additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      if (opts && opts.noDepthWrite) gl.depthMask(true);
    }

    drawShadow(px, py, pz, radiusX, radiusZ, alpha) {
      this.drawMesh(
        'plane',
        'shadow',
        px, py + 0.028, pz,
        0, 0, 0,
        radiusX, 1, radiusZ,
        {
          color: [0, 0, 0, alpha === undefined ? 0.85 : alpha],
          unlit: true,
          noDepthWrite: true
        }
      );
    }
  }

  TD.Engine3D = Engine3D;
})(window);

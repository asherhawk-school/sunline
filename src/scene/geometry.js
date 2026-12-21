// A small static mesh builder. One vertex-colored draw per scenery chunk,
// with shared sign artwork, rather than a draw call per window or road stripe.
import * as T from 'three';

const colors = new Map();
export function tint(value) {
  if (typeof value !== 'string') return value;
  if (!colors.has(value)) colors.set(value, new T.Color(value));
  return colors.get(value);
}
export const shade = (c, k) => tint(c).clone().multiplyScalar(k);
export const TAU = Math.PI * 2;
export function texture(canvas) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function art(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  paint(ctx, w, h);
  return canvas;
}
export class Atlas {
  constructor(size = 2048) {
    this.size = size;
    this.canvas = art(size, size, (c) => {
      c.fillStyle = 'white';
      c.fillRect(0, 0, 30, 30);
    });
    this.map = texture(this.canvas);
    this.regions = new Map();
    this.x = 36;
    this.y = 4;
    this.row = 34;
    this.blank = [10 / size, 1 - 10 / size, 10 / size, 1 - 10 / size];
  }
  add(key, w, h, paint) {
    if (this.regions.has(key)) return this.regions.get(key);
    if (this.x + w + 4 > this.size) {
      this.x = 4;
      this.y += this.row + 8;
      this.row = 0;
    }
    if (this.y + h > this.size) throw new Error('Texture atlas overflow at ' + key);
    const ctx = this.canvas.getContext('2d');
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    paint(ctx, w, h);
    ctx.restore();
    const r = [
      (this.x + 0.5) / this.size,
      1 - (this.y + h - 0.5) / this.size,
      (this.x + w - 0.5) / this.size,
      1 - (this.y + 0.5) / this.size,
    ];
    this.regions.set(key, r);
    this.row = Math.max(this.row, h);
    this.x += w + 8;
    this.map.needsUpdate = true;
    return r;
  }
}
const white = [0, 0, 0, 0];
export class Builder {
  constructor(atlas = null) {
    this.p = [];
    this.rgb = [];
    this.uv = [];
    this.index = [];
    this.atlas = atlas;
    this.o = [0, 0, 0];
    this.cos = 1;
    this.sin = 0;
    this.scale = 1;
  }
  place(x, y, z, h, fn, scale = 1) {
    const o = this.o,
      c = this.cos,
      s = this.sin,
      k = this.scale;
    this.o = this.v(x, y, z);
    this.cos = c * Math.cos(h) - s * Math.sin(h);
    this.sin = s * Math.cos(h) + c * Math.sin(h);
    this.scale *= scale;
    fn(this);
    this.o = o;
    this.cos = c;
    this.sin = s;
    this.scale = k;
  }
  v(x, y, z) {
    const a = this.scale * this.cos,
      b = this.scale * this.sin;
    return [this.o[0] + a * x - b * z, this.o[1] + this.scale * y, this.o[2] + b * x + a * z];
  }
  face(a, b, c, d, col, key = null) {
    const rgb = tint(col),
      i = this.p.length / 3;
    const r = Array.isArray(key) ? key : key ? this.atlas.regions.get(key) : this.atlas?.blank || white;
    if (!r) throw new Error('Missing atlas entry ' + key);
    this.p.push(...a, ...b, ...c);
    this.index.push(i, i + 1, i + 2);
    this.rgb.push(rgb.r, rgb.g, rgb.b, rgb.r, rgb.g, rgb.b, rgb.r, rgb.g, rgb.b);
    this.uv.push(r[0], r[1], r[2], r[1], r[2], r[3]);
    if (d) {
      this.p.push(...d);
      this.index.push(i, i + 2, i + 3);
      this.rgb.push(rgb.r, rgb.g, rgb.b);
      this.uv.push(r[0], r[3]);
    }
  }
  quad(a, b, c, d, col, key) {
    this.face(this.v(...a), this.v(...b), this.v(...c), this.v(...d), col, key);
  }
  tri(a, b, c, col) {
    this.face(this.v(...a), this.v(...b), this.v(...c), null, col);
  }
  box(x, y, z, w, h, d, col, base = false) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z - d / 2,
      b = z + d / 2,
      u = y + h / 2,
      t = y - h / 2;
    const a = this.v(l, t, b),
      a1 = this.v(l, u, b),
      m = this.v(r, t, b),
      m1 = this.v(r, u, b);
    const a2 = this.v(l, t, f),
      a3 = this.v(l, u, f),
      m2 = this.v(r, t, f),
      m3 = this.v(r, u, f);
    this.face(a, m, m1, a1, col);
    this.face(m, m2, m3, m1, col);
    this.face(m2, a2, a3, m3, col);
    this.face(a2, a, a1, a3, col);
    this.face(a1, m1, m3, a3, col);
    if (base) this.face(a2, m2, m, a, col);
  }
  panel(x, y, z, w, h, col, key) {
    this.face(
      this.v(x - w / 2, y - h / 2, z),
      this.v(x + w / 2, y - h / 2, z),
      this.v(x + w / 2, y + h / 2, z),
      this.v(x - w / 2, y + h / 2, z),
      col,
      key
    );
  }
  flat(x, y, z, w, d, col, key) {
    this.face(
      this.v(x - w / 2, y, z + d / 2),
      this.v(x + w / 2, y, z + d / 2),
      this.v(x + w / 2, y, z - d / 2),
      this.v(x - w / 2, y, z - d / 2),
      col,
      key
    );
  }
  rod(a, b, r, col, sides = 6, r2 = r, caps = false) {
    let dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    const t = Math.hypot(dx, dz),
      ux = t ? dz / t : 1,
      uz = t ? -dx / t : 0;
    const vx = dy * uz,
      vy = dz * ux - dx * uz,
      vz = -dy * ux;
    let p, q;
    for (let i = 0; i <= sides; i++) {
      const ca = Math.cos((TAU * i) / sides),
        sa = Math.sin((TAU * i) / sides);
      const x = ux * ca + vx * sa,
        y = vy * sa,
        z = uz * ca + vz * sa;
      const aa = this.v(a[0] + x * r, a[1] + y * r, a[2] + z * r),
        bb = this.v(b[0] + x * r2, b[1] + y * r2, b[2] + z * r2);
      if (i) {
        this.face(p, aa, bb, q, col);
        if (caps) this.face(q, bb, this.v(...b), null, col);
      }
      p = aa;
      q = bb;
    }
  }
  cylinder(x, y, z, r, h, col, n = 8, r2 = r) {
    this.rod([x, y - h / 2, z], [x, y + h / 2, z], r, col, n, r2, true);
  }
  ball(x, y, z, rx, ry, rz, col, n = 6, rings = 3, seed = 0) {
    let row = [];
    for (let j = 0; j <= rings; j++) {
      const prev = row;
      row = [];
      const angle = (Math.PI * j) / rings,
        l = Math.sin(angle),
        yy = Math.cos(angle);
      for (let i = 0; i < n; i++) {
        const a = (TAU * (i + j * 0.35)) / n;
        const k = l * (1 + 0.08 * Math.sin((i + seed) * 9 + j * 6));
        row.push(this.v(x + rx * k * Math.cos(a), y + ry * yy, z + rz * k * Math.sin(a)));
      }
      if (j)
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n;
          if (j > 1) this.face(prev[i], prev[k], row[i], null, col);
          if (j < rings) this.face(row[i], prev[k], row[k], null, col);
        }
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    if (this.atlas || this.uv.some(Boolean))
      g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat, shadows = true) {
    const m = new T.Mesh(this.geometry(), mat);
    m.castShadow = m.receiveShadow = shadows;
    return m;
  }
}
export function shadowTexture() {
  return texture(
    art(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, '#130f22e8');
      g.addColorStop(0.45, '#16091fd0');
      g.addColorStop(0.77, '#1b142a50');
      g.addColorStop(1, '#150f2600');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    })
  );
}

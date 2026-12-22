/* WB.mat — small linear-algebra kit for render code. Column-major Float32Array mat4 (GL layout:
   element [c*4 + r]), vec3 as Float32Array(3) or any indexable, quaternions as [x,y,z,w].
   Out-param style: every function writes into its first argument and returns it; nothing allocates
   except the explicit constructors (mat4(), vec3(), quat(), planes()). Aliasing out with an input is
   safe for multiply/invert/transpose. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};

const mat4 = () => identity(new Float32Array(16));
const vec3 = (x = 0, y = 0, z = 0) => { const o = new Float32Array(3); o[0] = x; o[1] = y; o[2] = z; return o; };
const quat = () => { const q = new Float32Array(4); q[3] = 1; return q; };
/** Frustum planes: 6 × (nx, ny, nz, d), inside when n·p + d ≥ 0. Order: left right bottom top near far. */
const planes = () => new Float32Array(24);

function identity(o) { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; }
function copy(o, a) { for (let i = 0; i < 16; i++) o[i] = a[i]; return o; }

const T = new Float32Array(16);
/** o = a × b (apply b first, then a). */
function multiply(o, a, b) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    T[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    T[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    T[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    T[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  for (let i = 0; i < 16; i++) o[i] = T[i];
  return o;
}
function transpose(o, a) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) T[r * 4 + c] = a[c * 4 + r];
  for (let i = 0; i < 16; i++) o[i] = T[i];
  return o;
}
/** General 4×4 inverse. Returns null (o untouched) when singular. */
function invert(o, a) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
/** Right-handed perspective, clip z ∈ [-1, 1] (GL). fovy in radians. */
function perspective(o, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  o.fill(0);
  o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
  return o;
}
function ortho(o, l, r, b, t, n, f) {
  o.fill(0);
  o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
  o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
  return o;
}
/** View matrix: eye looking at center, up hint. Camera looks down its −Z. */
function lookAt(o, eye, center, up) {
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz);
  if (l < 1e-6) { xx = 1; xy = 0; xz = 0; l = 1; }
  xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
  o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
  o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  o[15] = 1;
  return o;
}
/**
 * View matrix for the game's LEFT-handed world (X east = screen right when facing north +Z, Y up):
 * right = normalize(up × fwd), up' = fwd × right; camera looks down its −Z. The matrix mirrors X
 * (det −1), so world-CCW front faces arrive clockwise on screen: WB.view sets gl.frontFace(CW).
 */
function lookDirLH(o, eye, fwd, upHint) {
  let fx = fwd[0], fy = fwd[1], fz = fwd[2], l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
  let rx = upHint[1] * fz - upHint[2] * fy, ry = upHint[2] * fx - upHint[0] * fz, rz = upHint[0] * fy - upHint[1] * fx;
  l = Math.hypot(rx, ry, rz);
  if (l < 1e-6) { rx = 1; ry = 0; rz = 0; l = 1; }
  rx /= l; ry /= l; rz /= l;
  const ux = fy * rz - fz * ry, uy = fz * rx - fx * rz, uz = fx * ry - fy * rx;
  o[0] = rx; o[1] = ux; o[2] = -fx; o[3] = 0;
  o[4] = ry; o[5] = uy; o[6] = -fy; o[7] = 0;
  o[8] = rz; o[9] = uz; o[10] = -fz; o[11] = 0;
  o[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  o[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  o[14] = fx * eye[0] + fy * eye[1] + fz * eye[2];
  o[15] = 1;
  return o;
}
/** o = a × translation(x,y,z). */
function translate(o, a, x, y, z) {
  if (o !== a) copy(o, a);
  o[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
  o[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
  o[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
  o[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
  return o;
}
/** o = a × scale(x,y,z). */
function scale(o, a, x, y, z) {
  for (let i = 0; i < 4; i++) { o[i] = a[i] * x; o[4 + i] = a[4 + i] * y; o[8 + i] = a[8 + i] * z; o[12 + i] = a[12 + i]; }
  return o;
}
const R = new Float32Array(16);
/** o = a × rotation(angle around unit axis ax,ay,az). */
function rotate(o, a, angle, ax, ay, az) {
  const s = Math.sin(angle), c = Math.cos(angle), t = 1 - c;
  identity(R);
  R[0] = ax * ax * t + c; R[1] = ay * ax * t + az * s; R[2] = az * ax * t - ay * s;
  R[4] = ax * ay * t - az * s; R[5] = ay * ay * t + c; R[6] = az * ay * t + ax * s;
  R[8] = ax * az * t + ay * s; R[9] = ay * az * t - ax * s; R[10] = az * az * t + c;
  return multiply(o, a, R);
}
const rotateX = (o, a, r) => rotate(o, a, r, 1, 0, 0);
const rotateY = (o, a, r) => rotate(o, a, r, 0, 1, 0);
const rotateZ = (o, a, r) => rotate(o, a, r, 0, 0, 1);
/** o = T(t) · R(q) · S(s). t, s: [x,y,z]; q: [x,y,z,w] unit quaternion. */
function fromTRS(o, t, q, s) {
  const x = q[0], y = q[1], z = q[2], w = q[3], x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  o[0] = (1 - (yy + zz)) * s[0]; o[1] = (xy + wz) * s[0]; o[2] = (xz - wy) * s[0]; o[3] = 0;
  o[4] = (xy - wz) * s[1]; o[5] = (1 - (xx + zz)) * s[1]; o[6] = (yz + wx) * s[1]; o[7] = 0;
  o[8] = (xz + wy) * s[2]; o[9] = (yz - wx) * s[2]; o[10] = (1 - (xx + yy)) * s[2]; o[11] = 0;
  o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1;
  return o;
}
/** Point transform with perspective divide. o: vec3. Returns w via o's 4th slot if o has length 4. */
function transformPoint(o, m, p) {
  const x = p[0], y = p[1], z = p[2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  const iw = w ? 1 / w : 1;
  o[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * iw;
  o[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) * iw;
  o[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) * iw;
  if (o.length > 3) o[3] = w;
  return o;
}
/** Direction transform (ignores translation, no divide). */
function transformDir(o, m, d) {
  const x = d[0], y = d[1], z = d[2];
  o[0] = m[0] * x + m[4] * y + m[8] * z; o[1] = m[1] * x + m[5] * y + m[9] * z; o[2] = m[2] * x + m[6] * y + m[10] * z;
  return o;
}
/** Normal matrix (inverse-transpose of the upper 3×3) as a mat4 (for uniformMatrix4fv) — o: Float32Array(16). */
function normalMatrix(o, m) {
  if (!invert(o, m)) identity(o);
  transpose(o, o);
  o[3] = o[7] = o[11] = o[12] = o[13] = o[14] = 0; o[15] = 1;
  return o;
}
/** Normal matrix as mat3 Float32Array(9) for uniformMatrix3fv. */
const N4 = new Float32Array(16);
function normalMatrix3(o, m) {
  normalMatrix(N4, m);
  o[0] = N4[0]; o[1] = N4[1]; o[2] = N4[2]; o[3] = N4[4]; o[4] = N4[5]; o[5] = N4[6]; o[6] = N4[8]; o[7] = N4[9]; o[8] = N4[10];
  return o;
}

// ---- quaternions [x,y,z,w] ----
function quatAxisAngle(o, ax, ay, az, a) { const s = Math.sin(a / 2); o[0] = ax * s; o[1] = ay * s; o[2] = az * s; o[3] = Math.cos(a / 2); return o; }
function quatMul(o, a, b) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  o[0] = ax * bw + aw * bx + ay * bz - az * by; o[1] = ay * bw + aw * by + az * bx - ax * bz;
  o[2] = az * bw + aw * bz + ax * by - ay * bx; o[3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}
/** Yaw (around +Y) then pitch (around local +X, positive looks up) then roll (around local forward). */
function quatYawPitchRoll(o, yaw, pitch, roll) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(-pitch / 2), sp = Math.sin(-pitch / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  // q = qy * qx * qz
  const x = cy * sp, y = sy * cp, z = -sy * sp, w = cy * cp; // qy*qx
  o[0] = x * cr + y * sr; o[1] = y * cr - x * sr; o[2] = z * cr + w * sr; o[3] = w * cr - z * sr;
  return o;
}
function quatSlerp(o, a, b, t) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3], c = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (c < 0) { c = -c; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let k0 = 1 - t, k1 = t;
  if (c < 0.9995) { const th = Math.acos(c), s = Math.sin(th); k0 = Math.sin(k0 * th) / s; k1 = Math.sin(k1 * th) / s; }
  o[0] = a[0] * k0 + bx * k1; o[1] = a[1] * k0 + by * k1; o[2] = a[2] * k0 + bz * k1; o[3] = a[3] * k0 + bw * k1;
  const l = Math.hypot(o[0], o[1], o[2], o[3]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; o[3] /= l;
  return o;
}
function quatRotate(o, q, v) {
  const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  o[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy; o[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz; o[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx;
  return o;
}

// ---- frustum ----
/** Extract normalised planes from a viewProj matrix (Gribb–Hartmann). */
function plane(o, i, a, b, c, d) { const l = Math.hypot(a, b, c) || 1; o[i] = a / l; o[i + 1] = b / l; o[i + 2] = c / l; o[i + 3] = d / l; }
function frustum(o, m) {
  const set = plane;
  set(o, 0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]);
  set(o, 4, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);
  set(o, 8, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]);
  set(o, 12, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);
  set(o, 16, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]);
  set(o, 20, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
  return o;
}
/** True when the sphere touches the frustum. */
function sphereVisible(f, x, y, z, r) {
  for (let i = 0; i < 24; i += 4) if (f[i] * x + f[i + 1] * y + f[i + 2] * z + f[i + 3] < -r) return false;
  return true;
}
/** True when the AABB touches the frustum (conservative). */
function boxVisible(f, x0, y0, z0, x1, y1, z1) {
  for (let i = 0; i < 24; i += 4) {
    const a = f[i], b = f[i + 1], c = f[i + 2];
    if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + f[i + 3] < 0) return false;
  }
  return true;
}

// ---- vec3 helpers (out-param) ----
const v3 = {
  set: (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; },
  copy: (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; },
  add: (o, a, b) => { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; },
  sub: (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; },
  scale: (o, a, s) => { o[0] = a[0] * s; o[1] = a[1] * s; o[2] = a[2] * s; return o; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; },
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (o, a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; return o; },
};

WB.mat = { mat4, vec3, quat, planes, identity, copy, multiply, transpose, invert, perspective, ortho, lookAt, lookDirLH, translate, scale, rotate, rotateX, rotateY, rotateZ,
  fromTRS, transformPoint, transformDir, normalMatrix, normalMatrix3, quatAxisAngle, quatMul, quatYawPitchRoll, quatSlerp, quatRotate,
  frustum, sphereVisible, boxVisible, v3 };
})(typeof globalThis !== 'undefined' ? globalThis : this);

import * as THREE from 'three';

// Trees and decor use identity world transforms. Keep the editable chunks as
// the source of truth, but issue one instanced draw per geometry in each pass.
// In particular, the sun and camera often see quite different sets of chunks.
class Draw {
  constructor(parent, shadow, depths) {
    this.parent = parent;
    this.shadow = shadow;
    this.depths = depths;
    this.sources = [];
    this.versions = [];
    this.n = this.used = 0;
    this.from = 0;   // (perf 2026-12-22) the instances before this one are already on the GPU as they are
    this.mesh = null;
  }
  add(src) {
    const i = this.used++, v = this.versions;
    const matrix = src.instanceMatrix.version, color = src.instanceColor?.version;
    if (this.sources[i] !== src || v[3*i] !== matrix || v[3*i+1] !== color || v[3*i+2] !== src.count) {
      if (!this.dirty) this.from = this.n;
      this.sources[i] = src;
      v[3*i] = matrix; v[3*i+1] = color; v[3*i+2] = src.count;
      this.dirty = true;
    }
    this.n += src.count;
  }
  flush() {
    const n = this.n, list = this.sources;
    if (this.used !== list.length) { list.length = this.used; if (!this.dirty) this.from = n; this.dirty = true; }
    this.n = this.used = 0;
    let m = this.mesh;
    if (!n) { if (m) m.visible = false; return; }
    const first = list[0];
    if (!m || m.instanceMatrix.count < n) {
      if (m) { this.parent.remove(m); m.dispose(); }
      const cap = 2 ** Math.ceil(Math.log2(n));
      this.mesh = m = new THREE.InstancedMesh(first.geometry, first.material, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (first.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false;
      m.boundingSphere = new THREE.Sphere();
      m.castShadow = this.shadow;
      m.receiveShadow = first.receiveShadow;
      if (this.shadow) {
        // The default sun depth material is shared with non-instanced
        // casters. Keep a stable program for each instance attribute layout.
        m.customDepthMaterial = this.depths[m.instanceColor ? 1 : 0];
        m.onBeforeRender = () => { m.count = 0; };
        m.onAfterRender = () => { m.count = this.count; };
      }
      this.parent.add(m);
      this.dirty = true; this.from = 0;
    }
    m.visible = true;
    if (!this.dirty) return;
    this.dirty = false;
    let offset = 0;
    const from = this.from;
    for (const src of list) {
      if (offset + src.count <= from) { offset += src.count; continue; }
      m.instanceMatrix.array.set(src.instanceMatrix.array.subarray(0, src.count * 16), offset * 16);
      if (m.instanceColor) m.instanceColor.array.set(src.instanceColor.array.subarray(0, src.count * 3), offset * 3);
      offset += src.count;
    }
    this.count = m.count = n;
    // (the whole buffer, twice as big as what it holds, went to the GPU on every frame the camera moved)
    if (n > from) { upload(m.instanceMatrix, from, n); if (m.instanceColor) upload(m.instanceColor, from, n); }
  }
}

// items lo .. hi of an attribute have changed. Ranges of earlier frames that were not drawn yet stay queued.
function upload(attr, lo, hi) {
  if (attr.updateRanges.length > 7) { attr.clearUpdateRanges(); lo = 0; }
  attr.addUpdateRange(lo * attr.itemSize, (hi - lo) * attr.itemSize);
  attr.needsUpdate = true;
}

function frontToBack(a, b) { return a.depth - b.depth || a.id - b.id; }

export class WorldBatches {
  constructor(world) {
    this.group = new THREE.Group();
    world.add(this.group);
    this.draws = new Map();
    this.depths = [0, 1].map(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    this.visible = [];
    this.point = new THREE.Vector3();
    this.scenery = [];
    this.projection = new THREE.Matrix4();
    this.sun = new THREE.Frustum();
    this.dirty = true;
  }
  update(macros, cam, sun, projection) {
    // Only reuse exact frusta. Wind, lighting and fog still run in the shaders.
    const moved = !this.projection.equals(projection);
    if (moved) {
      this.projection.copy(projection);
      for (const obj of this.scenery) obj.update(cam);
    }
    if (!moved && !this.dirty && this.shadows === !!sun &&
        (!sun || sun.planes.every((p, i) => p.equals(this.sun.planes[i])))) return;
    this.shadows = !!sun;
    if (sun) this.sun.copy(sun);
    this.dirty = false;
    const list = this.visible;
    list.length = 0;
    for (const wc of macros.values()) {
      const main = cam.intersectsSphere(wc.sphere);
      const shadow = sun && sun.intersectsSphere(wc.sphere);
      if (!main && !shadow) continue;
      for (const src of wc.group.children) {
        if (!src.visible || !src.count) continue;
        const sphere = src.boundingSphere;
        // Each world geometry has one material and one instance layout.
        let pair = this.draws.get(src.geometry);
        if (!pair) {
          pair = { main: new Draw(this.group, false), shadow: new Draw(this.group, true, this.depths) };
          this.draws.set(src.geometry, pair);
        }
        if (main && cam.intersectsSphere(sphere)) {
          // (front to back only roughly, in steps of 12 tiles: an exact order changed, and was sent again, every frame of a pan)
          const e = projection.elements, c = sphere.center;
          src.depth = Math.round((e[3] * c.x + e[7] * c.y + e[11] * c.z + e[15]) / 12);
          list.push(src);
        }
        if (shadow && src.castShadow && sun.intersectsSphere(sphere)) pair.shadow.add(src);
      }
    }
    list.sort(frontToBack);
    for (const src of list) this.draws.get(src.geometry).main.add(src);
    for (const pair of this.draws.values()) { pair.main.flush(); pair.shadow.flush(); }
  }
  dispose() {
    for (const mesh of this.group.children) mesh.dispose();
    for (const depth of this.depths) depth.dispose();
  }
}

// Fixed scenery outside the map never casts shadows. Keep contiguous ranges
// of the original index/instance buffers so even coincident faces keep their
// draw order. Reject a range only when its entire box misses the camera.
export class Scenery {
  constructor(mesh) {
    this.mesh = mesh;
    const g = mesh.geometry, inst = mesh.isInstancedMesh;
    const n = inst ? mesh.count : g.index.count;
    const fields = inst ? [mesh.instanceMatrix, mesh.instanceColor] : [g.index];
    this.buffers = fields.map(attr => ({ attr, source: attr.array.slice() }));
    const p = g.attributes.position, point = new THREE.Vector3();
    const matrix = new THREE.Matrix4(), bounds = new THREE.Box3();
    if (inst) g.computeBoundingBox();
    const build = (lo, hi) => {
      const box = new THREE.Box3();
      if (hi - lo > (inst ? 32 : 384)) {
        const mid = lo + (inst ? (hi - lo) >> 1 : 3 * Math.floor((hi - lo) / 6));
        const left = build(lo, mid), right = build(mid, hi);
        return { box: box.union(left.box).union(right.box), left, right, lo, hi };
      }
      for (let i = lo; i < hi; i++) {
        if (inst) {
          mesh.getMatrixAt(i, matrix);
          box.union(bounds.copy(g.boundingBox).applyMatrix4(matrix));
        } else box.expandByPoint(point.fromBufferAttribute(p, g.index.array[i]));
      }
      return { box: box.expandByScalar(0.1), lo, hi };
    };
    this.root = build(0, n);
    this.last = [];
    this.ranges = [];
  }
  collect(node, planes, mask) {
    const { min, max } = node.box;
    // Test the same support corner as Frustum.intersectsBox. Once the
    // opposite corner is inside, descendants needn't test that plane.
    for (let i = 0; i < 6; i++) {
      const bit = 1 << i;
      if (!(mask & bit)) continue;
      const p = planes[i], { x, y, z } = p.normal;
      if (x * (x > 0 ? max.x : min.x) + y * (y > 0 ? max.y : min.y) +
          z * (z > 0 ? max.z : min.z) + p.constant < 0) return;
      if (node.left && x * (x > 0 ? min.x : max.x) + y * (y > 0 ? min.y : max.y) +
          z * (z > 0 ? min.z : max.z) + p.constant >= 0) mask &= ~bit;
    }
    if (mask && node.left) {
      this.collect(node.left, planes, mask);
      this.collect(node.right, planes, mask);
    } else this.ranges.push(node);
  }
  update(fr) {
    const list = this.ranges, prev = this.last;
    list.length = 0;
    this.collect(this.root, fr.planes, 63);
    this.mesh.visible = list.length !== 0;
    let first = 0, prefix = 0;
    while (first < list.length && list[first] === prev[first]) {
      prefix += list[first].hi - list[first].lo;
      first++;
    }
    if (first === list.length && first === prev.length) return;
    this.last = list;
    this.ranges = prev;
    let n = 0;
    for (const { attr, source } of this.buffers) {
      n = prefix;
      const size = attr.itemSize;
      for (let i = first; i < list.length; i++) {
        const { lo, hi } = list[i];
        attr.array.set(source.subarray(lo * size, hi * size), n * size);
        n += hi - lo;
      }
      if (n > prefix) {
        // A culled mesh may still have a pending upload from a previous frame.
        const start = attr.updateRanges.length ? 0 : prefix;
        attr.clearUpdateRanges();
        attr.addUpdateRange(start * size, (n - start) * size);
        attr.needsUpdate = true;
      }
    }
    if (this.mesh.isInstancedMesh) this.mesh.count = n;
    else this.mesh.geometry.setDrawRange(0, n);
  }
}

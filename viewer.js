import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { computeBuilding } from "./takeoff.js";

const PIPE_COLOR = 0xd5dde6;
const PLATE_COLOR = 0x8b939c;
const GIRT_COLOR = 0xb4bdc6;
const PURLIN_COLOR = 0xa8b3bd;

/**
 * 3D view. One unit is one foot. Member positions come from computeBuilding()
 * so the picture and the cut list stay on the same numbers.
 */
export function createViewer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#c5d6e6");
  scene.fog = new THREE.Fog("#c5d6e6", 140, 360);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.08, 900);
  camera.position.set(48, 28, 42);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.minDistance = 3;
  controls.maxDistance = 280;
  controls.target.set(0, 9, 0);
  // One finger orbits. Pinch zooms and two fingers pan.
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.touches.ONE = THREE.TOUCH.ROTATE;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  canvas.style.touchAction = "none";

  scene.add(new THREE.HemisphereLight("#f4f7fb", "#6d7a62", 0.95));
  const sun = new THREE.DirectionalLight("#fff6e8", 2.15);
  sun.position.set(70, 110, 48);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 280;
  const shadow = 90;
  sun.shadow.camera.left = -shadow;
  sun.shadow.camera.right = shadow;
  sun.shadow.camera.top = shadow;
  sun.shadow.camera.bottom = -shadow;
  sun.shadow.bias = -0.00035;
  scene.add(sun);
  const fill = new THREE.DirectionalLight("#d5e4f5", 0.55);
  fill.position.set(-50, 40, -30);
  scene.add(fill);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500),
    new THREE.MeshStandardMaterial({ color: "#7c8a6c", roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.34;
  ground.receiveShadow = true;
  scene.add(ground);

  const pipeMat = new THREE.MeshStandardMaterial({ color: PIPE_COLOR, roughness: 0.38, metalness: 0.72 });
  const bendMat = new THREE.MeshStandardMaterial({ color: "#e7eef3", roughness: 0.32, metalness: 0.6 });
  const plateMat = new THREE.MeshStandardMaterial({ color: PLATE_COLOR, roughness: 0.48, metalness: 0.55 });
  const boltMat = new THREE.MeshStandardMaterial({ color: "#4b5158", roughness: 0.4, metalness: 0.7 });
  const girtMat = new THREE.MeshStandardMaterial({ color: GIRT_COLOR, roughness: 0.46, metalness: 0.55 });
  const purlinMat = new THREE.MeshStandardMaterial({ color: PURLIN_COLOR, roughness: 0.46, metalness: 0.55 });
  const slabMat = new THREE.MeshStandardMaterial({ color: "#c5c6c2", roughness: 0.92, metalness: 0.02 });

  const root = new THREE.Group();
  scene.add(root);

  const state = {
    input: null,
    xray: false,
    doorsOpen: false,
    doorProgress: 0,
    skylights: true,
    view: "iso",
  };
  let building = null;
  let doorMeshes = [];
  let shellMaterials = [];

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function clearRoot() {
    while (root.children.length) {
      const obj = root.children[0];
      root.remove(obj);
      obj.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material && !child.userData.shared) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((mat) => {
            if (mat.map) mat.map.dispose();
            mat.dispose();
          });
        }
      });
    }
    doorMeshes = [];
    shellMaterials = [];
  }

  function addPipe(group, a, b, radius, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.04) return;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 12), material);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    mesh.userData.shared = true;
    group.add(mesh);
  }

  function addHaunch(group, side, pipe, yStart, z, radius, sleeve) {
    const arcLen = pipe.arcFt;
    const total = arcLen + sleeve * 2;
    const alpha = pipe.alpha;
    const R = pipe.radiusFt;
    const xPipe = side * pipe.xFt;
    const xEnd = side * pipe.endX;
    const yEnd = pipe.endY;
    const theta = Math.PI / 2 - alpha;
    const tx = -side * Math.cos(theta);
    const ty = Math.sin(theta);
    const curve = new THREE.Curve();
    curve.getPoint = (t, target = new THREE.Vector3()) => {
      const dist = t * total;
      if (dist <= sleeve) {
        return target.set(xPipe, yStart - (sleeve - dist), z);
      }
      if (dist >= sleeve + arcLen) {
        const u = dist - sleeve - arcLen;
        return target.set(xEnd + tx * u, yEnd + ty * u, z);
      }
      const a = ((dist - sleeve) / arcLen) * alpha;
      const x = side > 0 ? (xPipe - R) + R * Math.cos(a) : (xPipe + R) - R * Math.cos(a);
      const y = yStart + R * Math.sin(a);
      return target.set(x, y, z);
    };
    const geo = new THREE.TubeGeometry(curve, 28, radius, 10, false);
    const mesh = new THREE.Mesh(geo, bendMat);
    mesh.castShadow = true;
    mesh.userData.shared = true;
    group.add(mesh);
  }

  function addChannel(group, a, b, depthDir, depth, flange, material) {
    const axis = new THREE.Vector3().subVectors(b, a);
    const len = axis.length();
    if (len < 0.2) return;
    axis.multiplyScalar(1 / len);
    const yDir = depthDir.clone().normalize();
    const xDir = new THREE.Vector3().crossVectors(yDir, axis);
    if (xDir.lengthSq() < 1e-8) return;
    xDir.normalize();
    yDir.crossVectors(axis, xDir).normalize();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const origin = mid.clone().addScaledVector(yDir, depth / 2);
    const basis = new THREE.Matrix4().makeBasis(xDir, yDir, axis);
    const quat = new THREE.Quaternion().setFromRotationMatrix(basis);
    const thick = 0.045;
    const web = new THREE.Mesh(new THREE.BoxGeometry(thick, depth, len), material);
    web.quaternion.copy(quat);
    web.position.copy(origin);
    web.castShadow = true;
    web.userData.shared = true;
    group.add(web);
    for (const s of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(flange, thick, len), material);
      lip.quaternion.copy(quat);
      const local = new THREE.Vector3(flange / 2, s * (depth / 2), 0).applyQuaternion(quat);
      lip.position.copy(origin).add(local);
      lip.castShadow = true;
      lip.userData.shared = true;
      group.add(lip);
    }
  }

  function addPlate(group, center, size, y) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), plateMat);
    mesh.position.set(center.x, y + size.y / 2, center.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.shared = true;
    group.add(mesh);
    return mesh;
  }

  function addBolts(group, center, size, count) {
    const r = 0.055;
    const y = size.y + 0.02;
    const spots = count === 4
      ? [[-1, -1], [1, -1], [-1, 1], [1, 1]]
      : [[-1, 0], [1, 0]];
    for (const [sx, sz] of spots) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 8), boltMat);
      bolt.position.set(
        center.x + sx * size.x * 0.32,
        y,
        center.z + sz * size.z * 0.32,
      );
      bolt.userData.shared = true;
      group.add(bolt);
    }
  }

  function pointOn(p0, p1, u, z) {
    return new THREE.Vector3(
      p0.x + (p1.x - p0.x) * u,
      p0.y + (p1.y - p0.y) * u,
      z,
    );
  }

  function rebuild(input) {
    state.input = { ...input, skylights: state.skylights };
    building = computeBuilding({ ...input, skylights: undefined });
    clearRoot();

    const b = building;
    const od = b.odFt;
    const pipeR = (od / 2) * 0.96;
    const bendR = pipeR * 0.9;
    const plateT = 0.5 / 12;
    const yStart = b.straightFt;
    const depthFt = 4.5 / 12;
    const flangeFt = 1.5 / 12;
    const frame = new THREE.Group();
    root.add(frame);

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(b.widthFt + 2, 0.34, b.lengthFt + 2),
      slabMat,
    );
    slab.position.y = -0.17;
    slab.receiveShadow = true;
    slab.userData.shared = true;
    root.add(slab);

    const topPipe = b.pipes.find((p) => p.index === 0);
    const botPipe = b.pipes.find((p) => p.index === 2);

    for (let i = 0; i <= b.bays; i++) {
      const z = -b.lengthFt / 2 + i * b.baySpacingFt;
      for (const side of [-1, 1]) {
        const xs = b.pipes.map((p) => side * p.xFt);
        const midX = xs.reduce((s, x) => s + x, 0) / xs.length;
        const plateSize = { x: 7.5 / 12, y: plateT, z: 8 / 12 };
        addPlate(frame, { x: midX, z }, plateSize, 0);
        addBolts(frame, { x: midX, z }, plateSize, 4);

        for (const pipe of b.pipes) {
          const x = side * pipe.xFt;
          addPipe(
            frame,
            new THREE.Vector3(x, plateT, z),
            new THREE.Vector3(x, yStart, z),
            pipeR,
            pipeMat,
          );
          addHaunch(frame, side, pipe, yStart, z, bendR, b.sleeveFt);
          const peakY = pipe.role === "top" ? b.peakFt : b.peakFt - b.lowerFt;
          addPipe(
            frame,
            new THREE.Vector3(side * pipe.endX, pipe.endY, z),
            new THREE.Vector3(0, peakY, z),
            pipeR,
            pipeMat,
          );
        }

        const top0 = new THREE.Vector3(side * topPipe.endX, topPipe.endY, z);
        const top1 = new THREE.Vector3(0, b.peakFt, z);
        const bot0 = new THREE.Vector3(side * botPipe.endX, botPipe.endY, z);
        const bot1 = new THREE.Vector3(0, b.peakFt - b.lowerFt, z);
        for (let p = 0; p < b.webPanels; p++) {
          const u0 = p / b.webPanels;
          const u1 = (p + 1) / b.webPanels;
          const fromTop = p % 2 === 0;
          addPipe(
            frame,
            pointOn(fromTop ? top0 : bot0, fromTop ? top1 : bot1, u0, z),
            pointOn(fromTop ? bot0 : top0, fromTop ? bot1 : top1, u1, z),
            pipeR,
            pipeMat,
          );
        }
      }
    }

    const upRoof = (side) => new THREE.Vector3(side * Math.sin(b.theta), Math.cos(b.theta), 0);
    for (const side of [-1, 1]) {
      const up = upRoof(side);
      for (const d of b.purlins.positionsFt) {
        const x = side * (b.halfW - d * Math.cos(b.theta));
        const y = b.eaveFt + d * Math.sin(b.theta);
        const lift = od / 2;
        for (let bay = 0; bay < b.bays; bay++) {
          const z0 = -b.lengthFt / 2 + bay * b.baySpacingFt;
          const z1 = z0 + b.baySpacingFt;
          const a = new THREE.Vector3(x + up.x * lift, y + up.y * lift, z0);
          const c = new THREE.Vector3(x + up.x * lift, y + up.y * lift, z1);
          addChannel(frame, a, c, up.clone().multiplyScalar(-1), depthFt, flangeFt, purlinMat);
        }
      }
    }

    for (const g of b.girtSegments) {
      const inward = g.wall === "right" ? new THREE.Vector3(-1, 0, 0)
        : g.wall === "left" ? new THREE.Vector3(1, 0, 0)
          : g.wall === "front" ? new THREE.Vector3(0, 0, -1)
            : new THREE.Vector3(0, 0, 1);
      const start = g.axis === "z"
        ? new THREE.Vector3(g.fixed, g.y, g.a)
        : new THREE.Vector3(g.a, g.y, g.fixed);
      const end = g.axis === "z"
        ? new THREE.Vector3(g.fixed, g.y, g.b)
        : new THREE.Vector3(g.b, g.y, g.fixed);
      addChannel(frame, start, end, inward, depthFt, flangeFt, girtMat);
    }

    for (const end of b.endWalls) {
      const zSign = end.wall === "front" ? 1 : -1;
      const z = zSign * (b.lengthFt / 2);
      for (const post of end.posts) {
        const plateLen = post.role === "door-jamb" ? 16 / 12 : 8 / 12;
        const plateWid = 3 / 12;
        const plateSize = { x: plateLen, y: 0.25 / 12, z: plateWid };
        addPlate(frame, { x: post.x, z }, plateSize, 0);
        addBolts(frame, { x: post.x, z }, plateSize, 2);
        for (const dx of [-od / 2, od / 2]) {
          addPipe(
            frame,
            new THREE.Vector3(post.x + dx, plateSize.y, z),
            new THREE.Vector3(post.x + dx, post.heightFt, z),
            pipeR,
            pipeMat,
          );
        }
      }
    }

    for (const header of b.headers) {
      const y = header.heightFt;
      if (header.wall === "front" || header.wall === "rear") {
        const z = (header.wall === "front" ? 1 : -1) * (b.lengthFt / 2);
        const x0 = header.centerFt - header.lengthFt / 2;
        const x1 = header.centerFt + header.lengthFt / 2;
        addChannel(
          frame,
          new THREE.Vector3(x0, y, z),
          new THREE.Vector3(x1, y, z),
          new THREE.Vector3(0, 0, header.wall === "front" ? -1 : 1),
          depthFt,
          flangeFt,
          girtMat,
        );
      } else {
        const x = header.wall === "right" ? b.halfW : -b.halfW;
        const z0 = header.centerFt - header.lengthFt / 2;
        const z1 = header.centerFt + header.lengthFt / 2;
        addChannel(
          frame,
          new THREE.Vector3(x, y, z0),
          new THREE.Vector3(x, y, z1),
          new THREE.Vector3(header.wall === "right" ? -1 : 1, 0, 0),
          depthFt,
          flangeFt,
          girtMat,
        );
      }
    }

    buildShell(b);
    applyXray();
    return building;
  }

  function buildShell(b) {
    const shell = new THREE.Group();
    shell.name = "shell";
    root.add(shell);
    const wallMat = makeSheetMaterial(b.input.wallColor, b.lengthFt / (b.profile.coverageIn / 12), 1, false);
    const roofMat = makeSheetMaterial(
      b.input.roofColor,
      (b.lengthFt + b.overhangFt * 2) / (b.profile.coverageIn / 12),
      1,
      true,
    );
    const trimMat = new THREE.MeshStandardMaterial({
      color: colorHex(b.input.trimColor),
      roughness: 0.4,
      metalness: 0.25,
    });
    shellMaterials.push(wallMat, roofMat, trimMat);

    const thick = 0.07;
    const wallX = (sign) => sign * (b.halfW + thick / 2);
    const sideDoors = b.openings.filter((o) => o.wall === "right").sort((a, c) => a.centerFt - c.centerFt);

    const left = new THREE.Mesh(new THREE.BoxGeometry(thick, b.eaveFt, b.lengthFt), wallMat);
    left.position.set(wallX(-1), b.eaveFt / 2, 0);
    left.castShadow = true;
    left.receiveShadow = true;
    shell.add(left);

    let cursor = -b.lengthFt / 2;
    for (const door of sideDoors) {
      const d0 = door.centerFt - door.widthFt / 2;
      const d1 = door.centerFt + door.widthFt / 2;
      if (d0 - cursor > 0.2) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(thick, b.eaveFt, d0 - cursor), wallMat);
        pier.position.set(wallX(1), b.eaveFt / 2, cursor + (d0 - cursor) / 2);
        pier.castShadow = true;
        pier.receiveShadow = true;
        pier.userData.cutaway = true;
        shell.add(pier);
      }
      const hdrH = b.eaveFt - door.heightFt;
      if (hdrH > 0.15) {
        const hdr = new THREE.Mesh(new THREE.BoxGeometry(thick, hdrH, door.widthFt), wallMat);
        hdr.position.set(wallX(1), door.heightFt + hdrH / 2, door.centerFt);
        hdr.userData.cutaway = true;
        hdr.castShadow = true;
        shell.add(hdr);
      }
      addDoor(shell, {
        x: b.halfW + 0.02,
        z: door.centerFt,
        width: door.widthFt,
        height: door.heightFt,
        axis: "z",
        cutaway: true,
        animates: door.animates,
      });
      cursor = d1;
    }
    if (b.lengthFt / 2 - cursor > 0.2) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(thick, b.eaveFt, b.lengthFt / 2 - cursor), wallMat);
      pier.position.set(wallX(1), b.eaveFt / 2, cursor + (b.lengthFt / 2 - cursor) / 2);
      pier.castShadow = true;
      pier.receiveShadow = true;
      pier.userData.cutaway = true;
      shell.add(pier);
    }

    addGable(shell, b, wallMat, trimMat, 1, true);
    addGable(shell, b, wallMat, trimMat, -1, false);
    addRoof(shell, b, roofMat, trimMat);
    addTrim(shell, b, trimMat);
  }

  function addGable(shell, b, wallMat, trimMat, zSign, cutaway) {
    const shape = new THREE.Shape();
    shape.moveTo(-b.halfW, 0);
    shape.lineTo(b.halfW, 0);
    shape.lineTo(b.halfW, b.eaveFt);
    shape.lineTo(0, b.peakFt);
    shape.lineTo(-b.halfW, b.eaveFt);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false });
    const mesh = new THREE.Mesh(geo, wallMat);
    const z = zSign * (b.lengthFt / 2);
    mesh.position.set(0, 0, zSign > 0 ? z : z - 0.07);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cutaway = cutaway;
    shell.add(mesh);

    const door = b.openings.find((o) => o.wall === (zSign > 0 ? "front" : "rear"));
    if (!door) return;
    addDoor(shell, {
      x: door.centerFt,
      z: zSign * (b.lengthFt / 2 + 0.12),
      width: door.widthFt,
      height: door.heightFt,
      axis: "x",
      cutaway,
      animates: door.animates,
    });
    const jambW = 0.18;
    const jambMat = trimMat;
    for (const edge of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, door.heightFt, 0.16), jambMat);
      jamb.position.set(
        door.centerFt + edge * (door.widthFt / 2),
        door.heightFt / 2,
        zSign * (b.lengthFt / 2 + 0.08),
      );
      jamb.userData.cutaway = cutaway;
      shell.add(jamb);
    }
  }

  function addDoor(shell, spec) {
    const mat = new THREE.MeshStandardMaterial({
      color: spec.animates ? "#e7edf2" : "#f4f1ea",
      roughness: 0.5,
      metalness: 0.15,
    });
    mat.userData.locked = true;
    shellMaterials.push(mat);
    const geo = spec.axis === "z"
      ? new THREE.BoxGeometry(0.1, spec.height, Math.max(0.4, spec.width - 0.12))
      : new THREE.BoxGeometry(Math.max(0.4, spec.width - 0.12), spec.height, 0.1);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(spec.x, spec.height / 2, spec.z);
    mesh.userData.cutaway = spec.cutaway;
    mesh.userData.door = spec.animates;
    mesh.userData.fullH = spec.height;
    mesh.userData.baseY = spec.height / 2;
    mesh.castShadow = true;
    shell.add(mesh);
    if (spec.animates) doorMeshes.push(mesh);
  }

  function addRoof(shell, b, roofMat, trimMat) {
    const horiz = b.halfW + b.overhangFt;
    const slopeLen = horiz / Math.cos(b.theta);
    const roofLen = b.lengthFt + b.overhangFt * 2;
    const thick = 0.06;
    for (const side of [-1, 1]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, thick, roofLen), roofMat);
      const cx = side * (horiz / 2);
      const cy = b.peakFt - (horiz / 2) * b.pitchPerFt + 0.12;
      mesh.position.set(cx, cy, 0);
      mesh.rotation.z = -side * b.theta;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.cutaway = side > 0;
      shell.add(mesh);

      if (state.skylights) {
        const skyMat = new THREE.MeshPhysicalMaterial({
          color: "#d7eef8",
          transparent: true,
          opacity: 0.45,
          roughness: 0.15,
          transmission: 0.35,
        });
        skyMat.userData.locked = true;
        shellMaterials.push(skyMat);
        const count = Math.max(2, Math.floor(b.lengthFt / 18));
        for (let s = 0; s < count; s++) {
          const sz = -b.lengthFt / 2 + ((s + 0.5) / count) * b.lengthFt;
          const sky = new THREE.Mesh(new THREE.BoxGeometry(Math.min(slopeLen * 0.35, 7), thick + 0.03, 3), skyMat);
          sky.position.set(cx, cy + 0.02, sz);
          sky.rotation.z = -side * b.theta;
          sky.userData.cutaway = side > 0;
          shell.add(sky);
        }
      }
    }

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, roofLen + 0.1), trimMat);
    ridge.position.set(0, b.peakFt + 0.22, 0);
    shell.add(ridge);
  }

  function addTrim(shell, b, trimMat) {
    const horiz = b.halfW + b.overhangFt;
    const slopeLen = horiz / Math.cos(b.theta);
    const roofLen = b.lengthFt + b.overhangFt * 2;
    const eaveY = b.peakFt - horiz * b.pitchPerFt;
    for (const side of [-1, 1]) {
      const drip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, roofLen), trimMat);
      drip.position.set(side * (horiz + 0.04), eaveY, 0);
      drip.userData.cutaway = side > 0;
      shell.add(drip);
    }
    for (const zSign of [-1, 1]) {
      for (const side of [-1, 1]) {
        const rake = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.16, 0.16), trimMat);
        rake.position.set(side * horiz / 2, b.peakFt - (horiz / 2) * b.pitchPerFt + 0.16, zSign * (b.lengthFt / 2 + b.overhangFt));
        rake.rotation.z = -side * b.theta;
        rake.userData.cutaway = zSign > 0;
        shell.add(rake);
      }
    }
    for (const xSign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.2, b.eaveFt, 0.2), trimMat);
        corner.position.set(xSign * (b.halfW + 0.06), b.eaveFt / 2, zSign * (b.lengthFt / 2 + 0.06));
        corner.userData.cutaway = xSign > 0 || zSign > 0;
        shell.add(corner);
      }
    }
  }

  function applyXray() {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material || obj.userData.shared) {
        if (obj.userData && obj.userData.cutaway) obj.visible = !state.xray;
        return;
      }
      if (obj.userData.cutaway) {
        obj.visible = !state.xray;
        return;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (mat.userData && mat.userData.locked) return;
        mat.transparent = state.xray;
        mat.opacity = state.xray ? 0.13 : 1;
        mat.depthWrite = !state.xray;
        mat.needsUpdate = true;
      });
    });
  }

  function frameCamera(view) {
    if (!building) return;
    const b = building;
    const span = Math.max(b.lengthFt, b.widthFt);
    state.view = view;
    if (view === "iso" || view === "xray") {
      camera.position.set(span * 0.72, b.eaveFt + 20, span * 0.78);
      controls.target.set(0, b.eaveFt * 0.42, 0);
    } else if (view === "gable") {
      camera.position.set(0, b.eaveFt * 0.55, b.lengthFt * 0.5 + span * 0.42);
      controls.target.set(0, b.eaveFt * 0.55, 0);
    } else if (view === "eave") {
      camera.position.set(b.halfW + 8, b.eaveFt + 0.2, 13);
      controls.target.set(b.halfW - 2.4, b.eaveFt + 0.35, 0);
    } else if (view === "top") {
      camera.position.set(0.2, span * 1.05, 0.2);
      controls.target.set(0, 0, 0);
    }
    // A portrait phone is much narrower than the desktop frame, so step back
    // and aim a little lower. The building then sits above the bottom sheet.
    if (window.matchMedia("(max-width: 820px)").matches) {
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const scale = Math.min(2.6, Math.max(1, 1.45 / Math.max(aspect, 0.35)));
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(scale);
      camera.position.copy(controls.target).add(offset);
      controls.target.y -= 2;
    }
    camera.lookAt(controls.target);
    controls.update();
  }

  function tick() {
    const target = state.doorsOpen ? 1 : 0;
    if (Math.abs(state.doorProgress - target) > 0.002) {
      state.doorProgress += (target - state.doorProgress) * 0.12;
      doorMeshes.forEach((mesh) => {
        const scale = Math.max(0.06, 1 - state.doorProgress * 0.94);
        mesh.scale.y = scale;
        const full = mesh.userData.fullH;
        const top = mesh.userData.baseY + full / 2;
        mesh.position.y = top - (full * scale) / 2;
      });
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", resize);
  tick();

  return {
    rebuild,
    frameCamera,
    resize,
    setXray(on) {
      state.xray = on;
      applyXray();
    },
    setDoors(on) {
      state.doorsOpen = on;
    },
    setSkylights(on) {
      state.skylights = on;
    },
    get building() {
      return building;
    },
  };
}

const COLORS = [
  { name: "Polar White", hex: "#f4f6f7" },
  { name: "Ivory", hex: "#efe8d8" },
  { name: "Light Stone", hex: "#d7cfc2" },
  { name: "Tan", hex: "#c1ab8e" },
  { name: "Clay", hex: "#968b7c" },
  { name: "Light Gray", hex: "#a8b0b5" },
  { name: "Charcoal", hex: "#3b4248" },
  { name: "Antique Bronze", hex: "#473c33" },
  { name: "Brown", hex: "#593d2b" },
  { name: "Black", hex: "#1c1f22" },
  { name: "Bright Red", hex: "#c41e25" },
  { name: "Barn Red", hex: "#7f1d1d" },
  { name: "Burgundy", hex: "#5b1a26" },
  { name: "Hawaiian Blue", hex: "#2b6cb0" },
  { name: "Gallery Blue", hex: "#1e3a5f" },
  { name: "Ivy Green", hex: "#224833" },
  { name: "Galvalume", hex: "#b8c0c8" },
];

function colorHex(name) {
  return (COLORS.find((c) => c.name === name) || COLORS[0]).hex;
}

function makeSheetMaterial(colorName, repeatX, repeatY, rotate90) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 64, 256);
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(0, 0, 3, 256);
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.fillRect(3, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (rotate90) {
    tex.center.set(0.5, 0.5);
    tex.rotation = Math.PI / 2;
    tex.repeat.set(repeatY, repeatX);
  } else {
    tex.repeat.set(repeatX, Math.max(1, repeatY));
  }
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    color: colorHex(colorName),
    map: tex,
    roughness: colorName === "Galvalume" ? 0.34 : 0.45,
    metalness: colorName === "Galvalume" ? 0.7 : 0.22,
    side: THREE.DoubleSide,
  });
}

export { COLORS };

import * as THREE from 'three';

// ============================================================
//  街の生成： 道路グリッド・ビル群・歩道・街灯・ベンチ・木
//  当たり判定用のボックス配列(colliders)も返す
// ============================================================

export function buildCity(scene) {
  const group = new THREE.Group();
  const colliders = [];          // {minX,maxX,minZ,maxZ} ワールド座標のAABB
  const lampLights = [];         // 夜に灯る街灯ライト

  const BLOCK = 40;              // 1ブロックのサイズ
  const ROAD = 12;               // 道路幅
  const GRID = 6;                // GRID x GRID ブロック
  const STEP = BLOCK + ROAD;
  const HALF = (GRID * STEP) / 2;

  // ---------- 地面（アスファルト） ----------
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x14161f, roughness: 0.92, metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GRID * STEP + 80, GRID * STEP + 80), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // ---------- 道路ライン（発光） ----------
  const roadMarkMat = new THREE.MeshStandardMaterial({
    color: 0x39406a, emissive: 0x2b3a7a, emissiveIntensity: 0.5, roughness: 0.6,
  });

  // ---------- ビル用マテリアルパレット ----------
  const windowColors = [0xfff1c2, 0xbfe0ff, 0xffd28a, 0x9fe8ff, 0xfff7e0];
  function makeBuildingMaterial(baseColor, lit) {
    // 窓パターンをキャンバステクスチャで生成（疑似4K相当の質感、軽量化のため512）
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#' + baseColor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, c.width, c.height);
    // 外壁の縦汚し
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
      const x = Math.random() * c.width;
      ctx.fillRect(x, 0, 1 + Math.random() * 2, c.height);
    }
    const cols = 6, rows = 16;
    const mw = c.width / cols, mh = c.height / rows;
    const litColor = windowColors[Math.floor(Math.random() * windowColors.length)];
    const hex = '#' + litColor.toString(16).padStart(6, '0');
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const on = lit && Math.random() < 0.55;
        ctx.fillStyle = on ? hex : 'rgba(10,12,22,0.95)';
        const pad = mw * 0.16;
        ctx.fillRect(x * mw + pad, y * mh + pad, mw - pad * 2, mh - pad * 2.2);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    // 発光（窓だけ光る）用のemissiveマップ
    const e = document.createElement('canvas');
    e.width = 256; e.height = 512;
    const ectx = e.getContext('2d');
    ectx.fillStyle = '#000'; ectx.fillRect(0, 0, e.width, e.height);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (lit && Math.random() < 0.5) {
          ectx.fillStyle = hex;
          const pad = mw * 0.16;
          ectx.fillRect(x * mw + pad, y * mh + pad, mw - pad * 2, mh - pad * 2.2);
        }
      }
    }
    const emap = new THREE.CanvasTexture(e);
    emap.colorSpace = THREE.SRGBColorSpace;

    return new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: emap, emissive: 0xffffff, emissiveIntensity: 1.1,
      roughness: 0.55, metalness: 0.25,
    });
  }

  // ---------- ブロックごとにビルを配置 ----------
  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let gx = 0; gx < GRID; gx++) {
    for (let gz = 0; gz < GRID; gz++) {
      const cx = -HALF + STEP * gx + STEP / 2;
      const cz = -HALF + STEP * gz + STEP / 2;

      // ブロック内の歩道（少し明るい縁石）
      const plazaMat = new THREE.MeshStandardMaterial({ color: 0x1d2030, roughness: 0.85 });
      const plaza = new THREE.Mesh(new THREE.BoxGeometry(BLOCK, 0.4, BLOCK), plazaMat);
      plaza.position.set(cx, 0.2, cz);
      plaza.receiveShadow = true;
      group.add(plaza);

      // ブロック内に1〜4棟
      const count = 1 + Math.floor(Math.random() * 3);
      for (let b = 0; b < count; b++) {
        const w = 8 + Math.random() * 12;
        const d = 8 + Math.random() * 12;
        const h = 14 + Math.random() * 70;
        const ox = (Math.random() - 0.5) * (BLOCK - w - 4);
        const oz = (Math.random() - 0.5) * (BLOCK - d - 4);
        const px = cx + ox, pz = cz + oz;

        const baseColors = [0x2a2e42, 0x33384f, 0x242838, 0x3a3550, 0x2d3346];
        const mat = makeBuildingMaterial(baseColors[Math.floor(Math.random() * baseColors.length)], true);
        const mesh = new THREE.Mesh(buildingGeo, mat);
        mesh.scale.set(w, h, d);
        mesh.position.set(px, h / 2 + 0.4, pz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        // 屋上のアンテナ/設備（軽い装飾）
        if (Math.random() < 0.5) {
          const ant = new THREE.Mesh(
            new THREE.CylinderGeometry(0.15, 0.15, 4 + Math.random() * 6, 6),
            new THREE.MeshStandardMaterial({ color: 0x555a72, metalness: 0.8, roughness: 0.4 })
          );
          ant.position.set(px + (Math.random() - 0.5) * w * 0.5, h + 0.4 + 3, pz + (Math.random() - 0.5) * d * 0.5);
          ant.castShadow = true;
          group.add(ant);
        }

        colliders.push({ minX: px - w / 2 - 0.5, maxX: px + w / 2 + 0.5, minZ: pz - d / 2 - 0.5, maxZ: pz + d / 2 + 0.5 });
      }
    }
  }

  // ---------- 道路の発光ライン（交差点中心線） ----------
  for (let g = 0; g <= GRID; g++) {
    const pos = -HALF + STEP * g - ROAD / 2;
    // 縦
    const lineV = new THREE.Mesh(new THREE.PlaneGeometry(0.4, GRID * STEP + 40), roadMarkMat);
    lineV.rotation.x = -Math.PI / 2;
    lineV.position.set(pos, 0.02, 0);
    group.add(lineV);
    // 横
    const lineH = new THREE.Mesh(new THREE.PlaneGeometry(GRID * STEP + 40, 0.4), roadMarkMat);
    lineH.rotation.x = -Math.PI / 2;
    lineH.position.set(0, 0.02, pos);
    group.add(lineH);
  }

  // ---------- 街灯（道路沿い） ----------
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b2e3c, metalness: 0.7, roughness: 0.5 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffcf87, emissiveIntensity: 2.2 });
  const poleGeo = new THREE.CylinderGeometry(0.18, 0.22, 7, 8);
  const armGeo = new THREE.BoxGeometry(2.2, 0.18, 0.18);
  const bulbGeo = new THREE.SphereGeometry(0.4, 10, 10);

  function addLamp(x, z) {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 3.5; pole.castShadow = true;
    lamp.add(pole);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0.9, 6.9, 0);
    lamp.add(arm);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(1.9, 6.8, 0);
    lamp.add(bulb);
    // 実ライト（夜のみ強くする）
    const pl = new THREE.PointLight(0xffcf87, 0, 16, 2);
    pl.position.set(1.9, 6.6, 0);
    pl.castShadow = false;
    lamp.add(pl);
    lampLights.push(pl);
    lamp.position.set(x, 0.4, z);
    group.add(lamp);
  }

  for (let g = 0; g < GRID; g++) {
    const pos = -HALF + STEP * g + STEP / 2;
    for (let s = -1; s <= GRID; s++) {
      const along = -HALF + STEP * s - ROAD / 2 + ROAD / 2;
      if (s >= 0 && s < GRID + 1) {
        addLamp(pos - BLOCK / 2 - 2, along);
        addLamp(along, pos - BLOCK / 2 - 2);
      }
    }
  }

  // ---------- 街路樹 ----------
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x244a2c, roughness: 0.8 });
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 3, 7);
  const leafGeo = new THREE.IcosahedronGeometry(2.0, 1);
  for (let i = 0; i < 70; i++) {
    const gx = Math.floor(Math.random() * GRID);
    const gz = Math.floor(Math.random() * GRID);
    const cx = -HALF + STEP * gx + STEP / 2;
    const cz = -HALF + STEP * gz + STEP / 2;
    const x = cx + (Math.random() - 0.5) * BLOCK;
    const z = cz + (Math.random() - 0.5) * BLOCK;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.5; trunk.castShadow = true;
    tree.add(trunk);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.y = 4; leaf.scale.y = 1.3; leaf.castShadow = true;
    tree.add(leaf);
    tree.position.set(x, 0.4, z);
    tree.scale.setScalar(0.8 + Math.random() * 0.6);
    group.add(tree);
    colliders.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6 });
  }

  // ---------- 反射する水溜まり（地面の光沢パッチ） ----------
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x0c1018, roughness: 0.06, metalness: 0.9,
  });
  for (let i = 0; i < 26; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(1.5 + Math.random() * 3, 16), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set((Math.random() - 0.5) * GRID * STEP, 0.05, (Math.random() - 0.5) * GRID * STEP);
    p.receiveShadow = false;
    group.add(p);
  }

  scene.add(group);

  return {
    group, colliders, lampLights,
    bounds: HALF,           // 中心からの限界
    walkY: 0.4,             // 歩行面の高さ
  };
}

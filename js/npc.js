import * as THREE from 'three';

// ============================================================
//  NPC: 手続き的な人型キャラを生成し、街を歩かせる。
//  会話用のセリフデータ・名前・歩行アニメを持つ。
// ============================================================

const NAMES = ['ユウキ', 'ハル', 'ミオ', 'ソウタ', 'アカリ', 'レン', 'ナナ', 'カイ',
  'ツバサ', 'ヒナ', 'リク', 'サクラ', 'ジン', 'ノア', 'マコト', 'エマ'];

const DIALOGUES = [
  ['こんばんは。今夜は星がきれいだね。', 'この街、夜になると一段とネオンが映えるんだ。', 'よかったらゆっくり散歩していってよ。'],
  ['あっ、こんにちは！', '向こうの大通りにおいしいラーメン屋があるって噂だよ。', '探してみるのも楽しいかも。'],
  ['この街には不思議な噂があってね…', '深夜になると、ビルの間を光る猫が歩くんだって。', '…まあ、私はまだ見たことないけどね。'],
  ['お疲れさま。仕事帰り？', '僕は毎晩この道を歩いて帰るんだ。', '街灯の明かりって、なんだか落ち着くよね。'],
  ['ねえ、聞いてよ！', 'さっき屋上から見た夜景、最高だったの。', 'あなたも高いところから街を眺めてみて。'],
  ['やあ、旅の人かな？', 'この街は碁盤の目みたいになってるから、迷いにくいよ。', '気をつけて、いい夜を。'],
  ['……ふぅ、ちょっと一休み。', '歩きすぎて足が棒みたい。', 'あなたは元気そうだね、うらやましいよ。'],
  ['新しい喫茶店ができたの知ってる？', '角を曲がったところにあるんだって。', 'こんど一緒に行こうよ！'],
  ['夜風が気持ちいいね。', 'こういう静かな時間がいちばん好きなんだ。', 'ゆっくりしていってね。'],
  ['おっと、ぶつかりそうになっちゃった。ごめんね。', 'この辺り、人が多いから気をつけて。', 'それじゃ、また！'],
];

const SKIN = [0xf2c9a0, 0xe0a878, 0xc98a5a, 0xf5d6b8, 0xd6a07a];
const TOP = [0x4a6fa5, 0xa54a5e, 0x4aa56f, 0xb0892f, 0x6a4aa5, 0x333a4a, 0xc94f7c, 0x2f8f8f];
const BOTTOM = [0x2a2e3a, 0x3a2e2a, 0x2e3a2a, 0x44445a, 0x1f1f2e];
const HAIR = [0x1a1208, 0x2a1a10, 0x4a3018, 0x0d0d12, 0x5a3a20];

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// 簡易ヒューマノイドを構築（パーツ参照を保持して歩行アニメに使う）
function buildHuman() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: rand(SKIN), roughness: 0.7 });
  const top = new THREE.MeshStandardMaterial({ color: rand(TOP), roughness: 0.75, metalness: 0.05 });
  const bottom = new THREE.MeshStandardMaterial({ color: rand(BOTTOM), roughness: 0.85 });
  const hair = new THREE.MeshStandardMaterial({ color: rand(HAIR), roughness: 0.6 });

  // 胴
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.5, 4, 10), top);
  torso.position.y = 1.15; torso.castShadow = true;
  g.add(torso);

  // 頭
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), skin);
  head.position.y = 1.62; head.castShadow = true;
  g.add(head);
  const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hair);
  hairMesh.position.y = 1.65; hairMesh.castShadow = true;
  g.add(hairMesh);

  // 脚
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.55, 4, 8);
  const legL = new THREE.Mesh(legGeo, bottom);
  const legR = new THREE.Mesh(legGeo, bottom);
  legL.position.set(-0.13, 0.45, 0); legR.position.set(0.13, 0.45, 0);
  legL.castShadow = legR.castShadow = true;
  g.add(legL, legR);

  // 腕
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.5, 4, 8);
  const armL = new THREE.Mesh(armGeo, top);
  const armR = new THREE.Mesh(armGeo, top);
  armL.position.set(-0.34, 1.18, 0); armR.position.set(0.34, 1.18, 0);
  armL.castShadow = armR.castShadow = true;
  g.add(armL, armR);

  g.userData.parts = { legL, legR, armL, armR, head };
  return g;
}

export class NPC {
  constructor(scene, bounds) {
    this.bounds = bounds;
    this.mesh = buildHuman();
    this.name = rand(NAMES);
    this.dialogue = rand(DIALOGUES);
    this.speed = 1.0 + Math.random() * 1.2;
    this.phase = Math.random() * Math.PI * 2;
    this.paused = false;
    this.pauseTimer = Math.random() * 4;
    this.dir = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();

    const r = bounds * 0.85;
    this.mesh.position.set((Math.random() - 0.5) * r * 2, 0.4, (Math.random() - 0.5) * r * 2);
    this.mesh.rotation.y = Math.atan2(this.dir.x, this.dir.z);
    scene.add(this.mesh);
  }

  update(dt, colliders) {
    this.phase += dt * (this.paused ? 2 : 7) * (this.speed * 0.6 + 0.5);
    const p = this.mesh.userData.parts;

    // 歩行アニメ
    if (!this.paused) {
      const sw = Math.sin(this.phase) * 0.5;
      p.legL.rotation.x = sw; p.legR.rotation.x = -sw;
      p.armL.rotation.x = -sw * 0.8; p.armR.rotation.x = sw * 0.8;
    } else {
      // 立ち止まり：ゆれる
      p.legL.rotation.x *= 0.9; p.legR.rotation.x *= 0.9;
      p.armL.rotation.x *= 0.9; p.armR.rotation.x *= 0.9;
    }
    p.head.rotation.y = Math.sin(this.phase * 0.15) * 0.3;

    // たまに立ち止まる/再開
    this.pauseTimer -= dt;
    if (this.pauseTimer <= 0) {
      this.paused = !this.paused;
      this.pauseTimer = this.paused ? 1.5 + Math.random() * 3 : 4 + Math.random() * 6;
      if (!this.paused) {
        // 新しい方向
        const a = Math.random() * Math.PI * 2;
        this.dir.set(Math.sin(a), 0, Math.cos(a));
      }
    }

    if (this.frozen) return; // 会話中は停止

    if (!this.paused) {
      const move = this.dir.clone().multiplyScalar(this.speed * dt);
      const next = this.mesh.position.clone().add(move);

      // 境界で反射
      if (Math.abs(next.x) > this.bounds) { this.dir.x *= -1; }
      if (Math.abs(next.z) > this.bounds) { this.dir.z *= -1; }

      // ビルとの衝突 → 方向転換
      let blocked = false;
      for (const c of colliders) {
        if (next.x > c.minX - 0.5 && next.x < c.maxX + 0.5 && next.z > c.minZ - 0.5 && next.z < c.maxZ + 0.5) {
          blocked = true; break;
        }
      }
      if (blocked) {
        const a = Math.random() * Math.PI * 2;
        this.dir.set(Math.sin(a), 0, Math.cos(a));
      } else {
        this.mesh.position.copy(next);
        const targetRot = Math.atan2(this.dir.x, this.dir.z);
        // 滑らかに向きを変える
        let d = targetRot - this.mesh.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        this.mesh.rotation.y += d * Math.min(1, dt * 6);
      }
    }
  }

  faceTo(pos) {
    const dx = pos.x - this.mesh.position.x;
    const dz = pos.z - this.mesh.position.z;
    this.mesh.rotation.y = Math.atan2(dx, dz);
  }
}

export function spawnNPCs(scene, bounds, count) {
  const list = [];
  for (let i = 0; i < count; i++) list.push(new NPC(scene, bounds));
  return list;
}

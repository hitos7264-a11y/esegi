import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { buildCity } from './city.js';
import { spawnNPCs } from './npc.js';
import { PlayerController } from './player.js';

// ---------- タッチデバイス判定 ----------
const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
if (isTouch) document.body.classList.add('touch');

// ---------- DOM ----------
const loaderFill = document.getElementById('loader-bar-fill');
const loaderStatus = document.getElementById('loader-status');
const loadingScreen = document.getElementById('loading-screen');
const startScreen = document.getElementById('start-screen');
const hud = document.getElementById('hud');

function setProgress(p, msg) {
  loaderFill.style.width = p + '%';
  if (msg) loaderStatus.textContent = msg;
}

// ---------- レンダラー ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
let resScale = 1.0;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * resScale);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;     // ソフトシャドウ
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // 映画的トーンマッピング
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// ---------- シーン & カメラ ----------
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0c18, 0.0085);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 600);

// ---------- 環境マップ（PBR反射用） ----------
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;

// ---------- ライト ----------
// 半球光（空と地面の色）
const hemi = new THREE.HemisphereLight(0x35406a, 0x0a0a12, 0.6);
scene.add(hemi);

// 月明かり（ディレクショナル + シャドウ）
const moon = new THREE.DirectionalLight(0xaecbff, 0.8);
moon.position.set(60, 90, 40);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);       // 高解像度シャドウ
moon.shadow.camera.near = 1;
moon.shadow.camera.far = 320;
const sz = 160;
moon.shadow.camera.left = -sz; moon.shadow.camera.right = sz;
moon.shadow.camera.top = sz; moon.shadow.camera.bottom = -sz;
moon.shadow.bias = -0.0004;
moon.shadow.normalBias = 0.04;
scene.add(moon);
scene.add(moon.target);

// ---------- 空（グラデーション + 星 + 月） ----------
const skyGeo = new THREE.SphereGeometry(400, 32, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x0a1030) },
    bottomColor: { value: new THREE.Color(0x1a2348) },
    horizon: { value: new THREE.Color(0x2e3358) },
  },
  vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `
    varying vec3 vP; uniform vec3 topColor; uniform vec3 bottomColor; uniform vec3 horizon;
    void main(){
      float h = normalize(vP).y;
      vec3 col = mix(horizon, topColor, clamp(h*1.4,0.0,1.0));
      col = mix(bottomColor, col, smoothstep(-0.2,0.15,h));
      gl_FragColor = vec4(col,1.0);
    }`,
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

// 星
const starGeo = new THREE.BufferGeometry();
const starN = 1400, starPos = new Float32Array(starN * 3);
for (let i = 0; i < starN; i++) {
  const v = new THREE.Vector3().setFromSphericalCoords(
    380, Math.acos(2 * Math.random() - 1) * 0.7, Math.random() * Math.PI * 2);
  if (v.y < 10) v.y = Math.abs(v.y) + 10;
  starPos.set([v.x, v.y, v.z], i * 3);
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcdd8ff, size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0.9 }));
scene.add(stars);

// 月
const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(14, 24, 24),
  new THREE.MeshBasicMaterial({ color: 0xf4f6ff })
);
moonMesh.position.set(140, 180, 120);
scene.add(moonMesh);

setProgress(20, '街を生成中...');

// ---------- 街 ----------
const city = buildCity(scene);
setProgress(55, '住人を配置中...');

// ---------- NPC ----------
const NPC_COUNT = isTouch ? 14 : 22;
const npcs = spawnNPCs(scene, city.bounds * 0.92, NPC_COUNT);
setProgress(78, 'ライティングを焼き込み中...');

// ---------- プレイヤー ----------
const player = new PlayerController(camera, city);

// ---------- ポストプロセス ----------
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const ssaoPass = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight);
ssaoPass.kernelRadius = 10;
ssaoPass.minDistance = 0.002;
ssaoPass.maxDistance = 0.1;
composer.addPass(ssaoPass);

const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.85, 0.55, 0.85);
composer.addPass(bloomPass);

const smaaPass = new SMAAPass(window.innerWidth, window.innerHeight);
composer.addPass(smaaPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

setProgress(100, '準備完了');

// ---------- 昼夜の制御 ----------
let dayNight = 0.78; // 0=昼 1=夜
function applyDayNight(v) {
  dayNight = v;
  const night = v;
  // 空の色
  skyMat.uniforms.topColor.value.lerpColors(new THREE.Color(0x4a8fd6), new THREE.Color(0x070a22), night);
  skyMat.uniforms.bottomColor.value.lerpColors(new THREE.Color(0xbfd6f0), new THREE.Color(0x14193a), night);
  skyMat.uniforms.horizon.value.lerpColors(new THREE.Color(0xffd9a8), new THREE.Color(0x2a2f55), night);
  // 月/太陽の強さ
  moon.intensity = 0.35 + (1 - night) * 1.4;
  moon.color.lerpColors(new THREE.Color(0xfff2d6), new THREE.Color(0xaecbff), night);
  hemi.intensity = 0.25 + (1 - night) * 0.8;
  renderer.toneMappingExposure = 0.9 + (1 - night) * 0.45;
  // 星・月の表示
  stars.material.opacity = night;
  moonMesh.visible = night > 0.4;
  // フォグ
  scene.fog.color.lerpColors(new THREE.Color(0x9fb3d8), new THREE.Color(0x0a0c18), night);
  // 街灯 ON/OFF
  const lampIntensity = night > 0.45 ? (night * 1.0) : 0;
  for (const l of city.lampLights) l.intensity = lampIntensity * 6;
  // 窓の発光（夜ほど強く）
  scene.traverse((o) => {
    if (o.isMesh && o.material && o.material.emissiveMap) {
      o.material.emissiveIntensity = 0.15 + night * 1.4;
    }
  });
  // bloom も夜は強く
  bloomPass.strength = 0.45 + night * 0.6;
}
applyDayNight(dayNight);

// ---------- 会話システム ----------
const dialogue = document.getElementById('dialogue');
const dlgName = document.getElementById('dlg-name');
const dlgText = document.getElementById('dlg-text');
const dlgNext = document.getElementById('dlg-next');
const interactHint = document.getElementById('interact-hint');
let talking = null, dlgIndex = 0;

function nearestNPC() {
  let best = null, bestD = 3.2; // 会話可能距離
  for (const n of npcs) {
    const d = n.mesh.position.distanceTo(player.position);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function startTalk(npc) {
  if (!npc) return;
  talking = npc;
  npc.frozen = true;
  npc.faceTo(player.position);
  dlgIndex = 0;
  dlgName.textContent = npc.name;
  dlgText.textContent = npc.dialogue[0];
  dialogue.classList.remove('hidden');
  interactHint.classList.add('hidden');
}

function advanceTalk() {
  if (!talking) return;
  dlgIndex++;
  if (dlgIndex >= talking.dialogue.length) {
    endTalk();
  } else {
    dlgText.textContent = talking.dialogue[dlgIndex];
  }
}

function endTalk() {
  if (talking) talking.frozen = false;
  talking = null;
  dialogue.classList.add('hidden');
}

dlgNext.addEventListener('click', advanceTalk);
window.addEventListener('keydown', (e) => {
  if (!player.enabled) return;
  if (e.code === 'KeyE') {
    if (talking) advanceTalk();
    else startTalk(nearestNPC());
  }
});
document.getElementById('btn-talk').addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (talking) advanceTalk();
  else startTalk(nearestNPC());
}, { passive: false });

// ---------- 設定パネル ----------
document.getElementById('settings-btn').addEventListener('click', () => {
  document.getElementById('settings-panel').classList.toggle('hidden');
});
document.getElementById('close-settings').addEventListener('click', () => {
  document.getElementById('settings-panel').classList.add('hidden');
});
document.getElementById('time-slider').addEventListener('input', (e) => applyDayNight(e.target.value / 100));
let bloomOn = true, aoOn = true, shadowOn = true;
document.getElementById('toggle-bloom').addEventListener('change', (e) => { bloomOn = e.target.checked; bloomPass.enabled = bloomOn; });
document.getElementById('toggle-ao').addEventListener('change', (e) => { aoOn = e.target.checked; ssaoPass.enabled = aoOn; });
document.getElementById('toggle-shadow').addEventListener('change', (e) => {
  shadowOn = e.target.checked; renderer.shadowMap.enabled = shadowOn; moon.castShadow = shadowOn;
  scene.traverse((o) => { if (o.isMesh) { o.castShadow = shadowOn ? o.userData._cast ?? o.castShadow : false; } });
});
document.getElementById('res-slider').addEventListener('input', (e) => {
  resScale = e.target.value / 100;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * resScale);
  onResize();
});

// ---------- スタート ----------
document.getElementById('start-btn').addEventListener('click', () => {
  startScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  player.enabled = true;
  if (!isTouch) canvas.requestPointerLock?.();
});

// ローディング完了後にスタート画面へ
setTimeout(() => {
  loadingScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
}, 600);

// ---------- リサイズ ----------
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  ssaoPass.setSize(w, h);
  bloomPass.setSize(w, h);
}
window.addEventListener('resize', onResize);

// ---------- HUD更新 ----------
const fpsVal = document.getElementById('fps-val');
const timeVal = document.getElementById('time-val');
const npcVal = document.getElementById('npc-val');
npcVal.textContent = NPC_COUNT;
let fpsAccum = 0, fpsFrames = 0, fpsTimer = 0;

// ---------- メインループ ----------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  player.update(dt);
  for (const n of npcs) n.update(dt, city.colliders);

  // 月を太陽位置に追従させる影
  moon.target.position.set(player.position.x, 0, player.position.z);
  moon.position.set(player.position.x + 60, 90, player.position.z + 40);

  // 近接ヒント
  if (!talking && player.enabled) {
    const n = nearestNPC();
    if (n) { interactHint.classList.remove('hidden'); }
    else interactHint.classList.add('hidden');
  }

  // 星をゆっくり回転
  stars.rotation.y += dt * 0.005;

  composer.render();

  // FPS
  fpsTimer += dt; fpsFrames++;
  if (fpsTimer >= 0.5) {
    fpsVal.textContent = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0; fpsTimer = 0;
    // 時刻表示（昼夜スライダーを24h換算: 0.0→12時, 1.0→23時頃）
    const hourF = (12 + dayNight * 11) % 24;
    const hh = String(Math.floor(hourF)).padStart(2, '0');
    const mm = String(Math.floor((hourF % 1) * 60)).padStart(2, '0');
    timeVal.textContent = `${hh}:${mm}`;
  }
}
animate();

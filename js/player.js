import * as THREE from 'three';

// ============================================================
//  プレイヤー操作: 一人称寄りの三人称（肩越し）カメラ。
//  PC: WASD + マウスルック / モバイル: 仮想ジョイスティック + ドラッグ視点
// ============================================================

export class PlayerController {
  constructor(camera, city) {
    this.camera = camera;
    this.city = city;
    this.position = new THREE.Vector3(0, city.walkY, city.bounds * 0.7);
    this.yaw = Math.PI;          // 水平回転
    this.pitch = -0.08;          // 上下
    this.velocity = new THREE.Vector3();
    this.speed = 6.0;
    this.runMult = 1.9;
    this.eyeHeight = 1.6;
    this.radius = 0.5;

    this.keys = {};
    this.running = false;
    this.move2D = { x: 0, y: 0 };   // ジョイスティック入力 (-1..1)
    this.lookDelta = { x: 0, y: 0 };

    this.enabled = false;
    this._bindKeyboard();
    this._bindMouse();
    this._bindTouchLook();
    this._bindJoystick();
    this._bindMobileButtons();
  }

  // ----- キーボード -----
  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.running = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.running = false;
    });
  }

  // ----- マウス（ポインタロック） -----
  _bindMouse() {
    const canvas = document.getElementById('scene');
    canvas.addEventListener('click', () => {
      if (this.enabled && !document.body.classList.contains('touch')) {
        canvas.requestPointerLock?.();
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement && this.enabled) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch -= e.movementY * 0.0022;
        this._clampPitch();
      }
    });
  }

  // ----- タッチ視点（画面右半分のドラッグ） -----
  _bindTouchLook() {
    const canvas = document.getElementById('scene');
    let id = null, lx = 0, ly = 0;
    canvas.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        if (t.clientX > window.innerWidth * 0.45 && id === null) {
          id = t.identifier; lx = t.clientX; ly = t.clientY;
        }
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (id === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === id) {
          this.yaw -= (t.clientX - lx) * 0.005;
          this.pitch -= (t.clientY - ly) * 0.005;
          this._clampPitch();
          lx = t.clientX; ly = t.clientY;
        }
      }
    }, { passive: true });
    const end = (e) => { for (const t of e.changedTouches) if (t.identifier === id) id = null; };
    canvas.addEventListener('touchend', end);
    canvas.addEventListener('touchcancel', end);
  }

  // ----- 仮想ジョイスティック -----
  _bindJoystick() {
    const zone = document.getElementById('joystick-zone');
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');
    let active = null, cx = 0, cy = 0;
    const R = 50;

    zone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      active = t.identifier;
      cx = t.clientX; cy = t.clientY;
      base.style.display = 'block';
      base.style.left = (cx - 60) + 'px';
      base.style.top = (cy - 60) + 'px';
      knob.style.left = '50%'; knob.style.top = '50%';
    }, { passive: true });

    zone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === active) {
          let dx = t.clientX - cx, dy = t.clientY - cy;
          const dist = Math.hypot(dx, dy);
          if (dist > R) { dx = dx / dist * R; dy = dy / dist * R; }
          knob.style.left = (60 + dx) + 'px';
          knob.style.top = (60 + dy) + 'px';
          this.move2D.x = dx / R;
          this.move2D.y = dy / R;
        }
      }
    }, { passive: true });

    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === active) {
          active = null; this.move2D.x = 0; this.move2D.y = 0;
          base.style.display = 'none';
        }
      }
    };
    zone.addEventListener('touchend', end);
    zone.addEventListener('touchcancel', end);
  }

  _bindMobileButtons() {
    const run = document.getElementById('btn-run');
    run.addEventListener('touchstart', (e) => { e.preventDefault(); this.running = true; run.style.opacity = '0.6'; }, { passive: false });
    run.addEventListener('touchend', (e) => { e.preventDefault(); this.running = false; run.style.opacity = '1'; }, { passive: false });
  }

  _clampPitch() {
    this.pitch = Math.max(-0.9, Math.min(0.6, this.pitch));
  }

  // 移動 + 衝突
  update(dt) {
    if (!this.enabled) return;

    let fx = 0, fz = 0;
    if (this.keys['KeyW']) fz += 1;
    if (this.keys['KeyS']) fz -= 1;
    if (this.keys['KeyA']) fx -= 1;
    if (this.keys['KeyD']) fx += 1;
    // ジョイスティック
    fx += this.move2D.x;
    fz -= this.move2D.y;

    const len = Math.hypot(fx, fz);
    if (len > 1) { fx /= len; fz /= len; }

    const spd = this.speed * (this.running ? this.runMult : 1);
    // yaw方向に前進ベクトルを回転
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const moveX = (fx * cos + fz * sin) * spd * dt;
    const moveZ = (-fx * sin + fz * cos) * spd * dt;

    this._tryMove(moveX, 0);
    this._tryMove(0, moveZ);

    // 境界
    const b = this.city.bounds;
    this.position.x = Math.max(-b, Math.min(b, this.position.x));
    this.position.z = Math.max(-b, Math.min(b, this.position.z));

    this._updateCamera();
    this.walking = len > 0.05;
  }

  _tryMove(dx, dz) {
    const nx = this.position.x + dx;
    const nz = this.position.z + dz;
    for (const c of this.city.colliders) {
      if (nx > c.minX - this.radius && nx < c.maxX + this.radius &&
          nz > c.minZ - this.radius && nz < c.maxZ + this.radius) {
        return; // ブロック
      }
    }
    this.position.x = nx;
    this.position.z = nz;
  }

  _updateCamera() {
    // 一人称視点
    this.camera.position.set(this.position.x, this.eyeHeight, this.position.z);
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    const target = this.camera.position.clone().add(dir);
    this.camera.lookAt(target);
    this.forward = dir;
  }
}

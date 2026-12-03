/* =========================================================
   Hero 3D: a phone with a cracked screen that gets repaired.
   Story loop: damage reported -> repair in progress -> repaired.
   Uses Three.js r128 (global THREE). Falls back to a CSS phone.
   ========================================================= */
(function () {
  "use strict";

  var mount = document.getElementById("phone3d");
  var visual = document.getElementById("heroVisual");
  if (!mount || !visual || typeof window.THREE === "undefined") return;

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    return; // no WebGL: CSS fallback stays visible
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);
  mount.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(28, 1, 1, 60);

  /* ---------- Studio environment for reflections ---------- */
  var pmrem = new THREE.PMREMGenerator(renderer);
  var envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(
    new THREE.BoxGeometry(30, 30, 30),
    new THREE.MeshBasicMaterial({ color: 0x07080b, side: THREE.BackSide })
  ));
  function softbox(color, strength, w, h, x, y, z) {
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  }
  softbox(0xffffff, 4.0, 5, 12, -8, 2, 6);   // big key light, left
  softbox(0xffffff, 1.6, 14, 3, 0, 9, 3);    // top strip
  softbox(0xff2a35, 3.0, 4, 12, 9, 0, -2);   // red rim, right
  softbox(0x7aa2ff, 0.9, 4, 8, 7, -3, 7);    // cool fill
  scene.environment = pmrem.fromScene(envScene, 0.035).texture;
  pmrem.dispose();

  var key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(-4, 5, 6);
  scene.add(key);
  var rim = new THREE.PointLight(0xff3040, 2.2, 14);
  rim.position.set(4, -1, -3);
  scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.15));

  /* ---------- Helpers ---------- */
  function roundedRect(w, h, r) {
    var s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function flatPanel(w, h, r) {
    var g = new THREE.ShapeGeometry(roundedRect(w, h, r), 24);
    var pos = g.attributes.position, uv = g.attributes.uv;
    for (var i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
    uv.needsUpdate = true;
    return g;
  }

  /* ---------- Phone model ---------- */
  var W = 2.1, H = 4.3, R = 0.36, D = 0.17, B = 0.05;
  var FRONT = D / 2 + B, BACK = -(D / 2 + B);
  var phone = new THREE.Group();
  var rig = new THREE.Group(); // rig handles motion, phone handles impact shake
  rig.add(phone);
  scene.add(rig);

  var frameMat = new THREE.MeshPhysicalMaterial({
    color: 0x3a3e46, metalness: 0.95, roughness: 0.26,
    clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 1.25
  });
  var bodyGeo = new THREE.ExtrudeGeometry(roundedRect(W - 2 * B, H - 2 * B, R - B), {
    depth: D, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelSegments: 8, curveSegments: 28
  });
  bodyGeo.translate(0, 0, -D / 2);
  phone.add(new THREE.Mesh(bodyGeo, frameMat));

  // front black glass
  var glassBlack = new THREE.MeshPhysicalMaterial({ color: 0x030304, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  var front = new THREE.Mesh(flatPanel(W - 0.05, H - 0.05, R - 0.025), glassBlack);
  front.position.z = FRONT + 0.002;
  phone.add(front);

  // display (canvas texture)
  var SW = W - 0.17, SH = H - 0.17, SR = R - 0.085;
  var CW = 600, CH = Math.round(600 * SH / SW);
  var canvas = document.createElement("canvas");
  canvas.width = CW; canvas.height = CH;
  var ctx = canvas.getContext("2d");
  var screenTex = new THREE.CanvasTexture(canvas);
  screenTex.encoding = THREE.sRGBEncoding;
  screenTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  var display = new THREE.Mesh(flatPanel(SW, SH, SR), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  display.position.z = FRONT + 0.004;
  phone.add(display);

  // glossy reflection layer on top of the display
  var sheen = new THREE.Mesh(flatPanel(W - 0.05, H - 0.05, R - 0.025), new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.07, depthWrite: false, envMapIntensity: 2.5
  }));
  sheen.position.z = FRONT + 0.006;
  phone.add(sheen);

  // back glass (brand red)
  var backMat = new THREE.MeshPhysicalMaterial({ color: 0x8e1219, metalness: 0.1, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12 });
  var back = new THREE.Mesh(flatPanel(W - 0.05, H - 0.05, R - 0.025), backMat);
  back.rotation.y = Math.PI;
  back.position.z = BACK - 0.002;
  phone.add(back);

  // camera bump
  var bumpGeo = new THREE.ExtrudeGeometry(roundedRect(0.92, 0.92, 0.25), {
    depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4, curveSegments: 16
  });
  var bump = new THREE.Mesh(bumpGeo, new THREE.MeshPhysicalMaterial({ color: 0x7a0f15, metalness: 0.2, roughness: 0.2, clearcoat: 1 }));
  var bumpX = W / 2 - 0.62, bumpY = H / 2 - 0.62;
  bump.rotation.y = Math.PI;
  bump.position.set(bumpX, bumpY, BACK - 0.002);
  phone.add(bump);

  var lensGlass = new THREE.MeshPhysicalMaterial({ color: 0x050608, metalness: 0.3, roughness: 0.05, clearcoat: 1 });
  var ringGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.06, 40);
  var glassGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.062, 40);
  [[0.2, 0.2], [0.2, -0.2], [-0.2, 0]].forEach(function (o) {
    var ring = new THREE.Mesh(ringGeo, frameMat);
    var lens = new THREE.Mesh(glassGeo, lensGlass);
    [ring, lens].forEach(function (m) {
      m.rotation.x = Math.PI / 2;
      m.position.set(bumpX + o[0], bumpY + o[1], BACK - 0.085);
      phone.add(m);
    });
  });

  // side buttons
  var btnGeo = new THREE.BoxGeometry(0.035, 1, 0.07);
  function sideButton(x, y, len) {
    var b = new THREE.Mesh(btnGeo, frameMat);
    b.scale.y = len;
    b.position.set(x, y, 0);
    phone.add(b);
  }
  sideButton(W / 2 + 0.012, 0.75, 0.6);
  sideButton(-W / 2 - 0.012, 1.05, 0.3);
  sideButton(-W / 2 - 0.012, 0.55, 0.45);

  /* ---------- Screen content ---------- */
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  var rand = rng(911);

  // crack pattern (deterministic)
  var cracks = [];
  var icx = CW * 0.66, icy = CH * 0.36;
  var N = 16;
  for (var i = 0; i < N; i++) {
    var a = (i / N) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    var len = 220 + rand() * 760, d = 0, x = icx, y = icy, pts = [[x, y]];
    while (d < len) {
      var step = 26 + rand() * 54;
      a += (rand() - 0.5) * 0.45;
      x += Math.cos(a) * step; y += Math.sin(a) * step; d += step;
      pts.push([x, y]);
      if (rand() < 0.2) {
        var ba = a + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), bx = x, by = y, bl = 50 + rand() * 150, bd = 0, br = [[bx, by]];
        while (bd < bl) { var s = 18 + rand() * 36; ba += (rand() - 0.5) * 0.6; bx += Math.cos(ba) * s; by += Math.sin(ba) * s; bd += s; br.push([bx, by]); }
        cracks.push({ pts: br, w: 1.3 });
      }
    }
    cracks.push({ pts: pts, w: 2.2 });
  }
  [46, 104, 180].forEach(function (rad) {
    for (var k = 0; k < N; k++) {
      if (rand() < 0.6) {
        var a1 = (k / N) * Math.PI * 2, a2 = ((k + 1) / N) * Math.PI * 2;
        var r1 = rad * (0.85 + rand() * 0.3), r2 = rad * (0.85 + rand() * 0.3);
        cracks.push({ pts: [[icx + Math.cos(a1) * r1, icy + Math.sin(a1) * r1], [icx + Math.cos(a2) * r2, icy + Math.sin(a2) * r2]], w: 1.2 });
      }
    }
  });

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  var FONT = "Inter, 'Segoe UI', system-ui, sans-serif";
  var HEAD = "'Bricolage Grotesque', Inter, system-ui, sans-serif";

  function drawCracks() {
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    var g = ctx.createRadialGradient(icx, icy, 0, icx, icy, 110);
    g.addColorStop(0, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(icx - 120, icy - 120, 240, 240);
    for (var pass = 0; pass < 2; pass++) {
      for (var c = 0; c < cracks.length; c++) {
        var p = cracks[c].pts;
        ctx.beginPath();
        ctx.moveTo(p[0][0], p[0][1]);
        for (var j = 1; j < p.length; j++) ctx.lineTo(p[j][0], p[j][1]);
        if (pass === 0) { ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = cracks[c].w + 2.5; }
        else { ctx.strokeStyle = "rgba(235,240,255,0.85)"; ctx.lineWidth = cracks[c].w; }
        ctx.stroke();
      }
    }
  }

  function check(x, y, ok, pending) {
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, Math.PI * 2);
    ctx.fillStyle = pending ? "rgba(255,255,255,0.08)" : ok ? "#14A44D" : "rgba(227,38,47,0.9)";
    ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    if (pending) {
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.arc(x, y, 7, 0, Math.PI * 1.4);
    } else if (ok) {
      ctx.moveTo(x - 7, y + 1); ctx.lineTo(x - 2, y + 6); ctx.lineTo(x + 8, y - 6);
    } else {
      ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6);
    }
    ctx.stroke();
  }

  // phase: 0 = damaged, 1 = repairing, 2 = repaired; p = repair progress 0..1
  function drawScreen(phase, p) {
    // wallpaper
    var bg = ctx.createLinearGradient(0, 0, 0, CH);
    bg.addColorStop(0, "#161A25");
    bg.addColorStop(1, "#08090D");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CW, CH);
    var glowColor = phase === 2 ? "20,164,77" : phase === 1 ? "245,165,36" : "227,38,47";
    var gl = ctx.createRadialGradient(CW * 0.5, CH * 0.1, 0, CW * 0.5, CH * 0.1, CW * 0.95);
    gl.addColorStop(0, "rgba(" + glowColor + ",0.42)");
    gl.addColorStop(1, "rgba(" + glowColor + ",0)");
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, CW, CH);

    // status bar + dynamic island
    ctx.fillStyle = "#fff";
    ctx.font = "600 28px " + FONT;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("9:41", 62, 58);
    for (var b = 0; b < 4; b++) { ctx.globalAlpha = b < 3 ? 1 : 0.35; rr(CW - 170 + b * 11, 66 - (b + 1) * 5, 7, (b + 1) * 5 + 2, 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    rr(CW - 112, 46, 50, 24, 7); ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = phase === 2 ? "#4ADE80" : "#fff";
    rr(CW - 108, 50, phase === 2 ? 42 : 26, 16, 4); ctx.fill();
    ctx.fillStyle = "#000";
    rr(CW / 2 - 92, 30, 184, 54, 27); ctx.fill();

    // lock screen clock
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = "500 28px " + FONT;
    ctx.fillText("Thursday, December 3", CW / 2, 172);
    ctx.fillStyle = "#fff";
    ctx.font = "700 170px " + HEAD;
    ctx.fillText("9:41", CW / 2, 290);

    // notification card
    var nx = 36, ny = 420, nw = CW - 72, nh = phase === 1 ? 210 : 186;
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    rr(nx, ny, nw, nh, 36); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.lineWidth = 2; ctx.stroke();
    // app icon
    ctx.fillStyle = "#E3262F";
    rr(nx + 26, ny + 26, 58, 58, 15); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(nx + 49, ny + 37, 12, 36);
    ctx.fillRect(nx + 37, ny + 49, 36, 12);
    ctx.textAlign = "left";
    ctx.font = "600 21px " + FONT;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText("911 PHONE REPAIR", nx + 104, ny + 44);
    ctx.textAlign = "right";
    ctx.fillText("now", nx + nw - 28, ny + 44);
    ctx.textAlign = "left";
    var title = ["Screen damage reported", "Repair in progress", "Repair complete"][phase];
    var body = ["Technician on the way · ETA 25 min", "Replacing display — " + Math.round(p * 100) + "%", "Tested & working · Warranty active"][phase];
    ctx.font = "700 30px " + FONT;
    ctx.fillStyle = "#fff";
    ctx.fillText(title, nx + 104, ny + 84);
    ctx.font = "500 25px " + FONT;
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fillText(body, nx + 104, ny + 126);
    if (phase === 1) {
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      rr(nx + 104, ny + 160, nw - 132, 12, 6); ctx.fill();
      var pg = ctx.createLinearGradient(nx + 104, 0, nx + nw - 28, 0);
      pg.addColorStop(0, "#F5A524"); pg.addColorStop(1, "#4ADE80");
      ctx.fillStyle = pg;
      rr(nx + 104, ny + 160, Math.max(12, (nw - 132) * p), 12, 6); ctx.fill();
    }

    // diagnostics card
    var dy = ny + nh + 22, dh = 290;
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    rr(nx, dy, nw, dh, 36); ctx.fill();
    ctx.font = "600 21px " + FONT;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("DEVICE CHECK", nx + 30, dy + 46);
    var rows = ["Display", "Touch", "Battery"];
    for (var r = 0; r < rows.length; r++) {
      var ry = dy + 104 + r * 66;
      ctx.font = "600 28px " + FONT;
      ctx.fillStyle = "#fff";
      ctx.textAlign = "left";
      ctx.fillText(rows[r], nx + 30, ry);
      var ok, pending = false, label;
      if (r === 2) { ok = true; label = "OK"; }
      else if (phase === 0) { ok = false; label = "Damaged"; }
      else if (phase === 2) { ok = true; label = "OK"; }
      else { var thr = r === 0 ? 0.55 : 0.92; ok = p >= thr; pending = !ok; label = ok ? "OK" : "Checking"; }
      ctx.textAlign = "right";
      ctx.font = "500 24px " + FONT;
      ctx.fillStyle = pending ? "rgba(255,255,255,0.5)" : ok ? "#4ADE80" : "#FF6B72";
      ctx.fillText(label, nx + nw - 76, ry);
      check(nx + nw - 44, ry, ok, pending);
      if (r < rows.length - 1) {
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(nx + 30, ry + 33, nw - 60, 2);
      }
    }

    // big status (repaired)
    if (phase === 2) {
      var sy = dy + dh + 70;
      ctx.textAlign = "center";
      ctx.beginPath(); ctx.arc(CW / 2, sy, 40, 0, Math.PI * 2); ctx.fillStyle = "#14A44D"; ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(CW / 2 - 16, sy + 1); ctx.lineTo(CW / 2 - 4, sy + 13); ctx.lineTo(CW / 2 + 18, sy - 11); ctx.stroke();
      ctx.font = "700 34px " + HEAD;
      ctx.fillStyle = "#fff";
      ctx.fillText("Good as new", CW / 2, sy + 82);
    }

    // lock screen bottom buttons + home bar
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.arc(100, CH - 150, 42, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(CW - 100, CH - 150, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    rr(CW / 2 - 80, CH - 34, 160, 9, 5); ctx.fill();

    // cracks: full when damaged, only below the scan line while repairing
    if (phase === 0) {
      drawCracks();
    } else if (phase === 1) {
      var scanY = p * CH;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, scanY, CW, CH - scanY); ctx.clip();
      drawCracks();
      ctx.restore();
      var sg = ctx.createLinearGradient(0, scanY - 90, 0, scanY);
      sg.addColorStop(0, "rgba(74,222,128,0)");
      sg.addColorStop(1, "rgba(74,222,128,0.35)");
      ctx.fillStyle = sg;
      ctx.fillRect(0, scanY - 90, CW, 90);
      ctx.fillStyle = "#B9F8CF";
      ctx.fillRect(0, scanY - 3, CW, 4);
    }

    screenTex.needsUpdate = true;
  }

  /* ---------- Layout ---------- */
  function resize() {
    var w = mount.clientWidth || 1, h = mount.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    var t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    var zH = (H * 1.18 / 2) / t;
    var zW = (W * 1.9 / 2) / (t * camera.aspect);
    camera.position.set(0, 0, Math.max(zH, zW));
    camera.lookAt(0, 0, 0);
    if (reduceMotion) render();
  }

  /* ---------- Interaction ---------- */
  var pointer = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
  var dragging = false, dragStartX = 0, dragBase = 0, dragRot = 0;

  visual.addEventListener("pointermove", function (e) {
    var r = visual.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    if (dragging) dragRot = dragBase + (e.clientX - dragStartX) * 0.012;
  });
  visual.addEventListener("pointerleave", function () { pointer.x = 0; pointer.y = 0; });
  mount.addEventListener("pointerdown", function (e) {
    dragging = true; dragStartX = e.clientX; dragBase = dragRot;
    try { mount.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  function endDrag() { dragging = false; }
  mount.addEventListener("pointerup", endDrag);
  mount.addEventListener("pointercancel", endDrag);
  mount.addEventListener("pointermove", function (e) {
    if (dragging) dragRot = dragBase + (e.clientX - dragStartX) * 0.012;
  });

  /* ---------- Loop ---------- */
  var CYCLE = 10, T_DAMAGE = 2.8, T_REPAIR = 3.4; // seconds
  var lastPhase = -1, frame = 0, start = performance.now(), running = false, visible = true;

  function emit(phase) {
    window.dispatchEvent(new CustomEvent("repairphase", { detail: { phase: phase } }));
  }

  function render() { renderer.render(scene, camera); }

  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick);
    var time = (now - start) / 1000;
    var t = time % CYCLE;
    var phase = t < T_DAMAGE ? 0 : t < T_DAMAGE + T_REPAIR ? 1 : 2;
    var p = phase === 1 ? (t - T_DAMAGE) / T_REPAIR : phase === 2 ? 1 : 0;
    p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // ease in-out

    if (phase !== lastPhase) { drawScreen(phase, p); emit(phase); lastPhase = phase; }
    else if (phase === 1 && (frame++ % 2 === 0)) drawScreen(phase, p);

    // gentle idle motion + pointer tilt + drag
    tilt.x += (pointer.y * 0.18 - tilt.x) * 0.06;
    tilt.y += (pointer.x * 0.35 - tilt.y) * 0.06;
    if (!dragging) dragRot *= 0.94;
    rig.rotation.y = -0.32 + Math.sin(time * 0.45) * 0.22 + tilt.y + dragRot;
    rig.rotation.x = 0.06 + Math.sin(time * 0.6) * 0.04 + tilt.x;
    rig.rotation.z = 0.06;
    rig.position.y = Math.sin(time * 0.9) * 0.06;

    // small "impact" shake when the damage happens
    if (t < 0.35) {
      var k = 1 - t / 0.35;
      phone.position.x = Math.sin(t * 90) * 0.05 * k;
      phone.rotation.z = Math.sin(t * 70) * 0.03 * k;
    } else { phone.position.x = 0; phone.rotation.z = 0; }

    render();
  }

  function setRunning(on) {
    if (reduceMotion) return;
    if (on && !running) { running = true; requestAnimationFrame(tick); }
    else if (!on) running = false;
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      setRunning(visible && !document.hidden);
    }, { threshold: 0.05 }).observe(visual);
  }
  document.addEventListener("visibilitychange", function () { setRunning(visible && !document.hidden); });

  window.addEventListener("resize", resize);
  resize();

  if (reduceMotion) {
    rig.rotation.set(0.06, -0.3, 0.06);
    drawScreen(2, 1);
    emit(2);
    render();
  } else {
    drawScreen(0, 0);
    setRunning(true);
  }

  // redraw once web fonts are ready so the screen text uses them
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { lastPhase = -1; if (reduceMotion) { drawScreen(2, 1); render(); } });
  }

  visual.classList.add("webgl-ready");
})();

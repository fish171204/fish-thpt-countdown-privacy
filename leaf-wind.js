/*
 * Lá bay theo gió, vẽ bằng canvas. Canvas nằm trên video nền, dưới nội dung,
 * không chặn thao tác. Chỉnh số lá, sức gió, màu ở phần CẤU HÌNH.
 */
(function () {
  'use strict';

  // ===== CẤU HÌNH =====
  var DENSITY = 1 / 26000;          // số lá trên mỗi px² màn hình
  var MAX_LEAVES = 60;
  var WIND = 70;                    // tốc độ gió nền (px/giây)
  var GUST = 130;                   // cơn gió mạnh thêm tối đa
  var COLORS = ['#a9cf7a', '#86b85f', '#c9d96f', '#e7b65a', '#d98a4e'];

  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;';
  var bg = document.querySelector('.bg-wrap');
  if (bg) bg.insertAdjacentElement('afterend', canvas);
  else document.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var W = 0, H = 0, leaves = [], last = 0, time = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function newLeaf(fromEdge) {
    var depth = rand(0.45, 1);      // xa (nhỏ, chậm, mờ) → gần (to, nhanh, rõ)
    var fromTop = Math.random() < 0.6;
    return {
      x: fromEdge ? (fromTop ? rand(-W * 0.3, W) : -30) : rand(0, W),
      y: fromEdge ? (fromTop ? -30 : rand(0, H * 0.7)) : rand(0, H),
      depth: depth,
      size: rand(9, 17) * depth,
      fall: rand(28, 60) * depth,
      angle: rand(0, Math.PI * 2),
      spin: rand(-2.2, 2.2),
      flip: rand(0, Math.PI * 2),
      flipSpeed: rand(1.5, 4),
      sway: rand(0, Math.PI * 2),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    };
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = Math.min(MAX_LEAVES, Math.round(W * H * DENSITY));
    while (leaves.length < n) leaves.push(newLeaf(false));
    leaves.length = n;
  }

  function drawLeaf(l) {
    var s = l.size;
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(l.angle);
    // Lật lá quanh trục dọc để trông như xoay trong không khí.
    ctx.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(l.flip)));
    ctx.globalAlpha = 0.35 + 0.6 * l.depth;

    ctx.fillStyle = l.color;
    ctx.beginPath();
    ctx.moveTo(-s, 0);
    ctx.quadraticCurveTo(-s * 0.2, -s * 0.85, s, 0);
    ctx.quadraticCurveTo(-s * 0.2, s * 0.85, -s, 0);
    ctx.fill();

    ctx.strokeStyle = 'rgba(40,60,30,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-s * 1.35, 0);       // cuống
    ctx.lineTo(s * 0.8, 0);         // gân giữa
    ctx.stroke();
    ctx.restore();
  }

  function frame(now) {
    var dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now;
    time += dt;
    // Gió lên xuống theo hai nhịp chồng nhau nên không lặp đều.
    var gust = Math.max(0, Math.sin(time * 0.45) + Math.sin(time * 1.13) * 0.5) / 1.5 * GUST;

    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < leaves.length; i++) {
      var l = leaves[i];
      l.sway += dt * 1.8;
      l.x += (WIND + gust) * l.depth * dt + Math.sin(l.sway) * 18 * dt;
      l.y += (l.fall + Math.cos(l.sway * 0.7) * 22 - gust * 0.12) * dt;
      l.angle += l.spin * (1 + gust / GUST) * dt;
      l.flip += l.flipSpeed * dt;
      if (l.x > W + 40 || l.y > H + 40) leaves[i] = newLeaf(true);
      drawLeaf(leaves[i]);
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  // Trình duyệt tự dừng requestAnimationFrame khi tab bị ẩn nên không tốn pin.
  requestAnimationFrame(frame);
})();

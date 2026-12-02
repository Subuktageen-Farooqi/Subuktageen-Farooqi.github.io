(() => {
  "use strict";

  const canvas = document.querySelector(".copper-dust");
  const hero = canvas?.closest(".hero");
  const context = canvas?.getContext("2d");
  if (!hero || !context) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const depthSpan = 148;
  const lanes = [-59, -40, -27, -16, -7, 2, 9, 18, 33, 52];
  const palette = ["#ff7041", "#ff935d", "#ffc09a", "#dc6137", "#ffd3ad"];
  let seed = 1971;

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function createDust(count, haze) {
    return Array.from({ length: count }, () => {
      const lane = Math.floor(random() * lanes.length);
      const depth = random() * depthSpan;
      const spread = (random() + random() - 1) * (haze ? 13 : 20);
      return {
        x: lanes[lane] + spread
          + 12 * Math.sin(depth * .042 + lane * .19)
          + 4 * Math.cos(depth * .019 - lane * .28),
        y: (random() + random() - 1) * (haze ? 1.3 : 1.75),
        depth,
        size: haze ? 7 + random() * 11 : .025 + random() ** 3 * .13,
        brightness: haze ? .045 + random() * .12 : .15 + random() * .62,
        color: Math.floor(random() * palette.length)
      };
    });
  }

  function createGlow(color) {
    const stamp = document.createElement("canvas");
    stamp.width = stamp.height = 96;
    const paint = stamp.getContext("2d");
    const light = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
    light.addColorStop(0, color);
    light.addColorStop(.32, color + "88");
    light.addColorStop(.7, color + "27");
    light.addColorStop(1, color + "00");
    paint.fillStyle = light;
    paint.fillRect(0, 0, 96, 96);
    return stamp;
  }

  const haze = createDust(230, true);
  const particles = createDust(1350, false);
  const glows = palette.map(createGlow);
  let width = 0;
  let height = 0;
  let deviceScale = 1;
  let travel = 0;
  let frame = 0;
  let lastFrame = 0;
  let onScreen = true;

  function smoothstep(start, end, value) {
    const amount = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return amount * amount * (3 - 2 * amount);
  }

  function paintDust(specks, focalLength, cameraHeight, cameraX, isHaze) {
    const count = isHaze ? specks.length : width < 620 ? 800 : specks.length;
    for (let index = 0; index < count; index++) {
      const speck = specks[index];
      // The camera advances along the plane. Wrapped points fade out before they reenter.
      const z = (speck.depth - travel + depthSpan) % depthSpan + 2;
      const perspective = focalLength / z;
      const x = (speck.x - cameraX) * perspective;
      const y = (cameraHeight - speck.y) * perspective;
      if (Math.abs(x) > width * 1.2 || y > height * .9) continue;
      const fade = smoothstep(3, 13, z) * (1 - smoothstep(113, 150, z));
      const band = .54 + .46 * Math.cos(speck.x * .073 - z * .063);
      const brightness = speck.brightness * fade * band;
      if (brightness < .008) continue;

      if (isHaze) {
        const span = Math.min(width * .52, speck.size * perspective * 2.6);
        const thickness = Math.min(height * .14, Math.max(5, span * .145));
        context.globalAlpha = brightness;
        context.drawImage(glows[speck.color], x - span / 2, y - thickness / 2, span, thickness);
      } else {
        const radius = Math.min(2.55, Math.max(.44, speck.size * perspective));
        context.globalAlpha = brightness;
        context.fillStyle = palette[speck.color];
        if (radius < 1) {
          context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        } else {
          context.beginPath();
          context.ellipse(x, y, radius * 1.28, radius * .68, Math.atan2(y, x), 0, Math.PI * 2);
          context.fill();
        }
      }
    }
  }

  function draw() {
    if (!width || !height) return;
    const mobile = width < 620;
    const focalLength = Math.max(width * .59, height * .98);
    const cameraHeight = 3.7 + Math.sin(travel * .041) * .24;
    const cameraX = Math.sin(travel * .047) * 2.2;
    context.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
    context.clearRect(0, 0, width, height);
    context.save();
    context.translate(width * (mobile ? .70 : .76), height * (mobile ? .54 : .45));
    context.rotate(-.115);
    context.globalCompositeOperation = "screen";
    paintDust(haze, focalLength, cameraHeight, cameraX, true);
    paintDust(particles, focalLength, cameraHeight, cameraX, false);
    context.restore();
  }

  function resize() {
    const bounds = hero.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    if (!width || !height) return;
    deviceScale = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1200000 / (width * height)));
    canvas.width = Math.round(width * deviceScale);
    canvas.height = Math.round(height * deviceScale);
    draw();
  }

  function animate(timestamp) {
    if (lastFrame) travel = (travel + Math.min(.04, (timestamp - lastFrame) / 1000) * 5.4) % depthSpan;
    lastFrame = timestamp;
    draw();
    frame = requestAnimationFrame(animate);
  }

  function syncMotion() {
    const shouldMove = !reducedMotion.matches && !document.hidden && onScreen;
    if (shouldMove && !frame) {
      lastFrame = 0;
      frame = requestAnimationFrame(animate);
    } else if (!shouldMove && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  resize();
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(hero);
  else window.addEventListener("resize", resize, { passive: true });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      syncMotion();
    }).observe(hero);
  }
  reducedMotion.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", syncMotion);
  syncMotion();
})();

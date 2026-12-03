const radians = Math.PI / 180;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function beamTheory({ length, width, height, load, modulus }) {
  const inertia = width * height ** 3 / 12;
  const elasticModulus = modulus * 1000;
  return {
    displacement: load * length ** 3 / (3 * elasticModulus * inertia),
    stress: load * length * height / (2 * inertia),
  };
}

export function cantileverViewer(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { show() {}, camera() {} };
  const initial = { yaw: -24 * radians, pitch: 30 * radians, zoom: 1 };
  const orbit = { ...initial };
  let project;
  let mode;
  let drag;
  let frame;

  function render() {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!project || !w || !h) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * pixelRatio);
    canvas.height = Math.round(h * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const { length, width, height, load } = project;
    const { yaw, pitch, zoom } = orbit;
    const range = Math.max(length, width, height);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const base = h * .46;
    const bending = mode === "deflection" && load > 0;
    const extraHeight = bending ? range * .21 : 0;
    const spanX = Math.abs(cy) * length + Math.abs(sy) * width;
    const spanY = sp * (Math.abs(sy) * length + Math.abs(cy) * width) + cp * (height + extraHeight);
    const scale = Math.min(w * .66 / spanX, h * .59 / spanY, h * 1.04 / range) * zoom;

    function projectPoint([x, y, z]) {
      const dx = x - length / 2;
      const depth = dx * sy + y * cy;
      return [w / 2 + scale * (dx * cy - y * sy),
        base + scale * (depth * sp - z * cp), depth * cp + z * sp];
    }

    function line(points, stroke, lineWidth = 1, dash = []) {
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash(dash);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function label(s, x, y, color, align = "left") {
      ctx.font = "11px Consolas, monospace";
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(s, x, y);
    }

    const bg = ctx.createRadialGradient(w * .53, h * .43, 12, w * .53, h * .43, w * .69);
    bg.addColorStop(0, "#2a3735");
    bg.addColorStop(1, "#181d1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const spacing = range / 10;
    const floor = -height / 2 - range * .22;
    for (let i = -19; i <= 19; i++) {
      const color = i % 5 === 0 ? "#60716b45" : "#60716b28";
      const offset = i * spacing;
      line([projectPoint([length / 2 + offset, -range * 1.9, floor]), projectPoint([length / 2 + offset, range * 1.9, floor])], color);
      line([projectPoint([length / 2 - range * 1.9, offset, floor]), projectPoint([length / 2 + range * 1.9, offset, floor])], color);
    }

    const divisions = bending ? 24 : 1;
    const faces = [];
    const point = (x, y, z) => {
      const t = x / length;
      const drop = bending ? range * .21 * t ** 2 * (3 - t) / 2 : 0;
      return projectPoint([x, y, z - drop]);
    };
    const section = x => [point(x, -width / 2, -height / 2), point(x, width / 2, -height / 2),
      point(x, width / 2, height / 2), point(x, -width / 2, height / 2)];
    const sides = ["#415e58", "#567c72", "#8daea0", "#66897e"];
    const depthOf = pts => pts.reduce((sum, p) => sum + p[2], 0) / pts.length;
    const face = (pts, fill, edge) => faces.push({ pts, fill, edge, depth: depthOf(pts) });
    for (let j = 0; j < divisions; j++) {
      const a = section(j * length / divisions);
      const b = section((j + 1) * length / divisions);
      sides.forEach((color, k) => {
        const next = (k + 1) % 4;
        const t = (j + .5) / divisions;
        const fill = bending ? `hsl(${175 - 142 * t ** 1.4} ${30 + 40 * t}% ${[30, 40, 56, 39][k] + 10 * t}%)` : color;
        face([a[k], b[k], b[next], a[next]], fill, bending ? fill : "#bfd7c985");
      });
      if (j === 0) face(a, mode === "setup" ? "#88c8ac" : "#5d8779", "#c4e3d2");
      if (j === divisions - 1) face(b, mode === "setup" ? "#eeaa79" : "#53796e", "#c4e3d2");
    }
    faces.sort((a, b) => a.depth - b.depth);
    for (const { pts, fill, edge } of faces) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = bending ? 1 : .9;
      ctx.stroke();
    }

    if (mode === "setup") {
      const support = projectPoint([0, 0, height / 2]);
      const [tx, ty] = projectPoint([length, 0, height / 2]);
      line([[support[0], support[1]], [support[0] - 14, support[1] - 25]], "#9ad3b9");
      label("FIXED", support[0] - 17, support[1] - 32, "#bee7d4", "center");
      line([[tx, ty - 43], [tx, ty - 5]], "#efa777", 2);
      line([[tx - 5, ty - 11], [tx, ty - 5], [tx + 5, ty - 11]], "#efa777", 2);
      label(`${load} N`, tx, ty - 52, "#ffd1ac", "center");
    } else if (mode === "geometry") {
      const offset = -height / 2 - range * .075;
      const a = projectPoint([0, width * .62, offset]);
      const b = projectPoint([length, width * .62, offset]);
      line([a, b], "#b3c6bbad");
      for (const p of [a, b]) line([[p[0], p[1] - 4], [p[0], p[1] + 4]], "#b3c6bbad");
      label(`${length} mm`, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 12, "#e2e9dc", "center");
    } else if (bending) {
      line([projectPoint([0, 0, height * .6]), projectPoint([length, 0, height * .6])], "#c2d0ca88", 1, [5, 4]);
    }

    const origin = [30, h - 29];
    const axes = [["X", [1, 0, 0], "#efa777"], ["Y", [0, 1, 0], "#a2ceae"], ["Z", [0, 0, 1], "#a8c2d4"]];
    const center = projectPoint([length / 2, 0, 0]);
    for (const [name, vector, color] of axes) {
      const end = projectPoint([length / 2 + vector[0], vector[1], vector[2]]);
      const dx = (end[0] - center[0]) * 17 / scale;
      const dy = (end[1] - center[1]) * 17 / scale;
      line([origin, [origin[0] + dx, origin[1] + dy]], color, 1.4);
      label(name, origin[0] + dx * 1.5, origin[1] + dy * 1.5, color, "center");
    }
  }

  function queueRender() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      render();
    });
  }

  function camera(action) {
    switch (action) {
      case "in": orbit.zoom = clamp(orbit.zoom * 1.18, .55, 2.4); break;
      case "out": orbit.zoom = clamp(orbit.zoom / 1.18, .55, 2.4); break;
      case "left": orbit.yaw -= .14; break;
      case "right": orbit.yaw += .14; break;
      case "up": orbit.pitch = clamp(orbit.pitch + .1, .12, 1.2); break;
      case "down": orbit.pitch = clamp(orbit.pitch - .1, .12, 1.2); break;
      case "reset": Object.assign(orbit, initial); break;
    }
    queueRender();
  }

  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    orbit.yaw += (event.clientX - drag.x) * .009;
    orbit.pitch = clamp(orbit.pitch + (event.clientY - drag.y) * .008, .12, 1.2);
    drag.x = event.clientX;
    drag.y = event.clientY;
    queueRender();
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  canvas.addEventListener("keydown", event => {
    const action = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", "+": "in", "=": "in", "-": "out", Home: "reset" }[event.key];
    if (!action) return;
    event.preventDefault();
    camera(action);
  });
  new ResizeObserver(queueRender).observe(canvas);

  return {
    show(model, view) {
      project = model;
      mode = view;
      queueRender();
    },
    camera,
  };
}

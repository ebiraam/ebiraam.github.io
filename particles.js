// A WebGL particle scene. The same points form a portrait, then one shape for each
// "what I do" panel, and scrolling moves them from one shape to the next.

const SIZE = 400; // shapes are drawn on a 400 × 400 canvas, then turned into points

const vertexShader = `
attribute vec3 a, b, ca, cb;
attribute float s;
uniform float t, time, intro, px, calm;
uniform vec2 mouse, turn, fit;
varying vec3 color;
void main() {
  float d = clamp(t * 1.6 - s * 0.6, 0.0, 1.0);
  float e = d * d * (3.0 - 2.0 * d);
  vec3 p = mix(a, b, e);
  vec3 wild = vec3(sin(s * 911.0 + time * 0.5), cos(s * 577.0 + time * 0.4), sin(s * 337.0));
  p += wild * sin(3.14159 * e) * 0.32;
  float arrive = clamp(intro * 1.7 - s * 0.7, 0.0, 1.0);
  p = mix(wild * vec3(1.9, 1.5, 1.0), p, 1.0 - pow(1.0 - arrive, 4.0));
  p.xy += (1.0 - calm) * 0.005 * vec2(sin(time * 1.3 + s * 90.0), cos(time * 1.1 + s * 70.0));
  float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
  p = vec3(p.x * cy + p.z * sy, p.y, p.z * cy - p.x * sy);
  p = vec3(p.x, p.y * cx - p.z * sx, p.z * cx + p.y * sx);
  float near = 1.0 / (1.0 - p.z * 0.32);
  vec2 q = p.xy * near;
  vec2 away = q - mouse;
  float l = length(away);
  q += away / max(l, 0.001) * 0.13 * smoothstep(0.3, 0.0, l);
  gl_Position = vec4(q * fit, clamp(-p.z * 0.4, -0.9, 0.9), 1.0);
  gl_PointSize = px * near * (0.75 + 0.5 * fract(s * 13.0));
  color = mix(ca, cb, e);
}`;

const fragmentShader = `
precision mediump float;
varying vec3 color;
void main() {
  if (length(gl_PointCoord - 0.5) > 0.5) discard;
  gl_FragColor = vec4(color, 1.0);
}`;

function palette(dark) {
  return dark
    ? { ink: "#e6ecf5", blue: "#5f8fff", sky: "#7fd0ff", warm: "#ff8a5c", faint: "#74859c" }
    : { ink: "#17212e", blue: "#1f5bff", sky: "#58b4f5", warm: "#f2643a", faint: "#93a3b6" };
}

function surface() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  return canvas.getContext("2d", { willReadFrequently: true });
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Pick exactly `count` points, repeating some if the shape has fewer.
function pack(points, count) {
  shuffle(points);
  const position = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const p = points[i % points.length];
    position.set([p[0], p[1], p[2]], i * 3);
    color.set([p[3], p[4], p[5]], i * 3);
  }
  return { position, color };
}

// Replace the white ring around the photo with the blue behind the person.
async function cutOut(image) {
  await image.decode();
  const canvas = document.createElement("canvas");
  const size = (canvas.width = canvas.height = image.naturalWidth);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const picture = ctx.getImageData(0, 0, size, size);
  const { data } = picture;
  const sample = (x) => data.slice((Math.round(size * 0.45) * size + Math.round(size * x)) * 4).slice(0, 3);
  const left = sample(0.15), right = sample(0.85);
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % size, y = Math.floor(i / 4 / size);
    const radius = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
    if (radius < 0.735) continue;
    const white = Math.min(data[i], data[i + 1], data[i + 2]) / 255;
    const cover = Math.min(1, Math.max(0, (white - 0.32) / 0.3));
    const across = Math.min(1, Math.max(0, (x / size - 0.15) / 0.7));
    for (let c = 0; c < 3; c++) data[i + c] += (left[c] + (right[c] - left[c]) * across - data[i + c]) * cover;
    data[i + 3] = 255 * Math.min(1, Math.max(0, (0.98 - radius) * size / 3));
  }
  ctx.putImageData(picture, 0, 0);
  image.src = canvas.toDataURL();
  await image.decode();
}

function portrait(image, dark) {
  const ctx = surface();
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
  const points = [];
  const half = SIZE / 2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const radius = Math.hypot(x - half, y - half);
      if (radius > half - 5) continue;
      // The face gets most of the points, so it stays recognisable.
      const face = ((x - 201) / 56) ** 2 + ((y - 118) / 88) ** 2 < 1;
      if (!face && Math.random() > 0.3) continue;
      const i = (y * SIZE + x) * 4;
      if (data[i + 3] < 200) continue;
      let [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
      const backdrop = b > 0.85 && g > 0.6 && r < 0.62;
      if (backdrop && Math.random() > 0.16) continue;
      const light = 0.3 * r + 0.59 * g + 0.11 * b;
      if (dark && light < 0.22 && (!face || y < 75)) {
        const lift = 0.17 + light;
        [r, g, b] = [lift * 0.95, lift * 1.12, lift * 1.45];
      }
      points.push([x / half - 1, 1 - y / half, backdrop ? -0.25 : light * 0.25, r, g, b]);
    }
  }
  return points;
}

// Draw each layer separately so it can sit at its own depth.
function layered(layers) {
  const points = [];
  for (const [depth, paint] of layers) {
    const ctx = surface();
    ctx.lineWidth = 5;
    paint(ctx);
    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
    for (let y = 0; y < SIZE; y += 2) {
      for (let x = 0; x < SIZE; x += 2) {
        const i = (y * SIZE + x) * 4;
        if (data[i + 3] < 128) continue;
        points.push([x / 200 - 1, 1 - y / 200, depth, data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]);
      }
    }
  }
  return points;
}

const box = (color, x, y, w, h, r = 8) => (ctx) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
};
const outline = (color, x, y, w, h, r = 12) => (ctx) => {
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
};
const all = (...paints) => (ctx) => paints.forEach((paint) => paint(ctx));

// A page made of separate blocks, floating apart.
const blocks = (c) => layered([
  [-0.3, all(outline(c.ink, 40, 50, 320, 300), box(c.ink, 40, 50, 320, 26, 10))],
  [0.05, box(c.blue, 62, 96, 276, 92)],
  [0.3, all(box(c.sky, 62, 206, 82, 78), box(c.warm, 159, 206, 82, 78), box(c.sky, 256, 206, 82, 78))],
  [0.05, all(box(c.faint, 62, 304, 276, 10, 5), box(c.faint, 62, 322, 190, 10, 5))],
]);

// A selected design frame, with the finished desktop and phone layouts.
const frames = (c) => layered([
  [-0.3, all(outline(c.blue, 24, 60, 290, 210, 0), ...[[24, 60], [314, 60], [24, 270], [314, 270]].map(([x, y]) => box(c.blue, x - 9, y - 9, 18, 18, 0)))],
  [0, all(box(c.ink, 48, 84, 120, 22, 5), box(c.faint, 48, 118, 150, 9, 4), box(c.faint, 48, 134, 128, 9, 4), box(c.warm, 48, 160, 70, 26, 5), box(c.faint, 48, 206, 242, 40, 5))],
  [0.4, all(outline(c.ink, 246, 128, 118, 226, 20), box(c.sky, 260, 150, 90, 62, 6), box(c.ink, 260, 226, 66, 11, 4), box(c.faint, 260, 246, 90, 8, 4), box(c.faint, 260, 262, 76, 8, 4), box(c.warm, 260, 292, 56, 22, 5))],
]);

// Servers behind a terminal window.
const servers = (c) => layered([
  ...[40, 118, 196].map((y) => [-0.35, all(outline(c.ink, 130, y, 236, 62), box(c.blue, 150, y + 24, 14, 14, 7), box(c.sky, 174, y + 24, 14, 14, 7), box(c.faint, 230, y + 26, 112, 10, 5))]),
  [0.3, all(box(c.ink, 34, 190, 262, 24, 8), outline(c.ink, 34, 190, 262, 166), (ctx) => {
    ctx.strokeStyle = c.blue;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(60, 240);
    ctx.lineTo(82, 258);
    ctx.lineTo(60, 276);
    ctx.stroke();
  }, box(c.warm, 96, 270, 44, 9, 3), box(c.faint, 60, 300, 180, 9, 4), box(c.faint, 60, 320, 130, 9, 4))],
]);

// A solid cube with small cubes around it, built directly in 3D.
function cubes(c) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const points = [];
  const cube = (centre, r, edge, side) => {
    const steps = Math.round((r * 2) / 0.012);
    for (let axis = 0; axis < 3; axis++) {
      const shade = [0.78, 1.12, 1][axis];
      for (const face of [-r, r]) {
        for (let i = 0; i <= steps; i++) {
          for (let j = 0; j <= steps; j++) {
            const p = [0, 0, 0];
            p[axis] = face;
            p[(axis + 1) % 3] = (i / steps) * 2 * r - r;
            p[(axis + 2) % 3] = (j / steps) * 2 * r - r;
            const border = Math.min(i, j, steps - i, steps - j) < 2;
            const color = border ? rgb(edge) : rgb(side).map((v) => Math.min(1, v * shade));
            points.push([...p.map((v, n) => v + centre[n]), ...color]);
          }
        }
      }
    }
  };
  cube([0, 0, 0], 0.4, c.ink, c.blue);
  cube([0.72, 0.5, 0.1], 0.1, c.sky, c.sky);
  cube([-0.68, -0.52, 0.2], 0.12, c.warm, c.warm);
  cube([-0.62, 0.6, -0.3], 0.1, c.sky, c.sky);
  cube([0.62, -0.62, -0.2], 0.08, c.warm, c.warm);
  return points;
}

function compile(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return program;
}

export async function startScene({ canvas, image, panels, isDark }) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL is not available");
  const program = compile(gl);
  gl.enable(gl.DEPTH_TEST);
  await cutOut(image);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const count = 40000;
  const uniform = Object.fromEntries(["t", "time", "intro", "px", "calm", "mouse", "turn", "fit"].map((name) => [name, gl.getUniformLocation(program, name)]));
  const attribute = Object.fromEntries(["a", "b", "ca", "cb", "s"].map((name) => [name, gl.getAttribLocation(program, name)]));
  Object.values(attribute).forEach((place) => gl.enableVertexAttribArray(place));

  const upload = (data) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };
  const bind = (place, buffer, size) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, 0, 0);
  };
  bind(attribute.s, upload(Float32Array.from({ length: count }, Math.random)), 1);

  let shapes = [];
  function build() {
    shapes.forEach((shape) => { gl.deleteBuffer(shape.position); gl.deleteBuffer(shape.color); });
    const colors = palette(isDark());
    shapes = [portrait(image, isDark()), servers(colors), blocks(colors), frames(colors), cubes(colors)].map((points) => {
      const { position, color } = pack(points, count);
      return { position: upload(position), color: upload(color) };
    });
  }
  build();

  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    image.style.width = image.style.height = `${0.92 * Math.min(canvas.clientWidth, canvas.clientHeight)}px`;
  }
  new ResizeObserver(() => { resize(); wake(); }).observe(canvas);
  resize();

  // Which panel is being read, as a number between 0 and the last panel.
  function reading() {
    const stacked = innerWidth < 900;
    const line = stacked ? innerHeight * 0.72 : innerHeight * 0.5;
    const middles = panels.map((panel) => { const r = panel.getBoundingClientRect(); return r.top + r.height / 2; });
    if (line <= middles[0]) return 0;
    for (let i = 0; i < middles.length - 1; i++) {
      if (line < middles[i + 1]) return i + (line - middles[i]) / (middles[i + 1] - middles[i]);
    }
    return middles.length - 1;
  }

  const pointer = { x: 9, y: 9, tx: 0, ty: 0 };
  addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const r = canvas.getBoundingClientRect();
    const unit = Math.min(r.width, r.height) * 0.46;
    pointer.x = (event.clientX - r.left - r.width / 2) / unit;
    pointer.y = -(event.clientY - r.top - r.height / 2) / unit;
    pointer.tx = (event.clientX / innerWidth - 0.5) * 0.5;
    pointer.ty = (event.clientY / innerHeight - 0.5) * 0.3;
  }, { passive: true });

  let place = reading(), turnX = 0, turnY = 0, frame = 0, visible = true, clock = 0, last = 0;

  function draw(now) {
    frame = 0;
    const passed = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    clock += passed;
    const time = calm ? 0 : clock;
    const follow = 1 - Math.exp(-passed * 6);
    const target = reading();
    place = calm ? Math.round(target) : place + (target - place) * follow;
    turnX += (pointer.tx - turnX) * follow * 0.6;
    turnY += (pointer.ty - turnY) * follow * 0.6;

    const from = Math.min(Math.floor(place), shapes.length - 2);
    const step = Math.min(1, Math.max(0, (place - from - 0.22) / 0.56)); // hold each shape while its text is read
    const spin = Math.max(0, place - 3) ** 2;
    const angle = ((time * 0.35 + Math.PI) % (2 * Math.PI)) - Math.PI;
    const flat = place < 0.5 ? 0 : 1;
    const lean = Math.min(1, Math.max(0, place - 0.2)) * flat;

    bind(attribute.a, shapes[from].position, 3);
    bind(attribute.b, shapes[from + 1].position, 3);
    bind(attribute.ca, shapes[from].color, 3);
    bind(attribute.cb, shapes[from + 1].color, 3);
    const least = Math.min(canvas.width, canvas.height);
    gl.uniform1f(uniform.t, step);
    gl.uniform1f(uniform.time, time);
    gl.uniform1f(uniform.intro, calm ? 1 : Math.min(1, time / 2.4));
    gl.uniform1f(uniform.px, least * (0.0046 + 0.0022 * Math.min(1, place)));
    gl.uniform1f(uniform.calm, calm ? 1 : 0);
    gl.uniform2f(uniform.mouse, calm ? 9 : pointer.x, calm ? 9 : pointer.y);
    gl.uniform2f(uniform.turn, turnX - lean * 0.42 * (1 - spin) + angle * spin + (calm ? 0.6 * spin : 0), turnY + lean * 0.22);
    gl.uniform2f(uniform.fit, (0.92 * least) / canvas.width, (0.92 * least) / canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, count);

    // Once the particles have formed the portrait, the real photo takes over until the visitor scrolls.
    const arrived = calm ? 1 : Math.min(1, Math.max(0, (time - 2) / 0.7));
    const photo = arrived * Math.min(1, Math.max(0, 1 - (place - 0.06) / 0.14));
    image.style.opacity = photo;
    canvas.style.opacity = photo === 1 ? 0 : 1;
    image.style.transform = `perspective(1000px) rotateY(${turnX}rad) rotateX(${turnY}rad)`;
    if (!calm) wake();
  }

  function wake() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
    else if (!visible || document.hidden) last = 0;
  }
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(canvas);
  document.addEventListener("visibilitychange", wake);
  document.addEventListener("themechange", () => { build(); wake(); });
  addEventListener("scroll", wake, { passive: true });
  wake();
}

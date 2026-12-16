// The Alpha Serenity bottle: a lathed shape with the flat label wrapped round it.
// Plain WebGL2, no library. Draws only when something changes, never on a loop.
const VERT = `#version 300 es
in float a;           // angle round the bottle, 0 = front
in vec4 p;            // radius, height, normal outward, normal up
in float part;        // 0 body, 1 cap
uniform mat4 vp; uniform float turn, tilt;
out vec3 vN, vP; out float vA, vY; flat out float vPart;
void main(){
  float t = a + turn, s = sin(t), c = cos(t), cx = cos(tilt), sx = sin(tilt);
  mat3 rx = mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx);
  vP = rx * vec3(s*p.x, p.y, c*p.x);
  vN = rx * vec3(s*p.z, p.w, c*p.z);
  vA = a; vY = p.y; vPart = part;
  gl_Position = vp * vec4(vP, 1.);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec3 vN, vP; in float vA, vY; flat in float vPart;
uniform sampler2D label; uniform vec3 eye, rimA, rimB;
out vec4 o;
const float HALF = 2.70, Y0 = -1.425, Y1 = .555;   // label edges on the body
void main(){
  vec3 n = normalize(vN), v = normalize(eye - vP);
  vec3 base = vec3(.965,.968,.975);
  float gloss = .30;
  vec2 uv = vec2(.5 + vA/(2.*HALF), (Y1 - vY)/(Y1 - Y0));
  vec3 art = texture(label, uv).rgb;
  if (vPart > .5) {
    float rib = smoothstep(1.45,1.48,vY) * (1. - smoothstep(1.80,1.84,vY));
    vec3 tang = normalize(cross(vec3(0.,1.,0.), n) + 1e-4);
    n = normalize(n + tang * sin(vA*84.) * .5 * rib);
    base = vec3(.90,.905,.915); gloss = .12;
  } else if (abs(vA) < HALF && vY > Y0 && vY < Y1) {
    base = pow(art, vec3(.86)); gloss = .16;
  }
  float ndv = max(dot(n,v),0.);
  float key  = max(dot(n, normalize(vec3(-.45,.42,.80))),0.);
  float fill = max(dot(n, normalize(vec3(.75,.10,.55))),0.);
  vec3 col = base * (.40 + .56*key + .20*fill + .05*n.y);
  vec3 r = reflect(-v, n);
  float strip  = smoothstep(.16,.0,abs(r.x + .66));
  float strip2 = smoothstep(.07,.0,abs(r.x - .80));
  col += gloss * (strip*.6 + strip2*.4);
  col *= mix(.68, 1., smoothstep(0.,.5,ndv));
  col += pow(1. - ndv, 3.2) * mix(rimA, rimB, smoothstep(-.7,.7,n.x)) * .5;
  o = vec4(min(col, vec3(1.)), 1.);
}`;

// [radius, height] pairs traced from the product photo; body radius = 1
function profile() {
  const body = [[0, -1.9]];
  const cap = [[.545, 1.385], [.645, 1.385], [.66, 1.405], [.66, 1.81]];
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10 - 1) * Math.PI / 2;
    body.push([.82 + .18 * Math.cos(t), -1.72 + .18 * Math.sin(t)]);
  }
  for (let i = 1; i <= 6; i++) body.push([1, -1.72 + i * .4267]);
  for (let i = 1; i <= 18; i++) {
    const t = (i / 18) * Math.PI / 2;
    body.push([.56 + .44 * Math.cos(t), .84 + .41 * Math.sin(t)]);
  }
  body.push([.545, 1.26], [.545, 1.44]);
  for (let i = 1; i <= 8; i++) {
    const t = (i / 8) * Math.PI / 2;
    cap.push([.58 + .08 * Math.cos(t), 1.81 + .08 * Math.sin(t)]);
  }
  cap.push([0, 1.89]);
  return [body, cap];
}

function mesh(seg) {
  const v = [];
  const idx = [];
  let base = 0;
  profile().forEach((pts, part) => {
    const nrm = pts.slice(1).map((q, i) => {
      const dr = q[0] - pts[i][0], dy = q[1] - pts[i][1], l = Math.hypot(dr, dy) || 1;
      return [dy / l, -dr / l];
    });
    // share a normal across gentle bends, split it at hard corners
    const join = (a, b) => (a && b && a[0] * b[0] + a[1] * b[1] > .8 ? [a[0] + b[0], a[1] + b[1]] : null);
    nrm.forEach((n, s) => {
      const n0 = join(nrm[s - 1], n) || n;
      const n1 = join(n, nrm[s + 1]) || n;
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg * 2 - 1) * Math.PI;
        v.push(a, ...pts[s], ...n0, part, a, ...pts[s + 1], ...n1, part);
        if (j < seg) { const q = base + j * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
      base += (seg + 1) * 2;
    });
  });
  return [new Float32Array(v), new Uint16Array(idx)];
}

// colours come from css/tokens.css
const rgb = (name) => {
  const h = getComputedStyle(document.documentElement).getPropertyValue(name).trim().slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
};

const pause = () => new Promise((r) => setTimeout(r, 16));

export async function mountBottle(host, { src, still }) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) return null;

  const img = new Image();
  img.src = src;
  await img.decode();
  const art = await createImageBitmap(img);   // unpacked off the main thread

  const prog = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, code);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  // let the driver compile in the background where it can
  const bg = gl.getExtension('KHR_parallel_shader_compile');
  do await pause(); while (bg && !gl.getProgramParameter(prog, bg.COMPLETION_STATUS_KHR));
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('bottle shader did not link');
  gl.useProgram(prog);

  const [verts, idx] = mesh(96);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  for (const [name, n, off] of [['a', 1, 0], ['p', 4, 4], ['part', 1, 20]]) {
    const l = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, n, gl.FLOAT, false, 24, off);
  }

  await pause();
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
  art.close();
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);

  const u = (n) => gl.getUniformLocation(prog, n);
  const uTurn = u('turn'), uTilt = u('tilt');
  const dist = 24, near = 20, far = 28, f = dist / 1.94, asp = 640 / 1098;
  const A = (far + near) / (near - far), B = 2 * far * near / (near - far);
  gl.uniformMatrix4fv(u('vp'), false, [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, A, -1, 0, 0, B - A * dist, dist]);
  gl.uniform3f(u('eye'), 0, 0, dist);
  gl.uniform3fv(u('rimA'), rgb('--green'));
  gl.uniform3fv(u('rimB'), rgb('--text-dim'));
  gl.enable(gl.DEPTH_TEST);

  let scrollP = 0, drag = 0, vel = 0, queued = false, holding = false, px = 0;
  const angle = () => drag - scrollP * 2.15;   // ends with the facts panel to the front

  function draw() {
    queued = false;
    if (!holding && Math.abs(vel) > .0006) { drag += vel; vel *= .94; ask(); }
    gl.uniform1f(uTurn, angle());
    gl.uniform1f(uTilt, scrollP * .16);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  }
  function ask() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(host.clientWidth * d), h = Math.round(host.clientHeight * d);
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    ask();
  }
  function say() {
    const deg = ((Math.round(-angle() * 180 / Math.PI) % 360) + 360) % 360;
    host.setAttribute('aria-valuenow', deg);
    host.setAttribute('aria-valuetext', deg < 50 || deg > 310 ? 'Front of the label' : deg < 165 ? 'Supplement facts side' : deg < 195 ? 'Back' : 'Directions side');
  }

  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  size();
  new ResizeObserver(size).observe(host);
  canvas.addEventListener('webglcontextlost', () => host.classList.remove('is-3d'));

  host.addEventListener('pointerdown', (e) => {
    holding = true; vel = 0; px = e.clientX;
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove', (e) => {
    if (!holding) return;
    const d = (e.clientX - px) * 2.6 / host.clientWidth;
    px = e.clientX; drag += d; vel = still.matches ? 0 : d;
    say(); ask();
  });
  const drop = () => { if (holding) { holding = false; ask(); } };
  host.addEventListener('pointerup', drop);
  host.addEventListener('pointercancel', drop);
  host.addEventListener('dragstart', (e) => e.preventDefault());

  host.tabIndex = 0;
  host.setAttribute('role', 'slider');
  host.setAttribute('aria-label', 'Turn the Alpha Serenity bottle');
  host.setAttribute('aria-valuemin', '0');
  host.setAttribute('aria-valuemax', '360');
  host.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: .26, ArrowDown: .26, ArrowRight: -.26, ArrowUp: -.26 }[e.key];
    if (!step) return;
    e.preventDefault();
    drag += step;
    say(); ask();
  });
  say();

  requestAnimationFrame(() => requestAnimationFrame(() => host.classList.add('is-3d')));
  return { scroll(p) { if (p !== scrollP) { scrollP = p; say(); ask(); } } };
}

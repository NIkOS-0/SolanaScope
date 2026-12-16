import * as T from "./assets/three.js";
const host = document.querySelector(".art"),
  canvas = document.querySelector("#gl"),
  reduced = matchMedia("(prefers-reduced-motion: reduce)");
const renderer = new T.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  powerPreference: "low-power",
});
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(36, 1, 0.1, 100);
cam.position.z = 11.2;
const root = new T.Group();
scene.add(root);
const mat = new T.ShaderMaterial({
  uniforms: {
    time: { value: 0 },
    melt: { value: 0 },
    pointer: { value: new T.Vector2(-99, -99) },
    size: { value: new T.Vector2() },
    kind: { value: 0 },
  },
  vertexShader: `varying vec3 N,P,V;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);V=p.xyz;P=position;N=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
  fragmentShader: `varying vec3 N,P,V;
 uniform float time, melt,kind;uniform vec2 pointer,size;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float strip(float x,float c,float w){return 1.-smoothstep(w*.35,w,abs(x-c));}
 void main(){
 vec2 uv=gl_FragCoord.xy/size;
 if(melt>0.0001 && hash(floor(uv*360.))<melt)discard;
 vec2 d=uv-pointer;float liquid=1.-smoothstep(.05,.168,length(d)+.009*sin(d.x*70.+time*5.)+.008*cos(d.y*88.));
 vec3 n=normalize(N),v=normalize(-V);
 vec3 R=reflect(-v,normalize(n+.055*vec3(sin(V.x+V.y*1.8+time*.6),cos(V.x*1.2+V.y),0.)));
 float rim=pow(1.-abs(dot(n,v)),2.);
 float u=R.y*.84+R.x*.27+.20*V.x+.11*V.y+.12*sin(V.y*2.+V.x*1.5+time*.6);
 float a=.5+.5*sin(u*8.+time*.35+V.x*.95);
 vec3 deep=vec3(.065,.042,.19);
 vec3 mid=vec3(.38,.213,.91);vec3 light=vec3(.84,.81,1.);
 vec3 col=mix(deep,mid,.25+.67*a);
 col=mix(col,light,.92*pow(a,3.));
 col+=vec3(.12,.32,.5)*strip(u,.12,.20);
 col+=vec3(.46,.46,.57)*(strip(u,-.53,.055)+strip(u,.61,.045)+strip(u,.29,.026));
 col+=vec3(.2,.17,.45)*strip(u,-.08,.011);
 col=mix(col,vec3(.1,.06,.31),.7*strip(u,-.34,.065));
 if(kind<.5&&abs(normalize(cross(dFdx(P),dFdy(P))).z)<.03){
 float z=P.z;
 col=.48*col+vec3(.07,.035,.20)+vec3(.64,.57,1.)*(strip(z,.193,.013)+.35*strip(z,-.185,.012));
 col+=.09*vec3(.48,.42,1.)*sin(z*190.);
 }
 col+=vec3(.0,.22,.43)*strip(u,.44,.097);col+=rim*vec3(.49,.48,.89);
 col=mix(col,col.bgr*vec3(.32,1.38,1.35)+vec3(.03,.28,.42),liquid);
 col+=.02*(hash(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(col,1.);}`,
});
const objects = [new T.Group(), new T.Group(), new T.Group()];
for (let i = 0; i < 3; i++) {
  const s = new T.Shape();
  const shift = i === 1 ? -0.42 : 0.42,
    w = 1.53,
    h = 0.315;
  s.moveTo(-w - shift, -h);
  s.lineTo(w - shift, -h);
  s.lineTo(w + shift, h);
  s.lineTo(-w + shift, h);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, {
    depth: 0.43,
    bevelSegments: 9,
    bevelSize: 0.079,
    bevelThickness: 0.079,
    curveSegments: 8,
  });
  g.center();
  const m = new T.Mesh(g, mat);
  m.position.y = (1 - i) * 1.14;
  objects[0].add(m);
}
objects[1].add(
  new T.Mesh(new T.TorusKnotGeometry(1.39, 0.38, 260, 36, 2, 3), mat),
);
for (let i = 0; i < 10; i++) {
  const m = new T.Mesh(new T.TorusGeometry(1.94, 0.082, 18, 120), mat);
  m.rotation.y = (i * Math.PI) / 10;
  objects[2].add(m);
}
objects[2].add(new T.Mesh(new T.IcosahedronGeometry(0.95, 1), mat));
root.add(...objects);
let current = Number(document.querySelector(".fig").textContent) - 1,
  goal = current,
  start = -1,
  dx = 0,
  dy = 0,
  vx = 0,
  vy = 0,
  spin = 0,
  pitch = 0,
  drag = null,
  last = 0,
  visible = true,
  raf = 0,
  seconds = 0;
const small = mat.clone();
small.uniforms.kind.value = 1;
const moons = [
  [-2.39, 1.56, 0.24, 0.21],
  [2.44, -0.94, 0, 0.35],
  [-1.96, -2.18, 0.1, 0.115],
  [2.36, 2.04, -0.6, 0.127],
  [-2.88, -0.2, -0.9, 0.074],
].map(([x, y, z, r]) => {
  const m = new T.Mesh(new T.SphereGeometry(r, 36, 24), small);
  scene.add(m);
  m.position.set(x, y, z);
  return [m, x, y];
});
const dust = new T.BufferGeometry(),
  points = new Float32Array(4500),
  vel = points.slice();
dust.setAttribute("position", new T.Float32BufferAttribute(points, 3));
const cloud = new T.Points(
  dust,
  new T.PointsMaterial({
    size: 0.027,
    transparent: true,
    color: 0xbfaaff,
    depthWrite: false,
  }),
);
cloud.frustumCulled = false;
root.add(cloud);
function burst() {
  const mesh = objects[current].children;
  for (let i = 0; i < points.length; i += 3) {
    const m = mesh[Math.floor(Math.random() * mesh.length)],
      attr = m.geometry.attributes.position;
    m.updateMatrix();
    const v = new T.Vector3()
      .fromBufferAttribute(attr, Math.floor(Math.random() * attr.count))
      .applyMatrix4(m.matrix);
    v.toArray(points, i);
    for (let j = i; j < i + 3; j++)
      vel[j] = points[j] * 0.52 + (Math.random() - 0.5) * 3;
  }
}
function show(n) {
  goal = n;
  if (reduced.matches) {
    current = goal;
    start = -1;
  } else {
    burst();
    start = performance.now();
    vx = 0.042;
  }
  wake();
}
host.addEventListener("shape", (e) => show(e.detail));
let travel = 0,
  departure = 0,
  arrival,
  impulse = 0;
host.addEventListener("travel", (e) => {
  travel = e.detail;
});
function wake() {
  if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw);
}
function draw(now) {
  raf = 0;
  if (!visible || document.hidden) return;
  const still = reduced.matches,
    dt = Math.min(2, (now - last) / 16.67);
  if (!still && now - last < 24) {
    wake();
    return;
  }
  last = now;
  arrival ??= now;
  // Each blade settles a few frames after the previous one. Scroll pulls them apart.
  const age = still ? 2 : (now - arrival) / 1000;
  departure = still ? 0 : departure + (travel - departure) * (1 - 0.86 ** dt);
  impulse = still ? 0 : impulse * 0.925 ** dt;
  seconds += still ? 0 : dt / 60;
  const q = start < 0 ? 1 : Math.min(1, (now - start) / 930);
  const m = q === 1 ? 0 : Math.pow(Math.sin(q * Math.PI), 2);
  if (q >= 0.5) current = goal;
  if (q >= 1) start = -1;
  cloud.visible = m > 0.001;
  if (cloud.visible) {
    const pos = dust.attributes.position;
    for (let i = 0; i < points.length; i++)
      pos.array[i] = points[i] + vel[i] * m;
    pos.needsUpdate = true;
    cloud.material.opacity = m;
  }
  objects.forEach((o, i) => (o.visible = i === current));
  mat.uniforms.kind.value = current;
  mat.uniforms.melt.value = m;
  mat.uniforms.time.value = small.uniforms.time.value = seconds;
  if (!still) {
    spin += vx * dt;
    pitch += vy * dt;
    vx *= 0.916 ** dt;
    vy *= 0.9 ** dt;
    if (!drag) {
      spin *= 0.975 ** dt;
      pitch *= 0.964 ** dt;
    }
  }
  root.rotation.set(
    0.32 + pitch + dy * 0.22 + 0.085 * Math.sin(seconds * 0.58),
    -0.52 + spin + dx * 0.4 + 0.13 * Math.sin(seconds * 0.44) + departure * 1.1,
    -0.16 + 0.045 * Math.cos(seconds * 0.53) - 0.46 * departure,
  );
  root.scale.setScalar(1 - 0.23 * departure - 0.13 * impulse);
  root.position.y = Math.sin(seconds * 1.1) * 0.085;
  objects[0].children.forEach((o, i) => {
    const t = Math.min(1, Math.max(0, age - 0.095 * i));
    const wind = (1 - t) ** 3 * Math.cos(5.8 * t);
    const release = wind + departure + impulse * 0.38;
    o.rotation.y = (i % 2 ? 1 : -1) * 1.48 * release;
    o.position.x = (i % 2 ? 1 : -1) * 0.95 * release;
    o.position.z = (1 - i) * release * 0.8;
    o.position.y =
      (1 - i) *
      (1.14 + Math.sin(seconds * 1.5) * 0.052 + m * 0.25 + 0.74 * release);
  });
  objects[1].rotation.z = seconds * 0.26;
  objects[2].rotation.y = seconds * 0.43;
  objects[2].children.forEach((ring, i) => {
    ring.rotation.x =
      0.23 * Math.sin(seconds * 1.6 + i * 0.42) + departure * i * 0.24;
  });
  moons.forEach(([o, x, y], i) => {
    const phase = seconds * 0.78 + i * 2.4 + departure * 3;
    const radius = 0.21 + impulse * 0.29;
    o.position.x = x + dx * 0.18 + radius * Math.sin(phase);
    o.position.y = y + radius * Math.cos(phase) - dy * 0.13;
    o.scale.setScalar(0.93 + 0.13 * Math.sin(phase) + impulse * 0.2);
  });
  renderer.render(scene, cam);
  host.classList.add("ready");
  if (!still) wake();
}
function resize() {
  const w = host.clientWidth;
  renderer.setPixelRatio(Math.min(1.65, devicePixelRatio));
  renderer.setSize(w, w, false);
  renderer.getDrawingBufferSize(mat.uniforms.size.value);
  small.uniforms.size.value.copy(mat.uniforms.size.value);
  wake();
}
host.onpointermove = (e) => {
  if (reduced.matches) return;
  const b = canvas.getBoundingClientRect(),
    x = (e.clientX - b.left) / b.width,
    y = (e.clientY - b.top) / b.height;
  dx = x - 0.5;
  dy = y - 0.5;
  mat.uniforms.pointer.value.set(x, 1 - y);
  if (drag) {
    vx = (e.clientX - drag.x) * 0.003;
    vy = (e.clientY - drag.y) * 0.002;
    drag.x = e.clientX;
    drag.y = e.clientY;
    spin += vx;
    pitch += vy;
  }
};
host.onpointerdown = (e) => {
  if (!reduced.matches) {
    impulse = 1;
    drag = { x: e.clientX, y: e.clientY };
    host.setPointerCapture(e.pointerId);
    vx = 0.082;
    vy = -0.025;
  }
};
host.onlostpointercapture = () => (drag = null);
host.onpointerleave = () => {
  dx = dy = 0;
  mat.uniforms.pointer.value.set(-99, -99);
};
new ResizeObserver(resize).observe(host);
new IntersectionObserver(([e]) => {
  visible = e.isIntersecting;
  wake();
}).observe(host);
document.addEventListener("visibilitychange", wake);
reduced.addEventListener("change", () => {
  start = -1;
  current = goal;
  spin = pitch = dx = dy = vx = vy = 0;
  mat.uniforms.pointer.value.set(-99, -99);
  wake();
});
canvas.addEventListener("webglcontextlost", () =>
  host.classList.remove("ready"),
);
resize();

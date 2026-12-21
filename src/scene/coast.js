import * as T from 'three';
import { Builder, TAU } from './geometry.js';
import { rng, ground } from '../../shared/world.js';

const noise = `
float hash(vec2 p){
    vec3 p3 = fract(vec3(p.xyx) * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
        mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}`;
function atmosphere(env) {
  const sky = new T.Mesh(
    new T.SphereGeometry(1660, 36, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { tm: { value: 0 }, wet: { value: 0 }, dusk: { value: 0 }, night: { value: 0 } },
      vertexShader: `varying vec3 v;
    void main(){v=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
      fragmentShader: `varying vec3 v;
    uniform float tm,wet,dusk,night;
    ${noise}
    void main(){
      vec3 ray=normalize(v);
      float h=max(0.,ray.y);
      vec3 col=mix(vec3(1.,.928,.805),vec3(.40,.80,1.),smoothstep(-.018,.157,h));
      col=mix(col,vec3(.077,.5,.946),smoothstep(.07,.48,h));
      col=mix(col,vec3(.034,.29,.81),smoothstep(.41,.96,h));
      vec3 sun=normalize(vec3(-.77,.46,-.92));
      if(dusk>.5){
        // Golden hour: a warm horizon under a violet sky and a low sun.
        col=mix(vec3(1.,.56,.31),vec3(.99,.66,.52),smoothstep(-.02,.1,h));
        col=mix(col,vec3(.55,.47,.72),smoothstep(.08,.4,h));
        col=mix(col,vec3(.17,.21,.47),smoothstep(.36,.95,h));
        sun=normalize(vec3(-.86,.09,-.5));
      }
      float d=distance(sun,ray);
      if(night>.5){
        // Night: deep blue sky, scattered stars and a pale moon.
        col=mix(vec3(.09,.12,.24),vec3(.035,.055,.13),smoothstep(-.02,.22,h));
        col=mix(col,vec3(.012,.02,.06),smoothstep(.2,.9,h));
        vec3 q=floor(ray*240.);
        float star=hash(q.xy+q.z*17.13);
        col+=vec3(.85,.9,1.)*step(.9962,star)*smoothstep(.06,.3,h)*(.6+.4*sin(tm*2.+star*90.));
        vec3 moon=normalize(vec3(.42,.38,-.82));
        float md=distance(moon,ray);
        col+=vec3(.45,.55,.8)*(.09*exp(-md*3.5));
        col=mix(col,vec3(.93,.95,1.),1.-smoothstep(.028,.031,md));
      } else {
        col+=vec3(1.,.723,.372)*(.12*exp(-d*2.85)+.56*exp(-d*9.5))*(1.+dusk*.7);
        col=mix(col,mix(vec3(1.,.993,.879),vec3(1.,.83,.58),dusk),1.-smoothstep(.047,.051+dusk*.012,d));
      }
      if(h>.025) {
        vec2 p=ray.xz/(h+.013)*1.29 + vec2(0.,tm*.006);
        float n=noise(p)*.64+noise(p*2.49)*.24+noise(p*5.31)*.12;
        float mask=smoothstep(.58,.69,n)*smoothstep(.03,.14,h);
        vec3 clouds=mix(vec3(.897,.93,.99),vec3(1.,.996,.941),smoothstep(.57,.735,n));
        clouds=mix(clouds,mix(vec3(.98,.6,.5),vec3(1.,.8,.62),smoothstep(.57,.735,n)),dusk);
        clouds=mix(clouds,vec3(.1,.12,.2),night);
        col=mix(col,clouds,mask*(.94-night*.5));
      }
      if(wet>.5){
        vec2 p=ray.xz/(h+.08)*1.34+vec2(tm*.014,0.);
        float f=noise(p)*.57+noise(p*2.1)*.3+noise(p*5.6)*.13;
        col=mix(vec3(.68,.76,.838),vec3(.25,.36,.49),smoothstep(.01,.68,h));
        col+=(f-.51)*.235*smoothstep(.01,.14,h);
        col=mix(col,col*vec3(.17,.2,.28),night);
      }
      gl_FragColor=vec4(col,1.);
    }`,
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -9;
  env.scene.add(sky);
  const water = new T.Mesh(
    new T.PlaneGeometry(1900, 3100, 1, 1),
    new T.ShaderMaterial({
      uniforms: { tm: { value: 0 }, wet: { value: 0 }, dusk: { value: 0 }, night: { value: 0 } },
      vertexShader: `varying vec3 wp;
    void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      fragmentShader: `uniform float tm,wet,dusk,night;varying vec3 wp;
    ${noise}
    void main(){
      vec2 coord=wp.xz;
      float dist=length(wp-cameraPosition);
      vec2 p=coord*vec2(.76,.19)+vec2(-tm*.82,tm*.11);
      float f=noise(p)+.25*noise(p*4.1)+.1*noise(p*12.);
      float edge=sin(coord.x*1.7-tm*1.25+noise(p*.21)*1.7);
      vec3 col=mix(vec3(.072,.704,.732),vec3(.065,.448,.727),smoothstep(36.,260.,dist));
      col+=.12*(f-.54);
      col=mix(col,vec3(.65,.904,.961),.54*smoothstep(.77,.96,edge)*smoothstep(-28.,-18.,wp.x));
      col+=vec3(.56,.58,.53)*smoothstep(1.04,1.17,f);
      col=mix(col,vec3(.842,.91,.967),smoothstep(290.,900.,dist));
      if(dusk>.5)col=mix(col*vec3(.95,.72,.74)+vec3(.1,.04,.02),vec3(.97,.64,.48),smoothstep(240.,900.,dist));
      if(wet>.5)col=mix(vec3(.187,.432,.518)+.13*f,vec3(.68,.765,.82),smoothstep(15.,257.,dist));
      if(night>.5)col=mix(col*vec3(.12,.15,.24)+vec3(.0,.01,.03),vec3(.06,.09,.18),smoothstep(240.,900.,dist))+vec3(.5,.55,.7)*smoothstep(1.1,1.2,f)*.25;
      gl_FragColor=vec4(col,1.);
    }`,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(-415, -1.14, 0);
  env.scene.add(water);
  env.sky = sky.material;
  env.water = water.material;
  env.animate.push((time) => {
    sky.material.uniforms.tm.value = time;
    water.material.uniforms.tm.value = time;
  });
}
function cliffs(env, r) {
  const rocks = new Builder(),
    trees = new Builder();
  for (let j = 0; j < 94; j++) {
    const a = (TAU * j) / 94;
    const x = 420 + Math.cos(a) * (1460 + r() * 111),
      z = -60 + Math.sin(a) * (1440 + r() * 171);
    const offshore = x < -50 && z > -760 && z < 590;
    const h = offshore ? 9 + r() * 39 : 58 + r() * 92;
    const base = offshore ? '#83b9d2' : r() < 0.45 ? '#79a9cf' : '#86afd5';
    rocks.ball(x, -26, z, 165 + r() * 130, h, 198 + r() * 119, base, 7, 4, j);
  }
  for (let i = 0; i < 34; i++) {
    const x = -344 + r() * 1445,
      z = -934 - r() * 130;
    rocks.ball(x, 1, z, 100 + r() * 183, 49 + r() * 72, 137, '#86b6db', 9, 4, i);
  }
  for (let j = 0; j < 53; j++) {
    const z = -811 + j * 29,
      x = 1148 + r() * 74;
    rocks.ball(x, 2, z, 105, 62 + r() * 96, 104, '#95ac8a', 8, 4, j);
    for (let i = 0; i < 5; i++)
      env.put('pine', 1037 + r() * 53, ground(x, z), z + 18 * r(), r() * TAU, 1.23 + r() * 1.39);
  }
  for (let j = 0; j < 23; j++) {
    const x = -289 + r() * 163,
      z = -615 - r() * 140,
      h = 18 + r() * 44;
    rocks.ball(x, -4, z, 65, h, 95, r() < 0.5 ? '#799baa' : '#92a6a5', 8, 4, j);
  }
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, fog: false });
  env.rockMaterial = mat;
  const m = rocks.mesh(mat, false);
  env.scene.add(m);
}
function wheel(env) {
  const x = -54,
    z = -43,
    height = 19.3,
    radius = 17.8;
  const base = new Builder(),
    w = new Builder(),
    cream = '#fff4db';
  const v = (a, s, d) => [Math.cos(a) * s, Math.sin(a) * s, d];
  for (const side of [-1, 1]) {
    for (const corner of [-1, 1])
      base.rod([corner * 8.7, -height + 0.71, side * 4.3], [0, 0, side * 2.1], 0.55, '#fbeccd', 8, 0.47);
    for (let i = 0; i < 36; i++) {
      const a = (TAU * i) / 36,
        b = (TAU * (i + 1)) / 36;
      w.rod(v(a, radius, side * 1.54), v(b, radius, side * 1.54), 0.21, cream);
      w.rod(v(a, radius - 1.91, side * 1.54), v(b, radius - 1.91, side * 1.54), 0.14, '#f87550');
      w.rod(v(a, radius - 1.91, side * 1.54), v(b, radius, side * 1.54), 0.086, cream);
      if (i % 2 === 0) w.rod([0, 0, side * 1.04], v(a, radius, side * 1.54), 0.129, '#fef9e8', 5);
    }
  }
  w.rod([0, 0, -2.5], [0, 0, 2.5], 2.41, '#fa784c', 18, 2.41, true);
  w.rod([0, 0, 2.49], [0, 0, 2.73], 1.69, cream, 18, 1.69, true);
  const root = new T.Group();
  root.position.set(x, height, z);
  root.rotation.y = 0.36;
  const rotating = w.mesh(env.plain, false);
  root.add(rotating, base.mesh(env.plain, false));
  const cabins = [];
  for (let i = 0; i < 18; i++) {
    const a = (i * TAU) / 18;
    const b = new Builder(),
      c = ['#ea493e', '#f9b62a', '#159694', '#459fd9'][i % 4];
    b.box(0, -1.39, 0, 2.46, 1.02, 2.31, c, true);
    b.box(0, -0.47, 0, 2.14, 0.87, 2, '#24516b', true);
    b.box(0, 0.066, 0, 2.31, 0.247, 2.25, cream, true);
    b.box(0, 0.34, 0, 0.18, 0.65, 0.44, '#a6a89f');
    const m = b.mesh(env.plain, false);
    m.position.set(...v(a, radius - 0.25, 0));
    rotating.add(m);
    cabins.push(m);
  }
  env.scene.add(root);
  env.animate.push((time) => {
    rotating.rotation.z = time * 0.079;
    for (const c of cabins) c.rotation.z = -rotating.rotation.z;
  });
}
function sailboat(b, x, z, h, sc, color) {
  b.place(
    x,
    -1,
    z,
    h,
    () => {
      b.box(0, 0.327, 0, 2.55, 0.843, 6.64, '#fff3e1', true);
      b.box(0, 0.371, 0, 2.635, 0.231, 6.691, color);
      b.cylinder(0, 5.71, 0, 0.087, 11.4, '#f5f3e1', 6);
      b.tri([0, 1.28, 0.21], [0, 1.28, 4.43], [0, 11.18, 0.21], '#fffefa');
      b.tri([0, 1.28, -0.22], [0, 9.82, -0.22], [0, 1.28, -3.74], color);
      b.tri([0, 11.41, 0], [0, 10.38, 0], [0, 10.92, 2.05], color);
    },
    sc
  );
}
function beach(env, r) {
  const b = new Builder(env.atlas);
  for (let z = -710; z < 625; z += 5) {
    const a = ground(0, z),
      c = ground(0, z + 5);
    b.quad(
      [-13, a - 0.04, z],
      [-10.8, a + 0.107, z],
      [-10.8, c + 0.107, z + 5],
      [-13, c - 0.04, z + 5],
      '#d9caa6'
    );
    b.quad([-13, a - 0.04, z], [-22, -1.27, z], [-22, -1.27, z + 5], [-13, c - 0.04, z + 5], '#faddaa');
    if (Math.abs(z - 160) < 12 || Math.abs(z - 510) < 12 || Math.abs(z + 43) < 8) continue;
    const x = -10.6;
    b.cylinder(x, a + 0.535, z, 0.12, 0.99, '#937054', 7);
    b.cylinder(x, a + 1.038, z, 0.135, 0.094, '#efddbd', 7);
    for (const y of [0.5, 0.91]) {
      b.rod([x, a + y, z], [x, (a + c) * 0.5 + y - 0.155, z + 2.5], 0.033, '#89634b', 5);
      b.rod([x, (a + c) * 0.5 + y - 0.155, z + 2.5], [x, c + y, z + 5], 0.033, '#89634b', 5);
    }
    if (z > -257 && r() < 0.31) {
      env.put(r() < 0.48 ? 'umbrella' : 'shade', -15.87, -0.38, z, r() * TAU, 0.99 + r() * 0.2);
      b.flat(-16.2, -0.366, z + 1.76, 2.22, 1.1, '#ffe8cb');
    }
  }
  for (let i = 0; i < 34; i++) {
    const x = -35 - r() * 265,
      z = -582 + r() * 682;
    sailboat(b, x, z, r() * 1.45 - 0.32, 0.68 + r() * 0.714, i % 2 ? '#f96e52' : '#faf5dc');
  }
  sailboat(b, -41, 30, 0.54, 0.894, '#fa9049');
  for (let i = 0; i < 19; i++) {
    sailboat(
      b,
      -55 - r() * 135,
      204 + r() * 230,
      r() * TAU,
      0.81 + r() * 0.65,
      i % 2 ? '#e87e4c' : '#109eaa'
    );
  }
  // Pier and concession stand
  b.box(-46, 0.024, -43, 71, 0.81, 12.6, '#aa7859', true);
  b.box(-52, 0.21, -43, 30, 0.77, 17.8, '#aa7859', true);
  for (let i = 0; i < 14; i++)
    for (const s of [-1, 1]) {
      b.cylinder(-13 - 5 * i, -0.34, -43 + s * 5.83, 0.23, 3.8, '#806353', 7);
      b.rod([-13 - 5 * i, 1.33, -43 + s * 5.83], [-18 - 5 * i, 1.33, -43 + s * 5.83], 0.083, '#faf2d3');
    }
  b.box(-71, 2.6, -42, 12, 4.34, 5.84, '#e28157');
  b.box(-71, 4.84, -42, 13, 0.44, 6.7, '#26a1aa');
  b.panel(-71, 3.53, -39.01, 7.2, 1.36, '#fff', 'shop16');
  b.cylinder(-28, -0.32, -296, 14.88, 3.63, '#937e79', 12, 12.27);
  for (let i = 0; i < 4; i++)
    b.cylinder(
      -28,
      4.22 + i * 5.92,
      -296,
      4.43 - 0.55 * i,
      5.96,
      i % 2 ? '#d9523c' : '#fff5d5',
      14,
      3.89 - 0.55 * i
    );
  b.cylinder(-28, 24.88, -296, 3.38, 0.65, '#24435d', 14);
  b.cylinder(-28, 26.74, -296, 2.34, 3.2, '#ffe798', 12);
  b.cylinder(-28, 29.18, -296, 3.33, 2.11, '#bf4738', 12, 0.31);
  b.cylinder(-28, 30.19, -296, 0.16, 2.22, '#413744');
  env.add(b, null, true, 580);
}
function birds(env) {
  const b = new Builder();
  for (let i = 0; i < 8; i++) {
    const x = -38 + i * 4,
      z = -5 - i * 6,
      y = 13.46 + Math.sin(i) * 1.77;
    for (const s of [-1, 1]) {
      b.tri(
        [x, y, z],
        [x + s * 0.72, y + 0.35, z - 0.06],
        [x + s * 0.88, y + 0.18, z + 0.36],
        '#52677a'
      );
      b.tri(
        [x + s * 0.72, y + 0.35, z - 0.06],
        [x + s * 1.42, y + 0.12, z + 0.62],
        [x + s * 0.88, y + 0.18, z + 0.36],
        '#52677a'
      );
    }
  }
  const m = b.mesh(env.plain, false);
  env.scene.add(m);
  env.animate.push((t) => {
    m.position.x = Math.sin(t * 0.054) * 38;
    m.position.z = Math.sin(t * 0.036) * 88;
    m.position.y = Math.cos(t * 0.38) * 1.2;
  });
}
export function buildCoast(env) {
  const r = rng(1404);
  atmosphere(env);
  cliffs(env, r);
  beach(env, r);
  wheel(env);
  birds(env);
}

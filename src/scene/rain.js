import * as T from 'three';
import { rng, ground } from '../../shared/world.js';

// Repeat a world-aligned rain volume around each active camera. Per-drop
// movement is calculated from shared time, including the rear-view camera.
function rainLines() {
  const r = rng(664),
    g = new T.BufferGeometry(),
    positions = [],
    speeds = [];
  for (let i = 0; i < 3800; i++) {
    const x = r() * 36,
      y = r() * 18,
      z = r() * 36,
      s = 0.74 + r() * 0.69;
    positions.push(x, y, z, x, y, z);
    speeds.push(s, -s);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('fall', new T.Float32BufferAttribute(speeds, 1));
  const shader = new T.ShaderMaterial({
    uniforms: { tm: { value: 0 } },
    vertexShader: `uniform float tm;
    attribute float fall;
    varying float alpha;
    void main(){
      vec3 size=vec3(36.,18.,36.);
      float speed=abs(fall);
      vec3 travel=vec3(1.6,-11.,1.1)*tm*speed;
      vec3 obj=mod(position+travel-cameraPosition+size*.5,size)-size*.5;
      float d=length(obj);
      alpha=(1.-smoothstep(6.,20.,d))*smoothstep(.8,2.,d)*(.21*speed);
      if(fall<0.)obj+=vec3(.045,-.29,.023)*speed;
      gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+obj,1.);
    }`,
    fragmentShader: `varying float alpha;
    void main(){gl_FragColor=vec4(.856,.938,1.,alpha);}`,
    transparent: true,
    depthWrite: false,
  });
  const drops = new T.LineSegments(g, shader);
  drops.frustumCulled = false;
  drops.renderOrder = 7;
  return drops;
}
export class Weather {
  constructor(env) {
    this.env = env;
    this.wet = false;
    this.drops = rainLines();
    this.drops.visible = false;
    env.scene.add(this.drops);
    this.light = new T.SpotLight('#fff4d7', 0, 36, 0.37, 0.76, 1.5);
    this.light.visible = false;
    env.scene.add(this.light, this.light.target);
  }
  // Lighting for each combination of weather and time of day ('day', 'dusk'
  // or 'night'). Rain keeps its overcast look, darker later in the day.
  apply(wet, time, sky = 'day') {
    this.drops.material.uniforms.tm.value = time;
    if (this.wet === wet && this.sky === sky) return;
    this.wet = wet;
    this.sky = sky;
    const e = this.env,
      dusk = sky === 'dusk',
      night = sky === 'night',
      gold = dusk && !wet;
    const pick = (day, golden, dark, rain, rainDusk, rainNight) =>
      wet ? (night ? rainNight : dusk ? rainDusk : rain) : night ? dark : dusk ? golden : day;
    this.drops.visible = wet;
    e.scene.fog.color.set(pick('#c0dff4', '#e8b8a2', '#0b1424', '#a5bbcb', '#8e98ab', '#1b2533'));
    e.scene.fog.density = pick(0.00475, 0.0052, 0.0062, 0.0091, 0.0091, 0.0095);
    e.sun.intensity = pick(2.21, 1.9, 0.55, 0.59, 0.42, 0.18);
    e.sun.color.set(pick('#ffe6bc', '#ffa45c', '#a9bfff', '#d8e9f8', '#d8e9f8', '#a9bfff'));
    e.hemi.intensity = pick(2.34, 1.5, 0.72, 1.94, 1.45, 0.62);
    e.hemi.color.set(pick('#fffdf8', '#ffcdb8', '#6b86c9', '#ccddf1', '#ccddf1', '#7187b8'));
    e.hemi.groundColor.set(gold ? '#8a6f93' : night ? '#1c2436' : '#a6bee9');
    e.sky.uniforms.night.value = night ? 1 : 0;
    e.water.uniforms.night.value = night ? 1 : 0;
    if (e.lamps) e.lamps.visible = night;
    e.rockMaterial.fog = wet;
    e.rockMaterial.needsUpdate = true;
    e.sky.uniforms.wet.value = wet ? 1 : 0;
    e.sky.uniforms.dusk.value = gold ? 1 : 0;
    e.water.uniforms.wet.value = wet ? 1 : 0;
    e.water.uniforms.dusk.value = gold ? 1 : 0;
    e.asphalt.color.set(wet ? '#adbccf' : 'white');
    e.asphalt.specular.set(wet ? '#8ebbd5' : '#000000');
    this.light.visible = wet || dusk || night;
    e.lastShadow = -1;
  }
  beams(p) {
    const s = Math.sin(p.h),
      c = Math.cos(p.h),
      y = ground(p.x, p.z);
    this.light.position.set(p.x + 2.23 * s, y + 0.72, p.z - 2.23 * c);
    const x = p.x + 11 * s,
      z = p.z - 11 * c;
    this.light.target.position.set(x, ground(x, z), z);
    this.light.intensity = p.headlights ? (this.sky === 'night' ? 150 : 112) : 0;
  }
}
export function wipers(scene, solid) {
  const arms = [];
  for (const x of [-0.177, 0.339]) {
    const pivot = new T.Group();
    pivot.position.set(x, -0.311, -0.77);
    const hinge = new T.Mesh(new T.BoxGeometry(0.249, 0.007, 0.014), solid);
    hinge.position.x = -0.125;
    const blade = new T.Mesh(new T.BoxGeometry(0.379, 0.017, 0.015), solid);
    blade.position.set(-0.345, 0.006, 0);
    pivot.add(hinge, blade);
    arms.push(pivot);
    scene.add(pivot);
  }
  return (wet, t) => {
    for (const arm of arms) {
      arm.visible = wet;
      if (wet) arm.rotation.z = -0.033 - 0.817 * (1 - Math.cos(4.46 * t));
    }
  };
}

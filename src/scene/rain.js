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
  apply(wet, time) {
    this.drops.material.uniforms.tm.value = time;
    if (this.wet === wet) return;
    this.wet = wet;
    const e = this.env;
    this.drops.visible = wet;
    e.scene.fog.color.set(wet ? '#a5bbcb' : '#c0dff4');
    e.scene.fog.density = wet ? 0.0091 : 0.00475;
    e.sun.intensity = wet ? 0.59 : 2.21;
    e.sun.color.set(wet ? '#d8e9f8' : '#ffe6bc');
    e.hemi.intensity = wet ? 1.94 : 2.34;
    e.hemi.color.set(wet ? '#ccddf1' : '#fffdf8');
    e.rockMaterial.fog = wet;
    e.rockMaterial.needsUpdate = true;
    e.sky.uniforms.wet.value = wet ? 1 : 0;
    e.water.uniforms.wet.value = wet ? 1 : 0;
    e.asphalt.color.set(wet ? '#adbccf' : 'white');
    e.asphalt.specular.set(wet ? '#8ebbd5' : '#000000');
    this.light.visible = wet;
  }
  beams(p) {
    const s = Math.sin(p.h),
      c = Math.cos(p.h),
      y = ground(p.x, p.z);
    this.light.position.set(p.x + 2.23 * s, y + 0.72, p.z - 2.23 * c);
    const x = p.x + 11 * s,
      z = p.z - 11 * c;
    this.light.target.position.set(x, ground(x, z), z);
    this.light.intensity = p.headlights ? 112 : 0;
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

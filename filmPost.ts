import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { TimeOfDay } from '../types/game';

/**
 * Cinematic "film grade" pipeline for Jalgaon Live.
 *
 * Render (HDR, 4x MSAA) -> Bloom -> Color grade (linear, split toning)
 *   -> OutputPass (ACES tone map + sRGB) -> Film pass (vignette, grain, lens fringe)
 *
 * Each time of day has its own look; values ease toward the new look every frame.
 */

interface Look {
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
  split: number;
  saturation: number;
  contrast: number;
  bloomStrength: number;
  bloomThreshold: number;
  grain: number;
  vignette: number;
  chroma: number;
}

const LOOKS: Record<TimeOfDay, Look> = {
  morning: {
    shadowTint: [0.92, 0.98, 1.08],
    highlightTint: [1.08, 1.03, 0.93],
    split: 0.8,
    saturation: 1.05,
    contrast: 1.08,
    bloomStrength: 0.22,
    bloomThreshold: 0.95,
    grain: 0.045,
    vignette: 0.3,
    chroma: 0.0015,
  },
  afternoon: {
    shadowTint: [0.93, 0.99, 1.06],
    highlightTint: [1.07, 1.02, 0.93],
    split: 0.8,
    saturation: 1.1,
    contrast: 1.1,
    bloomStrength: 0.2,
    bloomThreshold: 1.0,
    grain: 0.04,
    vignette: 0.28,
    chroma: 0.0015,
  },
  sunset: {
    shadowTint: [0.88, 0.95, 1.16],
    highlightTint: [1.16, 1.0, 0.82],
    split: 1.0,
    saturation: 1.16,
    contrast: 1.13,
    bloomStrength: 0.42,
    bloomThreshold: 0.8,
    grain: 0.055,
    vignette: 0.38,
    chroma: 0.0025,
  },
  night: {
    shadowTint: [0.82, 0.95, 1.22],
    highlightTint: [1.12, 1.0, 0.86],
    split: 1.0,
    saturation: 1.1,
    contrast: 1.15,
    bloomStrength: 0.6,
    bloomThreshold: 0.72,
    grain: 0.075,
    vignette: 0.45,
    chroma: 0.0035,
  },
};

const GradeShader = {
  name: 'FilmGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uShadowTint: { value: new THREE.Vector3(1, 1, 1) },
    uHighlightTint: { value: new THREE.Vector3(1, 1, 1) },
    uSplit: { value: 0.8 },
    uSat: { value: 1.0 },
    uContrast: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uSplit;
    uniform float uSat;
    uniform float uContrast;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float sh = 1.0 - smoothstep(0.0, 0.5, l);
      float hi = smoothstep(0.4, 1.5, l);
      col = mix(col, col * uShadowTint, sh * uSplit);
      col = mix(col, col * uHighlightTint, hi * uSplit);
      col = mix(vec3(l), col, uSat);
      col = (col - 0.18) * uContrast + 0.18;
      gl_FragColor = vec4(max(col, 0.0), c.a);
    }`,
};

const FilmShader = {
  name: 'FilmFinishShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uGrain: { value: 0.04 },
    uVignette: { value: 0.3 },
    uChroma: { value: 0.0015 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uChroma;
    uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    void main() {
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      vec2 off = d * r2 * uChroma * 12.0;
      vec3 col = vec3(
        texture2D(tDiffuse, vUv + off).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - off).b
      );
      float vig = 1.0 - uVignette * smoothstep(0.25, 0.85, length(d) * 1.25);
      col *= vig;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      float n = hash(floor(vUv * uRes * 0.5) + fract(uTime) * 91.7) - 0.5;
      col += n * uGrain * (1.0 - luma * 0.6);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class FilmPipeline {
  public enabled: boolean;

  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private film: ShaderPass;
  private cur: Look;
  private target: Look;
  private time = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    mode: TimeOfDay,
  ) {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem('jalgaonFilmLook');
    } catch {
      /* storage unavailable */
    }
    this.enabled = saved !== '0';

    const pr = renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(width * pr, height * pr, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);

    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.2, 0.6, 1.0);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.film = new ShaderPass(FilmShader);
    this.composer.addPass(this.film);

    this.cur = { ...LOOKS[mode] };
    this.target = LOOKS[mode];
    this.apply(this.cur);
    this.film.uniforms.uRes.value.set(width * pr, height * pr);
  }

  /** Switch the look (called when the time of day changes). */
  setLook(mode: TimeOfDay) {
    this.target = LOOKS[mode];
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    try {
      window.localStorage.setItem('jalgaonFilmLook', on ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }

  setSize(w: number, h: number) {
    const pr = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.film.uniforms.uRes.value.set(w * pr, h * pr);
  }

  render(dt: number) {
    this.time += dt;
    const k = 1 - Math.exp(-dt * 2.5);
    const c = this.cur as unknown as Record<string, number | number[]>;
    const t = this.target as unknown as Record<string, number | number[]>;
    for (const key of Object.keys(t)) {
      const tv = t[key];
      if (Array.isArray(tv)) {
        const cv = c[key] as number[];
        for (let i = 0; i < tv.length; i++) cv[i] += (tv[i] - cv[i]) * k;
      } else {
        c[key] = (c[key] as number) + ((tv as number) - (c[key] as number)) * k;
      }
    }
    this.apply(this.cur);
    this.film.uniforms.uTime.value = this.time;
    this.composer.render(dt);
  }

  private apply(l: Look) {
    const g = this.grade.uniforms;
    g.uShadowTint.value.set(...l.shadowTint);
    g.uHighlightTint.value.set(...l.highlightTint);
    g.uSplit.value = l.split;
    g.uSat.value = l.saturation;
    g.uContrast.value = l.contrast;
    this.bloom.strength = l.bloomStrength;
    this.bloom.threshold = l.bloomThreshold;
    const f = this.film.uniforms;
    f.uGrain.value = l.grain;
    f.uVignette.value = l.vignette;
    f.uChroma.value = l.chroma;
  }

  dispose() {
    this.composer.dispose();
  }
}

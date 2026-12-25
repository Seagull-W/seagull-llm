import { resolvedSceneFocal, type ImmersiveScene, type ParticlePreset, type ShaderWorld } from '../../theme/immersive-home'
import { isSoftwareRenderer } from '../../theme/render-capability'
import { ParticleSculptureRenderer, type SculptureAssets, type SculpturePreset } from './particle-sculptures'

const VERT_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`

const FRAG_SRC = `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uTexMix;
  uniform vec2 uRes;
  uniform vec2 uTexResA;
  uniform vec2 uTexResB;
  uniform float uTime;
  uniform float uNight;
  uniform int uWorld;
  // 0: grace-scadutree, 1: grace-flame, 2: grace-ranni-stars, 3: grace-ranni-video
  // 4: paper-mist-gull, 5: paper-gull, 6: paper-generative
  // 7: mh-fatalis, 8: mh-zinogre, 9: mh-rajang, 10: mh-longsword, 11: mh-rise-heroines, 12: mh-elders
  // 13: cinema-home, 14: cinema-journey, 15: cinema-generative
  uniform vec2 uMouse;
  uniform vec2 uVel;
  uniform float uHover;
  uniform vec2 uLightOrigin;
  uniform vec2 uFocal;
  uniform vec2 uPulsePos;
  uniform float uPulseAge;
  uniform float uReduced;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  vec2 coverUv(vec2 uv, vec2 texRes, float zoom, vec2 focal) {
    float screenAspect = uRes.x / max(uRes.y, 1.0);
    float imgAspect = texRes.x / max(texRes.y, 1.0);
    float portrait = smoothstep(1.05, 0.72, screenAspect);
    float effZoom = mix(zoom, 1.0, portrait);
    vec2 scale = vec2(1.0);
    if (screenAspect > imgAspect) scale.y = imgAspect / screenAspect;
    else scale.x = screenAspect / imgAspect;
    vec2 span = scale / effZoom;
    vec2 halfSpan = span * 0.5;
    float cx = mix(0.5, clamp(focal.x, halfSpan.x, 1.0 - halfSpan.x), portrait);
    float cy = mix(0.5, clamp(1.0 - focal.y, halfSpan.y, 1.0 - halfSpan.y), portrait);
    vec2 c = (uv - 0.5) * span + vec2(cx, cy);
    return vec2(c.x, 1.0 - c.y);
  }

  float sceneDepth(vec2 uv, int world) {
    if (world == 0) {
      // Scadutree: lower-left foreground cliff + misty valley near, Scadutree far
      float cliff = smoothstep(0.32, 0.06, uv.x) * smoothstep(0.55, 0.90, uv.y);
      float fg = smoothstep(0.72, 0.98, uv.y);
      return clamp(0.14 + cliff * 0.72 + fg * 0.45, 0.05, 1.0);
    }
    if (world == 1) {
      // Day: Malenia centered foreground; Night: Melina on right-center foreground
      float malenia = exp(-pow((uv.x - 0.52) * 3.0, 2.0) - pow((uv.y - 0.48) * 2.4, 2.0)) * 0.62;
      float melina = exp(-pow((uv.x - 0.68) * 3.0, 2.0) - pow((uv.y - 0.62) * 2.4, 2.0)) * 0.68;
      return clamp(0.12 + mix(malenia, melina, uNight), 0.06, 0.95);
    }
    if (world == 2) {
      // Ranni Age of Stars: reflective water & Ranni bottom-center near, colossal Moon far
      float water = smoothstep(0.78, 0.98, uv.y);
      float ranni = exp(-pow((uv.x - 0.50) * 6.0, 2.0) - pow((uv.y - 0.78) * 5.0, 2.0)) * 0.58;
      return clamp(0.10 + water * 0.62 + ranni, 0.05, 0.95);
    }
    if (world == 3) {
      // Live Ranni video: super restrained smooth depth
      return clamp(0.25 + smoothstep(0.55, 1.0, uv.y) * 0.25, 0.15, 0.65);
    }
    if (world == 4 || world == 5) {
      float frontWave = smoothstep(0.68, 0.96, uv.y);
      float gull = exp(-pow((uv.x - 0.78) * 4.2, 2.0) - pow((uv.y - 0.34) * 4.2, 2.0)) * 0.52;
      return clamp(0.10 + frontWave * 0.60 + gull, 0.05, 0.95);
    }
    if (world == 7) {
      // Fatalis: foreground Hunter + Schrade ruins near, Fatalis mid-far
      float fg = smoothstep(0.74, 0.98, uv.y);
      float dragon = exp(-pow((uv.x - 0.44) * 3.0, 2.0) - pow((uv.y - 0.36) * 2.6, 2.0)) * 0.45;
      return clamp(0.12 + fg * 0.65 + dragon, 0.05, 0.95);
    }
    if (world == 8 || world == 9 || world == 10) {
      // Zinogre / Furious Rajang / Long Sword foreground subject
      float subj = exp(-pow((uv.x - 0.58) * 2.6, 2.0) - pow((uv.y - 0.52) * 2.4, 2.0)) * 0.58;
      return clamp(0.12 + subj + smoothstep(0.75, 1.0, uv.y) * 0.32, 0.06, 0.95);
    }
    return clamp(0.18 + smoothstep(0.62, 1.0, uv.y) * 0.30, 0.08, 0.72);
  }

  vec3 sampleHybrid(vec2 uvA, vec2 uvB) {
    vec3 a = texture2D(uTexA, clamp(uvA, vec2(0.001), vec2(0.999))).rgb;
    if (uTexMix <= 0.001) return a;
    vec3 b = texture2D(uTexB, clamp(uvB, vec2(0.001), vec2(0.999))).rgb;
    return mix(a, b, uTexMix);
  }

  // ===== PURE PROCEDURAL WEBGL2 SHADERS (STREAM C) =====

  vec3 renderPaperGenerative(vec2 uv) {
    vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 m = uMouse - 0.5;
    float t = uTime * 0.35;
    float grain = (noise(uv * uRes * 0.18) - 0.5) * 0.032 + (noise(uv * 28.0) - 0.5) * 0.018;

    vec3 skyDay = mix(vec3(0.96, 0.95, 0.91), vec3(0.87, 0.92, 0.93), uv.x * 0.7 + (1.0 - uv.y) * 0.3);
    vec3 skyNight = mix(vec3(0.06, 0.13, 0.16), vec3(0.11, 0.21, 0.26), uv.x * 0.6 + uv.y * 0.4);
    vec3 col = mix(skyDay, skyNight, uNight);

    vec2 orbPos = vec2(0.76, 0.76) + m * vec2(-0.025, -0.02);
    float dOrb = length((uv - orbPos) * aspect);
    float orbMask = smoothstep(0.105, 0.098, dOrb);
    float moonCut = smoothstep(0.092, 0.086, length((uv - (orbPos + vec2(-0.026, 0.018))) * aspect));
    float paperOrb = mix(orbMask, max(0.0, orbMask - moonCut), uNight);
    vec3 orbCol = mix(vec3(0.99, 0.96, 0.88), vec3(0.93, 0.95, 0.88), uNight);
    float orbShadow = smoothstep(0.135, 0.095, length((uv - (orbPos + vec2(0.008, -0.01))) * aspect)) * 0.12;
    col -= orbShadow * (1.0 - paperOrb);
    col = mix(col, orbCol, paperOrb);
    col += mix(vec3(0.98, 0.91, 0.74), vec3(0.55, 0.82, 0.88), uNight) * exp(-dOrb * 3.8) * 0.18;

    float rDist = length((uv - uPulsePos) * aspect);
    float ripple = sin((rDist - uPulseAge * 0.42) * 32.0) * exp(-abs(rDist - uPulseAge * 0.42) * 14.0) * exp(-uPulseAge * 1.8) * 0.014;

    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float layerT = fi / 5.0;
      float px = uv.x + m.x * (0.018 + layerT * 0.055) + fi * 0.37;
      float baseH = 0.50 - layerT * 0.088 + (uv.x - 0.35) * (0.14 + layerT * 0.05);
      float wave = sin(px * (3.6 + fi * 0.65) + t * (0.45 + layerT * 0.45)) * (0.042 - layerT * 0.004)
                 + cos(px * (7.2 - fi * 0.4) - t * 0.3) * 0.016
                 + ripple * (0.5 + layerT);
      float h = baseH + wave;

      vec3 cDay = mix(vec3(0.83, 0.90, 0.91), vec3(0.13, 0.34, 0.39), pow(layerT, 0.9));
      vec3 cNight = mix(vec3(0.14, 0.26, 0.31), vec3(0.05, 0.11, 0.14), pow(layerT, 0.9));
      vec3 waveCol = mix(cDay, cNight, uNight);

      float distEdge = uv.y - h;
      float shadow = smoothstep(0.032, 0.0, distEdge) * smoothstep(-0.004, 0.002, distEdge);
      col *= (1.0 - shadow * mix(0.14, 0.32, uNight));

      float inside = smoothstep(0.003, -0.002, distEdge);
      float rimHighlight = smoothstep(-0.007, 0.0, distEdge) * inside * 0.09;
      col = mix(col, waveCol + rimHighlight, inside);
    }
    return clamp(col + grain, 0.0, 1.0);
  }

  vec3 renderCinemaGenerative(vec2 uv) {
    vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 p = (uv - 0.5) * aspect;
    vec2 m = (uMouse - 0.5) * aspect;
    float t = uTime * 0.28;

    vec3 bgDay = mix(vec3(0.14, 0.17, 0.13), vec3(0.29, 0.26, 0.18), smoothstep(-0.5, 0.6, p.x + p.y * 0.5));
    vec3 bgNight = mix(vec3(0.04, 0.05, 0.05), vec3(0.09, 0.11, 0.10), smoothstep(-0.6, 0.7, p.y));
    vec3 col = mix(bgDay, bgNight, uNight);

    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float seed = hash(vec2(fi * 3.17, fi * 7.41));
      vec2 center = vec2(
        sin(t * (0.28 + seed * 0.35) + fi * 1.9) * 0.68 + 0.16,
        cos(t * (0.24 + seed * 0.28) + fi * 2.7) * 0.42
      ) - m * (0.08 + seed * 0.12);
      float rad = 0.06 + seed * 0.13;
      float d = length(p - center);
      float disc = smoothstep(rad, rad * 0.58, d) * (0.55 + 0.45 * smoothstep(rad * 0.35, rad * 0.88, d));

      vec3 dayTint = mix(vec3(0.96, 0.84, 0.56), vec3(0.68, 0.82, 0.64), fract(seed * 5.3));
      vec3 nightTint = mix(
        mix(vec3(0.96, 0.46, 0.36), vec3(0.98, 0.82, 0.45), fract(seed * 3.7)),
        vec3(0.56, 0.86, 0.74),
        step(0.66, fract(seed * 7.1))
      );
      float pulse = 0.6 + 0.4 * sin(t * 2.2 + fi * 3.1);
      col += mix(dayTint, nightTint, uNight) * disc * pulse * mix(0.24, 0.38, uNight);
    }

    vec2 pc = (uPulsePos - 0.5) * aspect;
    col += mix(vec3(1.0, 0.90, 0.68), vec3(1.0, 0.74, 0.54), uNight) * exp(-length(p - pc) * 4.5) * exp(-uPulseAge * 1.8) * 0.55;
    col += (hash(uv * uRes + floor(uTime * 24.0) * 0.173) - 0.5) * 0.036;
    return col / (1.0 + col * 0.32);
  }

  void main() {
    if (uWorld == 6) {
      gl_FragColor = vec4(renderPaperGenerative(vUv), 1.0);
      return;
    }
    if (uWorld == 15) {
      vec3 c = renderCinemaGenerative(vUv);
      float vig = 1.0 - dot(vUv - 0.5, vUv - 0.5) * 0.65;
      gl_FragColor = vec4(c * clamp(vig, 0.55, 1.0), 1.0);
      return;
    }

    float t = uReduced > 0.5 ? 0.0 : uTime;
    vec2 mouseOff = uReduced > 0.5 ? vec2(0.0) : (uMouse - 0.5);
    float zoom = (uWorld == 3 || uWorld == 13 || uWorld == 14)
      ? (1.032 + 0.008 * sin(t * 0.18))
      : (1.050 + 0.009 * sin(t * 0.22));
    if (uReduced > 0.5) zoom = 1.01;

    vec2 uvA = coverUv(vUv, uTexResA, zoom, uFocal);
    vec2 uvB = coverUv(vUv, uTexResB, zoom, uFocal);
    float depth = sceneDepth(uvA, uWorld);

    float paraScale = (uWorld == 3 || uWorld == 13 || uWorld == 14) ? 0.012 : (uWorld == 4 || uWorld == 5 ? 0.018 : 0.025);
    vec2 shift = mouseOff * (depth - 0.35) * paraScale;

    if (uReduced < 0.5) {
      if (uWorld == 1 && uNight > 0.25) {
        // Melina Forge (Night): upward organic flame heat shimmer in lower-right fire
        float flameZone = exp(-pow((uvA.x - 0.78) * 3.0, 2.0) - pow((uvA.y - 0.74) * 2.6, 2.0));
        shift.x += sin(uvA.y * 44.0 - t * 6.2 + uvA.x * 16.0) * 0.0024 * flameZone * uNight;
      } else if (uWorld == 2) {
        // Age of Stars: subtle mirror-water ripple along bottom lake
        float waterMask = smoothstep(0.80, 0.96, uvA.y);
        shift.x += sin(uvA.y * 64.0 - t * 2.4 + uvA.x * 18.0) * 0.0024 * waterMask;
      } else if (uWorld == 4) {
        // Paper Coast Mist Gull: ultra-gentle wave breath along lower-right contour sea
        float seaMask = smoothstep(0.56, 0.92, uvA.y) * smoothstep(0.28, 0.85, uvA.x);
        shift.x += sin(uvA.y * 26.0 - t * 1.2 + uvA.x * 8.0) * 0.0014 * seaMask;
      } else if (uWorld == 7) {
        // Fatalis: Schrade hellfire heat shimmer
        float breath = exp(-pow((uvA.x - 0.34) * 3.4, 2.0) - pow((uvA.y - 0.54) * 2.4, 2.0));
        shift.x += sin(uvA.y * 48.0 - t * 7.2 + uvA.x * 14.0) * 0.0026 * breath;
      } else if (uWorld == 12 && uNight < 0.5) {
        // Valstrax: volcanic caldera lava shimmer
        float lava = smoothstep(0.68, 0.96, uvA.y);
        shift.x += sin(uvA.y * 42.0 - t * 4.5 + uvA.x * 12.0) * 0.0018 * lava;
      }
    }

    float ringGlow = 0.0;
    if (uReduced < 0.5 && uPulseAge >= 0.0 && uPulseAge < 2.2) {
      vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
      vec2 dp = (vUv - uPulsePos) * aspect;
      float dist = length(dp);
      float wave = exp(-pow((dist - uPulseAge * 0.56) * 18.0, 2.0)) * exp(-uPulseAge * 1.55);
      shift += normalize(dp + 0.0001) * wave * 0.008;
      ringGlow = wave;
    }

    vec2 sUvA = uvA + shift;
    vec2 sUvB = uvB + shift;

    vec3 col;
    if (uWorld != 4 && uWorld != 5 && uReduced < 0.5) {
      float ca = clamp(length(uVel) * 0.0016, 0.0, 0.0018);
      vec2 dir = (vUv - 0.5) * ca;
      col.r = sampleHybrid(sUvA + dir, sUvB + dir).r;
      col.g = sampleHybrid(sUvA, sUvB).g;
      col.b = sampleHybrid(sUvA - dir, sUvB - dir).b;
    } else {
      col = sampleHybrid(sUvA, sUvB);
    }

    // Scene-specific atmospheric lighting
    if (uWorld == 0) {
      // Scadutree volumetric scattering rays
      vec2 lightUv = uLightOrigin;
      vec2 rayStep = (sUvA - lightUv) / 12.0;
      vec2 sp = sUvA;
      float illum = 0.0, decay = 1.0;
      for (int i = 0; i < 12; i++) {
        sp -= rayStep;
        vec3 s = sampleHybrid(sp, sp);
        float luma = dot(s, vec3(0.299, 0.587, 0.114));
        illum += smoothstep(0.62, 1.0, luma) * decay;
        decay *= 0.88;
      }
      illum /= 12.0;
      float nearL = exp(-length((sUvA - lightUv) * vec2(1.0, 1.2)) * 1.1);
      col += vec3(1.0, 0.84, 0.46) * illum * nearL * 0.42 * (0.85 + 0.15 * sin(t * 0.9) + 0.10 * uHover);
    } else if (uWorld == 1) {
      // Day: Malenia luminous upper-right divine ray; Night: Melina Forge flickering firelight
      float dBeam = length((sUvA - uLightOrigin) * vec2(1.0, 1.25));
      col += vec3(1.0, 0.90, 0.94) * exp(-dBeam * 2.1) * (0.10 + 0.05 * sin(t * 1.1)) * (1.0 - uNight);
      float flicker = 0.88 + 0.12 * sin(t * 4.5) + 0.06 * cos(t * 9.3);
      float dFire = length((sUvA - vec2(0.78, 0.74)) * vec2(1.1, 1.0));
      col += vec3(1.0, 0.52, 0.16) * exp(-dFire * 2.4) * 0.18 * flicker * uNight;
    } else if (uWorld == 2) {
      // Day: Godfrey golden Erdtree corner glow & sea spray mist; Night: Age of Stars moon aura & misty lake
      float dGold = length((sUvA - uLightOrigin) * vec2(1.0, 1.15));
      float mist = fbm(vec2(uvA.x * 4.0 + t * 0.06, uvA.y * 5.0));
      col += vec3(1.0, 0.84, 0.48) * exp(-dGold * 2.2) * (0.12 + 0.04 * sin(t * 0.9)) * (1.0 - uNight);
      col += vec3(0.68, 0.76, 0.78) * 0.10 * smoothstep(0.66, 0.94, uvA.y) * mist * (1.0 - uNight);
      float dMoon = length((sUvA - vec2(0.52, 0.24)) * vec2(1.0, 1.25));
      col += vec3(0.46, 0.70, 1.0) * exp(-dMoon * 2.0) * (0.10 + 0.05 * sin(t * 1.0)) * uNight;
      col += vec3(0.36, 0.58, 0.86) * 0.14 * smoothstep(0.68, 0.90, uvA.y) * mist * uNight;
    } else if (uWorld == 4) {
      // Paper Mist Gull: delicate morning mist sheen (Day) / subtle luminous tide pulse (Night)
      float tide = smoothstep(0.54, 0.92, uvA.y) * smoothstep(0.32, 0.90, uvA.x);
      float waveGlow = pow(0.5 + 0.5 * sin(uvA.x * 9.0 - t * 0.95 + uvA.y * 5.0), 3.0);
      col += mix(vec3(0.98, 0.96, 0.90) * 0.04, vec3(0.36, 0.82, 0.86) * 0.10, uNight) * tide * waveGlow;
    } else if (uWorld == 7) {
      // Fatalis: Schrade firelight & apocalyptic crimson sky glow
      float flick = 0.86 + 0.14 * sin(t * 5.2) + 0.07 * cos(t * 10.7);
      float dBreath = length((sUvA - vec2(0.34, 0.52)) * vec2(1.2, 0.9));
      float dSky = length((sUvA - vec2(0.82, 0.28)) * vec2(1.1, 1.1));
      col += vec3(1.0, 0.36, 0.14) * exp(-dBreath * 2.8) * 0.18 * flick;
      col += vec3(1.0, 0.54, 0.26) * exp(-dSky * 2.4) * 0.14 * (0.9 + 0.1 * sin(t * 1.8));
    } else if (uWorld == 8) {
      // Supercharged Zinogre: rhythmic lightning pillar surge
      float bolt = pow(0.5 + 0.5 * sin(t * 3.8) * cos(t * 6.7), 4.0);
      float dBolt = length((sUvA - vec2(0.56, 0.34)) * vec2(1.5, 0.85));
      col += vec3(0.42, 0.88, 1.0) * exp(-dBolt * 2.3) * (0.08 + 0.22 * bolt);
    } else if (uWorld == 9) {
      // Furious Rajang: golden electric super-saiyan surge
      float surge = 0.82 + 0.18 * sin(t * 6.4) + 0.09 * cos(t * 13.1);
      float dMane = length((sUvA - vec2(0.76, 0.68)) * vec2(1.2, 1.1));
      col += vec3(1.0, 0.86, 0.34) * exp(-dMane * 2.6) * 0.18 * surge;
    } else if (uWorld == 10) {
      // Long Sword Kamura: crimson Spirit Gauge slash pulse
      float slash = pow(0.5 + 0.5 * sin(t * 2.4), 3.0);
      float dGlint = length((sUvA - vec2(0.54, 0.62)) * vec2(1.1, 1.5));
      col += vec3(1.0, 0.20, 0.26) * exp(-dGlint * 2.6) * (0.08 + 0.14 * slash);
    } else if (uWorld == 12) {
      // Valstrax (Day) crimson dragon wing glow / Alatreon (Night) elemental flash
      float pulse = 0.85 + 0.15 * sin(t * 3.2);
      vec3 elderTint = mix(vec3(1.0, 0.24, 0.18), vec3(0.45, 0.82, 1.0), uNight);
      col += elderTint * exp(-length((sUvA - uLightOrigin) * vec2(1.2, 1.1)) * 2.4) * 0.14 * pulse;
    } else if (uWorld == 13 || uWorld == 14) {
      if (uWorld == 13 && uNight < 0.6) {
        float trees = fbm(vec2(uvA.x * 2.5 - t * 0.42, uvA.y * 1.6));
        col *= mix(1.0, mix(0.92, 1.10, smoothstep(0.36, 0.72, trees)), (1.0 - uNight) * (1.0 - uReduced));
      } else if (uWorld == 13 && uNight >= 0.4) {
        float fw = pow(0.5 + 0.5 * sin(t * 2.1) * cos(t * 1.37), 3.0);
        col += vec3(1.0, 0.68, 0.44) * exp(-length((sUvA - vec2(0.54, 0.28)) * vec2(1.4, 1.1)) * 2.6) * fw * 0.14 * uNight;
      }
      if (uReduced < 0.5) col += (hash(vUv * uRes + floor(t * 24.0) * 0.137) - 0.5) * 0.028;
    }

    vec3 pTint = mix(vec3(1.0, 0.90, 0.62), vec3(0.64, 0.86, 1.0), uNight);
    if (uWorld == 1 || uWorld == 7 || uWorld == 10) pTint = vec3(1.0, 0.44, 0.24);
    else if (uWorld == 8) pTint = vec3(0.48, 0.92, 1.0);
    else if (uWorld == 9) pTint = vec3(1.0, 0.88, 0.36);
    col += pTint * ringGlow * 0.34;
    col *= (1.0 + uHover * 0.025);

    if (uWorld != 4 && uWorld != 5) {
      float vig = 1.0 - dot((vUv - 0.5) * vec2(1.04, 1.10), (vUv - 0.5) * vec2(1.04, 1.10)) * 0.30;
      col *= clamp(vig, 0.74, 1.02);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`

const WORLD_INDEX: Record<ShaderWorld, number> = {
  'grace-scadutree': 0,
  'grace-flame': 1,
  'grace-ranni-stars': 2,
  'grace-ranni-video': 3,
  'grace-sculpture': -1,
  'paper-mist-sculpture': -1,
  'paper-mist-gull': 4,
  'paper-gull': 5,
  'paper-generative': 6,
  'mh-fatalis': 7,
  'mh-zinogre': 8,
  'mh-rajang': 9,
  'mh-longsword': 10,
  'mh-rise-heroines': 11,
  'mh-elders': 12,
  'mh-sculpture': -1,
  'cinema-home': 13,
  'cinema-journey': 14,
  'cinema-generative': 15,
}

interface Particle {
  x: number; y: number; vx: number; vy: number
  size: number; depth: number; angle: number; spin: number
  tilt: number; tiltSpeed: number; phase: number; kind: number; alpha: number
}

interface Burst {
  x: number; y: number; vx: number; vy: number; life: number; decay: number; size: number
}

export class ImmersiveStageEngine {
  private glCanvas: HTMLCanvasElement
  private fxCanvas: HTMLCanvasElement
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null
  private fxCtx: CanvasRenderingContext2D | null = null
  private program: WebGLProgram | null = null
  private quadBuf: WebGLBuffer | null = null
  private aPosLoc = 0
  private locs: Record<string, WebGLUniformLocation | null> = {}
  private texA: WebGLTexture | null = null
  private texB: WebGLTexture | null = null
  private texResA: [number, number] = [2560, 1440]
  private texResB: [number, number] = [2560, 1440]
  private texMix = 0
  private texReady = false
  private currentImageUrl = ''
  private imageCache = new Map<string, HTMLImageElement>()
  private videoEl: HTMLVideoElement | null = null
  private videoReady = false

  private sculptureRenderer: ParticleSculptureRenderer | null = null
  private activeSculpture: SculpturePreset | null = null

  private rafId = 0
  private lastTs = 0
  private time = 0
  private width = 1
  private height = 1
  private dpr = 1

  private worldIndex = 0
  private particlePreset: ParticlePreset = 'grace-leaves'
  private pixelated = false
  private lightOrigin: [number, number] = [0.54, 0.34]
  private focal: [number, number] = [0.5, 0.44]
  private targetNight = 0
  private nightMix = 0
  private mouseX = 0.5
  private mouseY = 0.5
  private smoothX = 0.5
  private smoothY = 0.5
  private velX = 0
  private velY = 0
  private menuHover = 0
  private targetMenuHover = 0
  private menuFocus: 'none' | 'default' | 'atlas' | 'search' = 'none'
  private pulseX = 0.5
  private pulseY = 0.5
  private pulseTime = -10
  private reducedMotion = false
  private software = false
  private paused = false
  private destroyed = false
  private lastDrawTs = 0
  private glowSprites = new Map<string, HTMLCanvasElement>()

  private particles: Particle[] = []
  private trail: { x: number; y: number; life: number }[] = []
  private bursts: Burst[] = []

  private onResizeBound: () => void
  private onVisibilityBound: () => void

  constructor(glCanvas: HTMLCanvasElement, fxCanvas: HTMLCanvasElement, sculptureAssets: SculptureAssets) {
    this.glCanvas = glCanvas
    this.fxCanvas = fxCanvas
    this.fxCtx = fxCanvas.getContext('2d')
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    this.gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
      || glCanvas.getContext('webgl', { alpha: false, antialias: false })
    this.software = isSoftwareRenderer(this.gl)

    this.initGL()
    if (this.gl) {
      this.sculptureRenderer = new ParticleSculptureRenderer(this.gl, sculptureAssets)
    }
    this.resize()
    this.initParticles()

    this.onResizeBound = () => this.resize()
    this.onVisibilityBound = () => {
      if (document.hidden) {
        cancelAnimationFrame(this.rafId)
        this.rafId = 0
      } else if (!this.destroyed && !this.paused && !this.rafId) {
        this.lastTs = performance.now()
        this.rafId = requestAnimationFrame(ts => this.tick(ts))
      }
    }

    window.addEventListener('resize', this.onResizeBound, { passive: true })
    document.addEventListener('visibilitychange', this.onVisibilityBound)
    this.lastTs = performance.now()
    this.rafId = requestAnimationFrame(ts => this.tick(ts))
  }

  private compileShader(type: number, src: string): WebGLShader | null {
    if (!this.gl) return null
    const sh = this.gl.createShader(type)
    if (!sh) return null
    this.gl.shaderSource(sh, src)
    this.gl.compileShader(sh)
    if (!this.gl.getShaderParameter(sh, this.gl.COMPILE_STATUS)) {
      console.error('Immersive shader compile error:', this.gl.getShaderInfoLog(sh))
      this.gl.deleteShader(sh)
      return null
    }
    return sh
  }

  private createTexture(rgba: [number, number, number, number]): WebGLTexture | null {
    if (!this.gl) return null
    const tex = this.gl.createTexture()
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex)
    this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, 1, 1, 0, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(rgba))
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE)
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE)
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR)
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR)
    return tex
  }

  private initGL() {
    const gl = this.gl
    if (!gl) return
    const vs = this.compileShader(gl.VERTEX_SHADER, VERT_SRC)
    const fs = this.compileShader(gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vs || !fs) return
    const prog = gl.createProgram()
    if (!prog) return
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('Immersive program link error:', gl.getProgramInfoLog(prog))
      return
    }
    this.program = prog
    this.quadBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    this.aPosLoc = gl.getAttribLocation(prog, 'aPos')

    for (const name of [
      'uTexA', 'uTexB', 'uTexMix', 'uRes', 'uTexResA', 'uTexResB',
      'uTime', 'uNight', 'uWorld', 'uMouse', 'uVel', 'uHover',
      'uLightOrigin', 'uFocal', 'uPulsePos', 'uPulseAge', 'uReduced',
    ]) {
      this.locs[name] = gl.getUniformLocation(prog, name)
    }

    this.texA = this.createTexture([18, 20, 18, 255])
    this.texB = this.createTexture([18, 20, 18, 255])
  }

  private uploadTexture(tex: WebGLTexture | null, source: TexImageSource, nearest: boolean) {
    const gl = this.gl
    if (!gl || !tex) return
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    const filter = nearest ? gl.NEAREST : gl.LINEAR
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  }

  public setScene(scene: ImmersiveScene, imageUrl: string | undefined, dark: boolean, video?: { webm?: string; mp4?: string }) {
    this.worldIndex = WORLD_INDEX[scene.shaderWorld] ?? 0
    this.particlePreset = (dark && scene.particlePresetDark) ? scene.particlePresetDark : scene.particlePreset
    this.pixelated = Boolean(scene.pixelated)
    this.targetNight = dark ? 1 : 0
    this.lightOrigin = (dark && scene.lightOriginDark) ? scene.lightOriginDark : (scene.lightOrigin || [0.54, 0.34])
    this.focal = resolvedSceneFocal(scene, dark)

    this.teardownVideo()

    if (scene.kind === 'sculpture') {
      const preset = scene.shaderWorld as SculpturePreset
      this.activeSculpture = preset
      this.currentImageUrl = ''
      this.texMix = 0
      this.texReady = true
      this.glCanvas.style.opacity = '1'
      void this.sculptureRenderer?.configure(preset, dark)
      return
    }
    this.activeSculpture = null

    if (imageUrl && imageUrl !== this.currentImageUrl) {
      const prevUrl = this.currentImageUrl
      this.currentImageUrl = imageUrl
      const commitImage = (img: HTMLImageElement) => {
        if (this.destroyed || this.currentImageUrl !== imageUrl) return
        if (prevUrl && this.texReady && this.imageCache.has(prevUrl)) {
          const prev = this.imageCache.get(prevUrl)!
          this.uploadTexture(this.texA, prev, this.pixelated)
          this.texResA = [prev.naturalWidth || 2560, prev.naturalHeight || 1440]
          this.uploadTexture(this.texB, img, this.pixelated)
          this.texResB = [img.naturalWidth || 2560, img.naturalHeight || 1440]
          this.texMix = 0.01
        } else {
          this.uploadTexture(this.texA, img, this.pixelated)
          this.texResA = [img.naturalWidth || 2560, img.naturalHeight || 1440]
          this.texMix = 0
        }
        this.texReady = true
        this.glCanvas.style.opacity = '1'
      }
      const cached = this.imageCache.get(imageUrl)
      if (cached && cached.complete && cached.naturalWidth) {
        commitImage(cached)
      } else {
        // Immediately hide stale WebGL texture so .im-poster shows the new scene without delay
        this.texReady = false
        this.texMix = 0
        this.glCanvas.style.opacity = '0'
        const img = new Image()
        img.decoding = 'async'
        img.onload = () => {
          this.imageCache.set(imageUrl, img)
          commitImage(img)
        }
        img.src = imageUrl
      }
    } else if (!imageUrl) {
      this.currentImageUrl = ''
      this.texMix = 0
      this.texReady = true
      this.glCanvas.style.opacity = '1'
    } else {
      this.glCanvas.style.opacity = this.texReady ? '1' : '0'
    }

    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if ((video?.webm || video?.mp4) && !this.reducedMotion && !conn?.saveData) {
      const vid = document.createElement('video')
      vid.muted = true
      vid.loop = true
      vid.playsInline = true
      vid.autoplay = true
      vid.crossOrigin = 'anonymous'
      if (video.webm) {
        const s = document.createElement('source')
        s.src = video.webm
        s.type = 'video/webm'
        vid.appendChild(s)
      }
      if (video.mp4) {
        const s = document.createElement('source')
        s.src = video.mp4
        s.type = 'video/mp4'
        vid.appendChild(s)
      }
      vid.addEventListener('canplay', () => {
        if (this.videoEl === vid && !this.destroyed) {
          this.videoReady = true
          vid.play().catch(() => {})
        }
      })
      this.videoEl = vid
    }
  }

  private teardownVideo() {
    if (this.videoEl) {
      this.videoEl.pause()
      this.videoEl.removeAttribute('src')
      this.videoEl.load()
      this.videoEl = null
    }
    this.videoReady = false
  }

  public setPointer(clientX: number, clientY: number) {
    this.mouseX = clientX / Math.max(this.width, 1)
    this.mouseY = clientY / Math.max(this.height, 1)
    if (!this.reducedMotion && !this.activeSculpture) {
      this.trail.push({ x: clientX, y: clientY, life: 1 })
      if (this.trail.length > 22) this.trail.shift()
    }
  }

  public setMenuHover(active: boolean, focus: 'default' | 'atlas' | 'search' = 'default') {
    this.targetMenuHover = active ? 1 : 0
    this.menuFocus = active ? focus : 'none'
  }

  public triggerPulse(clientX: number, clientY: number) {
    if (this.reducedMotion) return
    const nx = clientX / Math.max(this.width, 1)
    const ny = clientY / Math.max(this.height, 1)
    if (this.activeSculpture) {
      this.sculptureRenderer?.triggerPulse(nx, ny, this.width / Math.max(this.height, 1))
      return
    }
    this.pulseX = nx
    this.pulseY = ny
    this.pulseTime = this.time
    const count = 20
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28
      const spd = 1.3 + Math.random() * 3.4
      this.bursts.push({
        x: clientX, y: clientY,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 0.35,
        life: 1, decay: 0.018 + Math.random() * 0.015, size: 1.6 + Math.random() * 2.5,
      })
    }
  }

  public preloadImages(urls: string[]) {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conn?.saveData) return
    for (const url of urls) {
      if (!url || this.imageCache.has(url)) continue
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => { this.imageCache.set(url, img) }
      img.src = url
    }
  }

  private resize() {
    this.width = window.innerWidth
    this.height = window.innerHeight
    const maxDpr = this.software ? 1 : (this.width <= 720 ? 1.5 : 2)
    this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr)

    this.glCanvas.width = Math.round(this.width * this.dpr)
    this.glCanvas.height = Math.round(this.height * this.dpr)
    if (this.gl) this.gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height)

    this.fxCanvas.width = Math.round(this.width * this.dpr)
    this.fxCanvas.height = Math.round(this.height * this.dpr)
    this.fxCtx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
  }

  private initParticles() {
    this.particles.length = 0
    for (let i = 0; i < 105; i++) {
      const depth = 0.25 + Math.random() * 0.95
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (-0.5 - Math.random() * 0.85) * depth,
        vy: (0.25 + Math.random() * 0.52) * depth,
        size: (2.0 + Math.random() * 4.2) * depth,
        depth,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.042,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 0.02 + Math.random() * 0.032,
        phase: Math.random() * Math.PI * 2,
        kind: Math.random(),
        alpha: 0.30 + Math.random() * 0.62,
      })
    }
  }

  private getGlowSprite(key: string, c0: string, midStop: number, c1: string, c2: string): HTMLCanvasElement {
    const existing = this.glowSprites.get(key)
    if (existing) return existing
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const g = c.getContext('2d')
    if (g) {
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      grad.addColorStop(0, c0)
      grad.addColorStop(midStop, c1)
      grad.addColorStop(1, c2)
      g.fillStyle = grad
      g.fillRect(0, 0, 64, 64)
    }
    this.glowSprites.set(key, c)
    return c
  }

  private renderParticles(dt: number) {
    const ctx = this.fxCtx
    if (!ctx) return
    ctx.clearRect(0, 0, this.width, this.height)
    if (this.reducedMotion || this.particlePreset === 'none') return

    const preset = this.particlePreset
    const night = this.nightMix
    const mx = this.smoothX * this.width
    const my = this.smoothY * this.height
    const W = this.width
    const H = this.height

    if (preset === 'generative-flow') {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 36; i++) {
        const p = this.particles[i]
        const d = Math.hypot(p.x - mx, p.y - my)
        if (d < 160) {
          const a = (1 - d / 160) * 0.20
          ctx.strokeStyle = night > 0.5 ? `rgba(155, 206, 255, ${a})` : `rgba(248, 214, 128, ${a})`
          ctx.lineWidth = 0.8
          ctx.beginPath()
          ctx.moveTo(mx, my)
          ctx.lineTo(p.x, p.y)
          ctx.stroke()
        }
      }
      ctx.restore()
    }

    // Subtle electric micro-arcs near cursor on Zinogre / Rajang scenes
    if ((preset === 'mh-thunder' || preset === 'mh-golden-sparks') && Math.hypot(this.velX, this.velY) > 0.25 && Math.random() < dt * 14) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const isGold = preset === 'mh-golden-sparks'
      ctx.strokeStyle = isGold ? 'rgba(255, 224, 118, 0.72)' : 'rgba(120, 232, 255, 0.76)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      let ax = mx, ay = my
      ctx.moveTo(ax, ay)
      for (let seg = 0; seg < 4; seg++) {
        ax += (Math.random() - 0.5) * 44
        ay += (Math.random() - 0.5) * 44
        ctx.lineTo(ax, ay)
      }
      ctx.stroke()
      ctx.restore()
    }

    const activeCount = preset === 'cinema-dust' ? 42 : (preset === 'paper-petals' ? 30 : (preset === 'mh-sakura' ? 54 : 84))
    for (let i = 0; i < activeCount; i++) {
      const p = this.particles[i]
      let vx = p.vx, vy = p.vy

      if (preset === 'embers' || preset === 'mh-crimson-slash') {
        vx = Math.sin(this.time * 1.6 + p.phase) * 0.48 - (preset === 'mh-crimson-slash' ? 0.85 : 0.34) * p.depth
        vy = -0.82 - 1.38 * p.depth
      } else if (preset === 'nokron-stars') {
        vx = Math.sin(this.time * 0.55 + p.phase) * 0.18
        vy = -0.18 - 0.22 * p.depth
      } else if (preset === 'paper-petals') {
        vx = -0.38 * p.depth + Math.sin(this.time * 0.65 + p.phase) * 0.18
        vy = 0.08 * p.depth + Math.cos(this.time * 0.8 + p.phase) * 0.11
      } else if (preset === 'mh-thunder') {
        // Swirling Fulgurbugs rising around Zinogre
        vx = Math.sin(this.time * 2.1 + p.phase) * 0.72 - 0.15 * p.depth
        vy = -0.52 * p.depth + Math.cos(this.time * 1.8 + p.phase) * 0.35
      } else if (preset === 'mh-golden-sparks') {
        // Furious Rajang crackling golden upward surge
        vx = Math.sin(this.time * 3.2 + p.phase) * 0.85
        vy = -1.15 * p.depth - 0.45
      } else if (preset === 'mh-sakura') {
        // Day: diagonal sakura breeze; Night: drifting Qurio crimson-violet motes
        vx = night > 0.5 ? Math.sin(this.time * 1.1 + p.phase) * 0.35 : (-0.72 * p.depth + Math.sin(this.time * 1.2 + p.phase) * 0.28)
        vy = night > 0.5 ? (-0.32 * p.depth) : (0.48 * p.depth + Math.cos(this.time * 1.4 + p.phase) * 0.18)
      } else if (preset === 'cinema-dust') {
        vx = (1 - night) * (-0.38 * p.depth) + night * Math.sin(this.time * 0.5 + p.phase) * 0.15
        vy = (1 - night) * (0.08 * Math.sin(this.time + p.phase)) + night * (-0.16 * p.depth)
      }

      const dx = p.x - mx, dy = p.y - my
      const dist = Math.hypot(dx, dy)
      const radius = preset === 'cinema-dust' ? 115 : 190
      if (dist < radius && dist > 1) {
        const f = 1 - dist / radius
        const strength = (preset === 'cinema-dust' ? 0.5 : 1.3) * f * p.depth
        p.x += (-dy / dist) * strength * 1.3 + this.velX * f * 15 * p.depth
        p.y += (dx / dist) * strength * 1.3 + this.velY * f * 15 * p.depth
        p.spin += 0.004 * f
      }

      p.x += vx * dt * 60
      p.y += (vy + Math.sin(this.time * 1.3 + p.phase) * 0.12) * dt * 60
      p.angle += p.spin * dt * 60
      p.tilt += p.tiltSpeed * dt * 60
      p.spin *= 0.985

      if (p.x < -50) { p.x = W + 35; p.y = Math.random() * H }
      if (p.x > W + 60) { p.x = -35; p.y = Math.random() * H }
      if (p.y > H + 50) { p.y = -35; p.x = Math.random() * W }
      if (p.y < -50) { p.y = H + 35; p.x = Math.random() * W }

      const twinkle = 0.62 + 0.38 * Math.sin(this.time * 2.4 + p.phase)
      const alpha = p.alpha * twinkle

      ctx.save()
      ctx.translate(p.x, p.y)

      if (preset === 'paper-petals') {
        // True 3D-folded two-facet origami paper flakes & occasional tiny gliding paper gulls
        const fold = Math.cos(p.tilt)
        const scaleY = 0.28 + 0.72 * Math.abs(fold)
        const s = p.size * 1.45
        if (i < 3) {
          // Graceful miniature folded origami gull gliding gently in the breeze
          const wingFlap = Math.sin(this.time * 3.1 + p.phase) * 0.38
          ctx.rotate(-0.18 + Math.sin(this.time * 0.8 + p.phase) * 0.08)
          const gs = 6.5 + p.depth * 4.5
          // Soft drop shadow
          ctx.fillStyle = night > 0.5 ? `rgba(4, 16, 20, ${alpha * 0.30})` : `rgba(28, 72, 82, ${alpha * 0.14})`
          ctx.beginPath()
          ctx.moveTo(-gs, 3); ctx.lineTo(0, -gs * 0.24 + 3); ctx.lineTo(gs, 3 - gs * wingFlap); ctx.lineTo(0, gs * 0.12 + 3)
          ctx.closePath(); ctx.fill()
          // Upper wing facet (sunlit paper)
          ctx.fillStyle = night > 0.5 ? `rgba(218, 238, 240, ${alpha * 0.68})` : `rgba(255, 253, 248, ${alpha * 0.85})`
          ctx.beginPath()
          ctx.moveTo(-gs, 0); ctx.lineTo(0, -gs * 0.28); ctx.lineTo(gs * 0.95, -gs * wingFlap); ctx.lineTo(0, 0)
          ctx.closePath(); ctx.fill()
          // Lower wing facet (sea-glass shaded crease)
          ctx.fillStyle = night > 0.5 ? `rgba(116, 178, 186, ${alpha * 0.62})` : `rgba(116, 172, 180, ${alpha * 0.55})`
          ctx.beginPath()
          ctx.moveTo(-gs * 0.85, 0.5); ctx.lineTo(0, 0); ctx.lineTo(gs * 0.8, gs * 0.22 - gs * wingFlap * 0.4); ctx.lineTo(-gs * 0.15, gs * 0.24)
          ctx.closePath(); ctx.fill()
        } else {
          // Folded diamond origami paper flake with two shaded facets & soft shadow
          ctx.rotate(p.angle)
          ctx.scale(1, scaleY)
          // Subtle cotton-paper shadow
          ctx.fillStyle = night > 0.5 ? `rgba(4, 14, 18, ${alpha * 0.25})` : `rgba(24, 66, 76, ${alpha * 0.10})`
          ctx.beginPath()
          ctx.moveTo(-s + 1.5, 2); ctx.lineTo(1.5, -s * 0.55 + 2); ctx.lineTo(s + 1.5, 2); ctx.lineTo(1.5, s * 0.55 + 2)
          ctx.closePath(); ctx.fill()
          // Bright top facet
          const lit = fold >= 0
          ctx.fillStyle = night > 0.5
            ? (lit ? `rgba(202, 232, 236, ${alpha * 0.56})` : `rgba(138, 194, 200, ${alpha * 0.46})`)
            : (lit ? `rgba(252, 249, 242, ${alpha * 0.78})` : `rgba(176, 212, 214, ${alpha * 0.54})`)
          ctx.beginPath()
          ctx.moveTo(-s, 0); ctx.lineTo(0, -s * 0.58); ctx.lineTo(s, 0)
          ctx.closePath(); ctx.fill()
          // Shaded bottom facet along fold crease
          ctx.fillStyle = night > 0.5
            ? (lit ? `rgba(98, 162, 172, ${alpha * 0.48})` : `rgba(182, 222, 226, ${alpha * 0.52})`)
            : (lit ? `rgba(68, 134, 144, ${alpha * 0.34})` : `rgba(232, 214, 186, ${alpha * 0.46})`)
          ctx.beginPath()
          ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.lineTo(0, s * 0.58)
          ctx.closePath(); ctx.fill()
        }
      } else if (preset === 'mh-sakura' && night < 0.5) {
        // Authentic notched pink cherry-blossom petals for Hinoa & Minoto
        ctx.rotate(p.angle)
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.tilt)))
        const s = p.size * 1.45
        ctx.beginPath()
        ctx.moveTo(0, -s * 0.45)
        ctx.bezierCurveTo(s * 0.85, -s * 0.95, s * 1.1, s * 0.45, 0, s * 0.85)
        ctx.bezierCurveTo(-s * 1.1, s * 0.45, -s * 0.85, -s * 0.95, 0, -s * 0.45)
        const grad = ctx.createLinearGradient(0, -s, 0, s)
        grad.addColorStop(0, `rgba(255, 232, 240, ${alpha * 0.92})`)
        grad.addColorStop(0.55, `rgba(252, 176, 198, ${alpha * 0.86})`)
        grad.addColorStop(1, `rgba(232, 118, 152, ${alpha * 0.72})`)
        ctx.fillStyle = grad
        ctx.fill()
      } else if (preset === 'grace-leaves' && p.kind < 0.46) {
        ctx.rotate(p.angle)
        ctx.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(p.tilt)))
        const s = p.size * 1.28
        ctx.beginPath()
        ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.65, s, 0); ctx.quadraticCurveTo(0, s * 0.65, -s, 0)
        const grad = ctx.createLinearGradient(-s, 0, s, 0)
        grad.addColorStop(0, `rgba(196, 146, 54, ${alpha})`)
        grad.addColorStop(0.55, `rgba(255, 220, 124, ${alpha})`)
        grad.addColorStop(1, `rgba(255, 244, 194, ${alpha * 0.85})`)
        ctx.fillStyle = grad
        ctx.fill()
        // Delicate glowing leaf midrib vein
        ctx.strokeStyle = `rgba(255, 248, 214, ${alpha * 0.62})`
        ctx.lineWidth = 0.65
        ctx.beginPath()
        ctx.moveTo(-s * 0.82, 0); ctx.lineTo(s * 0.82, 0)
        ctx.stroke()
      } else {
        ctx.globalCompositeOperation = 'lighter'
        const r = p.size * (preset === 'cinema-dust' ? 0.92 : 0.65)
        // Velocity-aligned incandescent spark tail on fast foreground embers/thunder/slash sparks
        if ((preset === 'embers' || preset === 'mh-crimson-slash' || preset === 'mh-golden-sparks' || preset === 'mh-thunder') && p.depth > 0.72 && p.kind > 0.45) {
          const tailRgb = preset === 'mh-thunder' ? '110, 232, 255'
            : preset === 'mh-golden-sparks' ? '255, 222, 92'
            : preset === 'mh-crimson-slash' ? '255, 76, 86'
            : '255, 166, 68'
          const tailGrad = ctx.createLinearGradient(0, 0, -vx * 9.5, -vy * 9.5)
          tailGrad.addColorStop(0, `rgba(255, 248, 232, ${alpha * 0.82})`)
          tailGrad.addColorStop(0.45, `rgba(${tailRgb}, ${alpha * 0.52})`)
          tailGrad.addColorStop(1, `rgba(${tailRgb}, 0)`)
          ctx.strokeStyle = tailGrad
          ctx.lineWidth = Math.max(1.0, r * 0.72)
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(0, 0)
          ctx.lineTo(-vx * 9.5, -vy * 9.5)
          ctx.stroke()
        }
        const radSize = r * 3.0
        let sprite: HTMLCanvasElement
        if (preset === 'embers') {
          sprite = this.getGlowSprite('embers', 'rgba(255, 246, 210, 1)', 0.32, 'rgba(255, 140, 44, 0.78)', 'rgba(210, 52, 16, 0)')
        } else if (preset === 'mh-crimson-slash') {
          sprite = this.getGlowSprite('mh-crimson-slash', 'rgba(255, 232, 230, 1)', 0.32, 'rgba(255, 62, 74, 0.82)', 'rgba(180, 18, 36, 0)')
        } else if (preset === 'mh-thunder') {
          sprite = this.getGlowSprite('mh-thunder', 'rgba(234, 252, 255, 1)', 0.34, 'rgba(88, 222, 255, 0.78)', 'rgba(32, 138, 224, 0)')
        } else if (preset === 'mh-golden-sparks') {
          sprite = this.getGlowSprite('mh-golden-sparks', 'rgba(255, 252, 232, 1)', 0.34, 'rgba(255, 214, 72, 0.82)', 'rgba(230, 146, 24, 0)')
        } else if (preset === 'mh-sakura') {
          // Night Qurio crimson-violet motes for Primordial Malzeno x Fiorayne
          const isViolet = p.kind > 0.52
          sprite = isViolet
            ? this.getGlowSprite('mh-sakura-v', 'rgba(255, 236, 248, 1)', 0.36, 'rgba(186, 128, 255, 0.72)', 'rgba(128, 34, 96, 0)')
            : this.getGlowSprite('mh-sakura-p', 'rgba(255, 236, 248, 1)', 0.36, 'rgba(255, 86, 132, 0.76)', 'rgba(128, 34, 96, 0)')
        } else if (preset === 'nokron-stars' || (preset === 'generative-flow' && night >= 0.5)) {
          sprite = this.getGlowSprite('nokron-stars', 'rgba(230, 244, 255, 1)', 0.35, 'rgba(130, 186, 255, 0.58)', 'rgba(84, 140, 224, 0)')
        } else if (preset === 'cinema-dust' && night >= 0.5) {
          const bucket = p.kind < 0.33 ? 'c1' : (p.kind < 0.66 ? 'c2' : 'c3')
          const hue = bucket === 'c1' ? '255, 152, 118' : (bucket === 'c2' ? '252, 220, 134' : '152, 226, 186')
          sprite = this.getGlowSprite(`cinema-${bucket}`, 'rgba(255, 248, 236, 0.82)', 0.4, `rgba(${hue}, 0.52)`, `rgba(${hue}, 0)`)
        } else {
          sprite = this.getGlowSprite('default-gold', 'rgba(255, 249, 220, 0.88)', 0.38, 'rgba(246, 205, 108, 0.55)', 'rgba(218, 162, 58, 0)')
        }
        ctx.globalAlpha = alpha
        ctx.drawImage(sprite, -radSize, -radSize, radSize * 2, radSize * 2)
      }
      ctx.restore()
    }

    if (preset !== 'cinema-dust' && !(preset === 'paper-petals' && night < 0.5) && this.trail.length > 1) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1], b = this.trail[i]
        if (b.life <= 0) continue
        let rgb = night > 0.5 ? '170, 212, 255' : '255, 226, 145'
        if (preset === 'embers') rgb = '255, 164, 84'
        else if (preset === 'mh-crimson-slash') rgb = '255, 76, 86'
        else if (preset === 'mh-thunder') rgb = '106, 228, 255'
        else if (preset === 'mh-golden-sparks') rgb = '255, 220, 96'
        else if (preset === 'mh-sakura') rgb = night > 0.5 ? '218, 132, 255' : '255, 182, 204'
        else if (preset === 'nokron-stars') rgb = '164, 210, 255'
        else if (preset === 'paper-petals') rgb = '156, 214, 220'
        ctx.strokeStyle = `rgba(${rgb}, ${b.life * 0.28})`
        ctx.lineWidth = b.life * 2.0
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      }
      ctx.restore()
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt * 2.5
      if (this.trail[i].life <= 0) this.trail.splice(i, 1)
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]
      b.x += b.vx; b.y += b.vy; b.vx *= 0.96; b.vy = b.vy * 0.96 - 0.02; b.life -= b.decay
      if (b.life <= 0) { this.bursts.splice(i, 1); continue }
      ctx.save()
      ctx.globalCompositeOperation = preset === 'paper-petals' && night < 0.5 ? 'source-over' : 'lighter'
      const rgb = preset === 'embers' ? '255, 142, 52'
        : preset === 'mh-crimson-slash' ? '255, 66, 78'
        : preset === 'mh-thunder' ? '96, 224, 255'
        : preset === 'mh-golden-sparks' ? '255, 214, 82'
        : preset === 'paper-petals' ? '92, 168, 178'
        : preset === 'nokron-stars' || night > 0.5 ? '130, 190, 255' : '246, 204, 108'
      const bAlpha = b.life * (preset === 'paper-petals' && night < 0.5 ? 0.55 : 1)
      const bSprite = this.getGlowSprite(`burst-${rgb}`, 'rgba(255, 250, 232, 1)', 0.5, `rgba(${rgb}, 0.5)`, `rgba(${rgb}, 0)`)
      const bRad = b.size * 3
      ctx.globalAlpha = bAlpha
      ctx.drawImage(bSprite, b.x - bRad, b.y - bRad, bRad * 2, bRad * 2)
      ctx.restore()
    }
  }

  private tick(ts: number) {
    if (this.destroyed) return
    const calmSoftware = this.software
      && Math.hypot(this.velX, this.velY) < 0.05
      && Math.hypot(this.mouseX - this.smoothX, this.mouseY - this.smoothY) < 0.005
      && (this.time - this.pulseTime) >= 2.2
      && this.texMix === 0
      && Math.abs(this.nightMix - this.targetNight) < 0.005
    if (calmSoftware && this.lastDrawTs > 0 && (ts - this.lastDrawTs) < 31) {
      this.rafId = requestAnimationFrame(nextTs => this.tick(nextTs))
      return
    }
    this.lastDrawTs = ts
    const dt = Math.min((ts - this.lastTs) / 1000, 0.05)
    this.lastTs = ts
    this.time += dt

    const prevX = this.smoothX, prevY = this.smoothY
    const ease = Math.min(1, dt * 5.2)
    this.smoothX += (this.mouseX - this.smoothX) * ease
    this.smoothY += (this.mouseY - this.smoothY) * ease
    this.velX = (this.smoothX - prevX) / Math.max(dt, 0.008)
    this.velY = (this.smoothY - prevY) / Math.max(dt, 0.008)

    this.nightMix += (this.targetNight - this.nightMix) * Math.min(1, dt * 4.2)
    this.menuHover += (this.targetMenuHover - this.menuHover) * Math.min(1, dt * 6.0)

    if (this.activeSculpture && this.sculptureRenderer) {
      this.sculptureRenderer.render(dt, this.time, this.width, this.height, this.dpr, this.smoothX, this.smoothY, this.reducedMotion, this.menuFocus, this.software)
      this.renderParticles(dt)
      this.rafId = requestAnimationFrame(nextTs => this.tick(nextTs))
      return
    }

    if (this.texMix > 0 && this.texMix < 1) {
      this.texMix = Math.min(1, this.texMix + dt * 2.4)
      if (this.texMix >= 1 && this.currentImageUrl) {
        const current = this.imageCache.get(this.currentImageUrl)
        if (current) {
          this.uploadTexture(this.texA, current, this.pixelated)
          this.texResA = this.texResB
        }
        this.texMix = 0
      }
    }

    if (this.videoEl && this.videoReady && this.videoEl.readyState >= 2) {
      this.uploadTexture(this.texA, this.videoEl, false)
      this.texResA = [this.videoEl.videoWidth || 1920, this.videoEl.videoHeight || 1080]
      this.texMix = 0
    }

    const gl = this.gl
    if (gl && this.program && this.quadBuf) {
      gl.useProgram(this.program)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
      gl.enableVertexAttribArray(this.aPosLoc)
      gl.vertexAttribPointer(this.aPosLoc, 2, gl.FLOAT, false, 0, 0)

      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.texA)
      gl.uniform1i(this.locs.uTexA, 0)

      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, this.texB)
      gl.uniform1i(this.locs.uTexB, 1)

      gl.uniform1f(this.locs.uTexMix, this.texMix)
      gl.uniform2f(this.locs.uRes, this.glCanvas.width, this.glCanvas.height)
      gl.uniform2f(this.locs.uTexResA, this.texResA[0], this.texResA[1])
      gl.uniform2f(this.locs.uTexResB, this.texResB[0], this.texResB[1])
      gl.uniform1f(this.locs.uTime, this.time)
      gl.uniform1f(this.locs.uNight, this.nightMix)
      gl.uniform1i(this.locs.uWorld, this.worldIndex)
      gl.uniform2f(this.locs.uMouse, this.smoothX, this.smoothY)
      gl.uniform2f(this.locs.uVel, this.velX, this.velY)
      gl.uniform1f(this.locs.uHover, this.menuHover)
      gl.uniform2f(this.locs.uLightOrigin, this.lightOrigin[0], this.lightOrigin[1])
      gl.uniform2f(this.locs.uFocal, this.focal[0], this.focal[1])
      gl.uniform2f(this.locs.uPulsePos, this.pulseX, 1.0 - this.pulseY)
      gl.uniform1f(this.locs.uPulseAge, this.time - this.pulseTime)
      gl.uniform1f(this.locs.uReduced, this.reducedMotion ? 1.0 : 0.0)

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    this.renderParticles(dt)
    this.rafId = requestAnimationFrame(nextTs => this.tick(nextTs))
  }

  public setPaused(paused: boolean) {
    if (this.paused === paused) return
    this.paused = paused
    if (paused) {
      cancelAnimationFrame(this.rafId)
      this.rafId = 0
    } else if (!this.destroyed && !document.hidden && !this.rafId) {
      this.lastTs = performance.now()
      this.rafId = requestAnimationFrame(ts => this.tick(ts))
    }
  }

  public destroy() {
    this.destroyed = true
    cancelAnimationFrame(this.rafId)
    this.glowSprites.clear()
    this.teardownVideo()
    this.sculptureRenderer?.destroy()
    window.removeEventListener('resize', this.onResizeBound)
    document.removeEventListener('visibilitychange', this.onVisibilityBound)
    if (this.gl) {
      if (this.quadBuf) this.gl.deleteBuffer(this.quadBuf)
      if (this.texA) this.gl.deleteTexture(this.texA)
      if (this.texB) this.gl.deleteTexture(this.texB)
      if (this.program) this.gl.deleteProgram(this.program)
    }
  }
}

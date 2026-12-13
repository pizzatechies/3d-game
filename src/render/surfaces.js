// Procedural surface detail for the vertex-coloured models: siding, brick,
// shingles, window panes, lawn, paving... Drawn in the fragment shader from
// object-space position (or the window's own uv), so it costs no textures.
// Patterns fade to their average colour once they get finer than a pixel.
// Surface numbers must match SURF in kit.js.

export const SURF_VERTEX_DECL = `
attribute float surf;
attribute vec2 wuv;
varying float vSurf;
varying vec2 vWuv;`;

export const SURF_VERTEX_MAIN = `
vSurf = surf;
vWuv = wuv;`;

export const SURF_FRAGMENT_DECL = `
varying float vSurf;
varying vec2 vWuv;
float sHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 1 when the pattern is comfortably bigger than a pixel, 0 when it would shimmer
float detailFade(float px) { return clamp(1.6 - px * 2.4, 0.0, 1.0); }
// thin line at every integer of c, half-width hw (in periods), px = pixel size in periods
float gridLine(float c, float hw, float px) {
  float d = abs(fract(c + 0.5) - 0.5);
  float m = 1.0 - smoothstep(hw - px * 0.5, hw + px * 0.5, d);
  return mix(2.0 * hw, m, detailFade(px));
}
float surfPane = 1.0;
vec3 applySurface(vec3 col, float s, vec3 p, vec3 n, vec3 fw, vec2 uv, vec2 fuv) {
  bool sideX = abs(n.x) > abs(n.z);
  bool isFlat = abs(n.y) > 0.75;
  float along = sideX ? p.z : p.x;
  float fa = sideX ? fw.z : fw.x;
  vec2 q = isFlat ? p.xz : vec2(along, p.y);
  vec2 fq = isFlat ? fw.xz : vec2(fa, fw.y);
  float fqm = max(fq.x, fq.y);
  if (s < 1.5) { // lap siding: a shadow line under every board
    float c = p.y / 0.0105, px = fw.y / 0.0105;
    float f = fract(c);
    float sh = mix(0.74, 1.04, smoothstep(0.0, 0.18 + px, f));
    col *= mix(0.97, sh, detailFade(px));
  } else if (s < 2.5) { // brick, running bond
    float row = p.y / 0.0075, rI = floor(row);
    float cc = along / 0.016 + 0.5 * mod(rI, 2.0), cI = floor(cc);
    float pr = fw.y / 0.0075, pc = fa / 0.016;
    float h = sHash(vec2(rI, cI + 0.5 * floor(p.y * 3.0)));
    float m = max(gridLine(row, 0.1, pr), gridLine(cc, 0.05, pc));
    vec3 brick = col * (0.82 + 0.34 * h) * vec3(1.0, 0.97 - 0.06 * h, 0.95);
    vec3 mortar = vec3(0.74, 0.71, 0.66);
    col = mix(mix(col, mortar, 0.18), mix(brick, mortar, m), detailFade(max(pr, pc)));
  } else if (s < 3.5) { // asphalt shingles: courses with a shadow edge and random tabs
    float row = p.y / 0.0085, rI = floor(row);
    float tab = along / 0.02 + 0.5 * mod(rI, 2.0), tI = floor(tab);
    float pr = fw.y / 0.0085;
    float h = sHash(vec2(rI * 1.7, tI));
    float f = fract(row);
    float sh = mix(0.68, 1.0, smoothstep(0.0, 0.25 + pr, f)) * (0.86 + 0.28 * h);
    float grit = 0.9 + 0.2 * sHash(floor(q * 500.0));
    col *= mix(0.9, sh * mix(1.0, grit, detailFade(fqm * 500.0)), detailFade(max(pr, fa / 0.02)));
  } else if (s < 4.5 || (s > 15.5 && s < 17.5)) { // window glass with frame and glazing bars
    float fx = fuv.x, fy = fuv.y;
    float inX = smoothstep(0.08 - fx, 0.08 + fx, uv.x) * smoothstep(0.08 - fx, 0.08 + fx, 1.0 - uv.x);
    float inY = smoothstep(0.07 - fy, 0.07 + fy, uv.y) * smoothstep(0.07 - fy, 0.07 + fy, 1.0 - uv.y);
    float bar = 1.0 - inX * inY;
    if (s > 15.5 && s < 16.5) { // colonial: 3 x 4 small panes
      bar = max(bar, max(gridLine(uv.x * 3.0, 0.035, fx * 3.0), gridLine(uv.y * 4.0, 0.03, fy * 4.0)));
    } else if (s > 16.5) { // craftsman: upper sash split into three
      float upper = step(0.55, uv.y);
      bar = max(bar, max(gridLine(uv.y * 2.0, 0.035, fy * 2.0) * step(0.3, uv.y) * step(uv.y, 0.7), upper * gridLine(uv.x * 3.0, 0.035, fx * 3.0)));
    } else { // modern: one mullion
      bar = max(bar, gridLine(uv.x * 2.0, 0.018, fx * 2.0));
    }
    float sky = 0.18 + 0.5 * uv.y;
    float streak = 1.0 - smoothstep(0.0, 0.12, abs(fract(uv.x * 0.9 - uv.y * 0.55 + 0.25) - 0.5) - 0.08);
    vec3 glass = mix(col, vec3(0.78, 0.86, 0.93), clamp(sky * 0.55 + streak * 0.18, 0.0, 1.0));
    surfPane = 1.0 - bar;
    col = mix(glass, vec3(0.93, 0.92, 0.89), bar);
  } else if (s < 5.5) { // lawn: mowing stripes and clumps
    float stripe = step(0.5, fract(p.x / 0.085 + 0.25));
    float n1 = vNoise(p.xz * 42.0), n2 = vNoise(p.xz * 190.0 + 7.0);
    col *= (0.95 + 0.08 * stripe * detailFade(fw.x / 0.085)) * (0.88 + 0.22 * n1) * mix(1.0, 0.86 + 0.28 * n2, detailFade(fqm * 190.0));
  } else if (s < 6.5) { // concrete with saw-cut joints
    float j = max(gridLine(q.x / 0.09, 0.025, fq.x / 0.09), gridLine(q.y / 0.09, 0.025, fq.y / 0.09));
    float n1 = vNoise(q * 70.0);
    col *= (1.0 - 0.28 * j) * (0.93 + 0.12 * n1);
  } else if (s < 7.5) { // asphalt / gravel: speckle and stains
    float sp = sHash(floor(q * 420.0));
    float st = vNoise(q * 18.0);
    col *= (0.86 + 0.24 * st) * mix(1.0, 0.8 + 0.4 * sp, detailFade(fqm * 420.0));
  } else if (s < 8.5) { // wood boards (decks run along x, fences stand up)
    float c = isFlat ? p.z / 0.0075 : along / 0.009;
    float px = isFlat ? fw.z / 0.0075 : fa / 0.009;
    float h = sHash(vec2(floor(c), 3.0));
    float grain = vNoise(vec2(isFlat ? p.x * 90.0 : p.y * 90.0, c * 3.0));
    col *= (1.0 - 0.3 * gridLine(c, 0.06, px)) * mix(1.0, (0.88 + 0.22 * h) * (0.94 + 0.12 * grain), detailFade(px));
  } else if (s < 9.5) { // stucco: soft trowel noise
    float n1 = vNoise(q * 95.0), n2 = vNoise(q * 23.0);
    col *= mix(1.0, 0.95 + 0.07 * n1, detailFade(fqm * 95.0)) * (0.97 + 0.06 * n2);
  } else if (s < 10.5) { // fieldstone courses
    float row = q.y / 0.011, rI = floor(row);
    float cc = q.x / 0.019 + sHash(vec2(rI, 1.0)), cI = floor(cc);
    float pr = fq.y / 0.011, pc = fq.x / 0.019;
    float h = sHash(vec2(rI, cI));
    float m = max(gridLine(row, 0.09, pr), gridLine(cc, 0.06, pc));
    vec3 stone = col * (0.72 + 0.5 * h) * mix(vec3(1.0), vec3(1.06, 1.0, 0.9), sHash(vec2(cI, rI + 9.0)));
    col = mix(col, mix(stone, col * 0.55, m), detailFade(max(pr, pc)));
  } else if (s < 11.5) { // sectional garage door
    float g = max(gridLine(uv.y * 4.0, 0.035, fuv.y * 4.0), gridLine(uv.x * 4.0, 0.02, fuv.x * 4.0) * 0.5);
    col *= 1.0 - 0.3 * g;
  } else if (s < 12.5) { // clay barrel tiles
    float t = along / 0.012, row = p.y / 0.016;
    float h = sHash(vec2(floor(t), floor(row)));
    float wave = 0.5 + 0.5 * cos(6.2832 * t);
    float d = detailFade(fa / 0.012);
    col *= mix(0.95, (0.72 + 0.34 * wave) * (0.9 + 0.2 * h), d) * (1.0 - 0.25 * gridLine(row, 0.06, fw.y / 0.016));
  } else if (s < 13.5) { // foliage: leafy clumps
    float n1 = vNoise(p.xy * 60.0 + p.z * 37.0), n2 = vNoise(p.zy * 150.0 - p.x * 53.0);
    float k = 0.66 + 0.5 * n1;
    k *= mix(1.0, 0.8 + 0.4 * n2, detailFade(max(fw.x, fw.y) * 150.0));
    col = col * k * mix(vec3(1.0), vec3(1.1, 1.08, 0.82), n1 * 0.6);
  } else if (s < 14.5) { // board and batten
    float c = along / 0.014;
    float b = gridLine(c, 0.1, fa / 0.014);
    col *= (1.0 + 0.06 * b) * (1.0 - 0.22 * gridLine(c + 0.11, 0.025, fa / 0.014));
  } else if (s < 15.5) { // standing-seam metal
    float c = along / 0.018;
    col *= (1.0 + 0.18 * gridLine(c, 0.04, fa / 0.018)) * (1.0 - 0.15 * gridLine(c + 0.06, 0.03, fa / 0.018));
  } else if (s < 18.5) { // panelled front door
    vec2 c = vec2(uv.x * 2.0, uv.y * 3.0 + 0.1);
    float e = max(gridLine(c.x, 0.08, fuv.x * 2.0), gridLine(c.y, 0.08, fuv.y * 3.0));
    float knob = 1.0 - smoothstep(0.04, 0.06, length((uv - vec2(0.82, 0.48)) * vec2(1.0, 2.2)));
    col = mix(col * (1.0 - 0.28 * e), vec3(0.85, 0.72, 0.38), knob);
  } else if (s < 19.5) { // pool water
    float n1 = vNoise(p.xz * 55.0), n2 = vNoise(p.xz * 55.0 + vec2(3.7, 1.3));
    float c = pow(1.0 - abs(n1 - n2), 6.0);
    col = mix(col, vec3(0.86, 0.97, 1.0), c * 0.55 * detailFade(fqm * 55.0));
  } else if (s < 20.5) { // mulch beds
    col *= 0.75 + 0.5 * mix(0.5, sHash(floor(q * 300.0)), detailFade(fqm * 300.0)) * (0.7 + 0.6 * vNoise(q * 40.0));
  } else { // brick pavers, herringbone-ish
    float row = q.y / 0.012, rI = floor(row);
    float cc = q.x / 0.024 + 0.5 * mod(rI, 2.0);
    float h = sHash(vec2(rI, floor(cc)));
    float m = max(gridLine(row, 0.06, fq.y / 0.012), gridLine(cc, 0.04, fq.x / 0.024));
    col *= (1.0 - 0.35 * m) * mix(1.0, 0.88 + 0.24 * h, detailFade(max(fq.x / 0.024, fq.y / 0.012)));
  }
  // contact shadow where walls meet the ground
  if (!isFlat && (s < 2.5 || (s > 8.5 && s < 10.5) || (s > 13.5 && s < 14.5))) col *= mix(0.68, 1.0, smoothstep(0.015, 0.07, p.y));
  return col;
}`;

// Runs after the vertex colour has been applied to diffuseColor.
export const SURF_FRAGMENT_MAIN = `
{
  vec3 sFw = fwidth(vObjPos);
  vec2 sFuv = fwidth(vWuv);
  if (vSurf > 0.5) diffuseColor.rgb = applySurface(diffuseColor.rgb, vSurf, vObjPos, normalize(vObjN), sFw, vWuv, sFuv);
}`;

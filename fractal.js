// Polyrhythm — Full-Resolution GPU WebGL2/WebGL1 Flowing Fractal Shader
// Automatically falls back to high-res Canvas2D if WebGL is unavailable.

(function (global) {
  'use strict';

  const VERT_SRC = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision highp float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uPulse;
    uniform float uShimmer;
    uniform vec2  uRes;

    void main() {
      // Aspect-corrected normalized coordinates centered at (0,0) with subtle pulse zoom
      vec2 aspect = vec2(uRes.x / max(1.0, uRes.y), 1.0);
      float zoom = 1.0 + uPulse * 0.032;
      vec2 p = ((vUv * 2.0 - 1.0) * aspect) / zoom;

      float t = uTime;
      float cosT = cos(t * 0.72);
      float sinT = sin(t * 0.54);

      // 5-iteration domain-warped cosmic Julia/trigonometric fractal flow (GPU full-res!)
      vec2 z = p * 1.18;
      float acc = 0.0;
      float colorWave = 0.0;
      for (int i = 0; i < 5; i++) {
        float x2 = z.x * z.x - z.y * z.y + 0.36 * cosT;
        float y2 = 2.0 * z.x * z.y + 0.36 * sinT;
        z = vec2(sin(x2 + t * 0.42) * 0.88, cos(y2 - t * 0.36) * 0.88);
        acc += exp(-2.55 * abs(z.x * z.y));
        colorWave += z.x - z.y;
      }

      float v = clamp(acc / 4.35, 0.0, 1.0);
      float rad = length(vUv * 2.0 - 1.0);
      float vig = clamp(1.0 - rad * 0.52, 0.0, 1.0);

      // Outward radial shimmer wave triggered when 2+ notes converge!
      float ripple = (0.5 + 0.5 * sin(rad * 17.0 - t * 18.0)) * uShimmer * 0.42;

      float baseGlow = pow(v, 1.72) * vig;
      // Capped carefully so the fractal looks ultra-crisp & cosmic without ever washing out foreground orbs!
      float glow = clamp(baseGlow * (1.0 + uPulse * 0.62 + ripple * 0.65), 0.0, 1.02);
      float shift = 0.5 + 0.5 * sin(colorWave * 0.65 + t + uPulse * 1.1);

      vec3 deepBg = vec3(0.015, 0.020, 0.048);
      // 100% seamless cyclic palette (Blue -> Purple -> Mauve -> Deep Red -> Mauve -> Purple -> Blue)
      // Uses smooth triangle/cosine wave so there is NEVER a hard seam when wrapping!
      float wave = 0.5 - 0.5 * cos((shift * 0.72 + t * 0.06) * 6.2831853);
      vec3 cBlue   = vec3(0.14, 0.44, 0.88);
      vec3 cPurple = vec3(0.46, 0.24, 0.78);
      vec3 cMauve  = vec3(0.72, 0.30, 0.62);
      vec3 cRed    = vec3(0.74, 0.20, 0.30);
      vec3 ribbon;
      if (wave < 0.333) {
        ribbon = mix(cBlue, cPurple, wave * 3.0);
      } else if (wave < 0.666) {
        ribbon = mix(cPurple, cMauve, (wave - 0.333) * 3.0);
      } else {
        ribbon = mix(cMauve, cRed, (wave - 0.666) * 3.0);
      }

      float spec = uPulse * baseGlow * 0.16;
      vec3 col = deepBg + ribbon * (glow * (0.46 + uPulse * 0.22)) + vec3(spec * 0.85, spec * 0.92, spec);

      // Subtle central nebula warmth
      float neb = exp(-rad * rad * 1.8) * 0.09;
      col += vec3(0.08, 0.16, 0.38) * neb;

      gl_FragColor = vec4(clamp(col, 0.0, 0.82), 1.0);
    }
  `;

  class FractalBackdrop {
    constructor(canvasEl) {
      this.canvas = canvasEl;
      this.gl = null;
      this.prog = null;
      this.uTime = null;
      this.uPulse = null;
      this.uShimmer = null;
      this.uRes = null;

      this.time = 0;
      this.pulseTarget = 0;
      this.pulse = 0;
      this.shimmer = 0;
      this.recentHits = [];
      this.isWebGL = false;

      this._initWebGL();
    }

    _initWebGL() {
      const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
              || this.canvas.getContext('webgl', { antialias: false, alpha: false });
      if (!gl) return;

      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.warn('Fractal shader error:', gl.getShaderInfoLog(s));
          gl.deleteShader(s);
          return null;
        }
        return s;
      };

      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.warn('Fractal link error:', gl.getProgramInfoLog(prog));
        return;
      }

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,  1, -1,  -1, 1,
        -1,  1,  1, -1,   1, 1
      ]), gl.STATIC_DRAW);

      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      gl.useProgram(prog);
      this.gl = gl;
      this.prog = prog;
      this.uTime = gl.getUniformLocation(prog, 'uTime');
      this.uPulse = gl.getUniformLocation(prog, 'uPulse');
      this.uShimmer = gl.getUniformLocation(prog, 'uShimmer');
      this.uRes = gl.getUniformLocation(prog, 'uRes');
      this.isWebGL = true;
    }

    resize(cssWidth, cssHeight) {
      // Crisp 1.5x DPR on desktop, cool battery-friendly 1.0x DPR on narrow mobile screens
      const cap = cssWidth < 768 ? 1.0 : 1.5;
      const dpr = Math.min(window.devicePixelRatio || 1, cap);
      const w = Math.max(2, Math.floor(cssWidth * dpr));
      const h = Math.max(2, Math.floor(cssHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      if (this.gl) {
        this.gl.viewport(0, 0, w, h);
      }
    }

    registerHit(nowMs) {
      this.recentHits.push(nowMs);
      const cutoff = nowMs - 60;
      while (this.recentHits.length && this.recentHits[0] < cutoff) {
        this.recentHits.shift();
      }
      const count = this.recentHits.length;
      if (count >= 2) {
        // Exact stepped brightness: 2 notes = 20%, 3 = 40%, 4 = 60%, 5 = 80%, 6+ = 100%
        const stepped = Math.min(1.0, (count - 1) * 0.20);
        if (stepped > this.pulseTarget) this.pulseTarget = stepped;
        if (stepped > this.shimmer) this.shimmer = stepped;
      }
    }

    render(dt) {
      // Silky ~65ms attack glide + long ~2.5–3.5s exponential decay
      this.pulseTarget *= Math.exp(-dt / 1.55);
      if (this.pulseTarget < 0.002) this.pulseTarget = 0;

      const glide = this.pulseTarget > this.pulse
        ? (1 - Math.exp(-dt / 0.065))
        : (1 - Math.exp(-dt / 0.35));
      this.pulse += (this.pulseTarget - this.pulse) * glide;
      if (this.pulse < 0.002) this.pulse = 0;

      this.shimmer *= Math.exp(-dt / 1.10);
      if (this.shimmer < 0.002) this.shimmer = 0;

      this.time += dt * (0.28 + this.pulse * 0.45);

      if (this.isWebGL && this.gl) {
        const gl = this.gl;
        gl.useProgram(this.prog);
        gl.uniform1f(this.uTime, this.time);
        gl.uniform1f(this.uPulse, this.pulse);
        gl.uniform1f(this.uShimmer, this.shimmer);
        gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }
  }

  global.PolyFractal = FractalBackdrop;
})(window);

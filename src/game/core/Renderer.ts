import { M4, V3, identity, lookAt, mul, ortho, norm } from './math';
import { Geo, STRIDE } from './geometry';

export interface Mesh { vao: WebGLVertexArrayObject; buf: WebGLBuffer; count: number }
export interface DrawItem {
  mesh: Mesh;
  model?: M4;
  tint?: V3;
  glow?: number;
  alpha?: number;
  additive?: boolean;
  castShadow?: boolean;
  /** Instanced draw: 16 floats per instance. */
  instances?: { data: Float32Array; count: number };
}
export interface Frame {
  view: M4; proj: M4; viewProj: M4; eye: V3;
  world: DrawItem[];
  viewModel: DrawItem[];
  viewModelViewProj: M4;
}

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor; layout(location=3) in vec4 aMat;
layout(location=4) in mat4 aInstance;
uniform mat4 uViewProj, uModel, uLightVP; uniform bool uInstanced;
out vec3 vWorld, vNormal, vColor, vLocal; out vec4 vMat, vShadow;
void main(){
  mat4 m = uInstanced ? aInstance : uModel;
  vec4 w = m * vec4(aPos,1.0);
  vWorld = w.xyz; vNormal = mat3(m) * aNormal; vColor = aColor; vMat = aMat; vLocal = aPos;
  vShadow = uLightVP * w;
  gl_Position = uViewProj * w;
}`;

const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vWorld, vNormal, vColor, vLocal; in vec4 vMat, vShadow;
uniform vec3 uEye, uSunDir, uTint; uniform float uGlow, uAlpha, uShadowOn, uShadowTexel;
uniform bool uUseTint, uAO, uViewModel;
uniform sampler2DShadow uShadow;
out vec4 frag;

float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float gridLine(float c, float size, float w){ float d = abs(fract(c/size+0.5)-0.5)*size; return 1.0-smoothstep(w, w+fwidth(c)*1.2, d); }

// Procedural "environment map": dark hall with bright ceiling strips.
vec3 envColor(vec3 r, float rough){
  vec3 c = mix(vec3(0.07,0.08,0.095), vec3(0.34,0.37,0.42), smoothstep(-0.4,0.8,r.y));
  float strip = smoothstep(0.75-rough*0.4, 0.95, sin(r.x*9.0)*0.5+0.5) * smoothstep(0.35,0.75,r.y);
  c += vec3(1.3,1.35,1.45)*strip*(1.0-rough);
  c += vec3(0.25,0.55,0.75)*smoothstep(0.9,1.0,-r.z)*(1.0-smoothstep(0.0,0.35,abs(r.y)))*(1.0-rough);
  return c;
}

float shadow(vec3 n){
  if(uShadowOn < 0.5) return 1.0;
  vec3 p = vShadow.xyz/vShadow.w*0.5+0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0) return 1.0;
  float bias = max(0.0022*(1.0-dot(n,uSunDir)),0.0007);
  float s = 0.0;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++)
    s += texture(uShadow, vec3(p.xy+vec2(x,y)*uShadowTexel, p.z-bias));
  return s/9.0;
}

vec3 brdf(vec3 n, vec3 v, vec3 l, vec3 albedo, float rough, float metal){
  float nl = max(dot(n,l),0.0); if(nl<=0.0) return vec3(0);
  vec3 h = normalize(l+v); float a = rough*rough, a2 = a*a;
  float nh = max(dot(n,h),0.0), nv = max(dot(n,v),0.001), vh = max(dot(v,h),0.0);
  float d = nh*nh*(a2-1.0)+1.0; float D = a2/(3.14159*d*d+1e-5);
  float k = (rough+1.0)*(rough+1.0)/8.0; float G = nl/(nl*(1.0-k)+k) * nv/(nv*(1.0-k)+k);
  vec3 F0 = mix(vec3(0.04), albedo, metal); vec3 F = F0 + (1.0-F0)*pow(1.0-vh,5.0);
  vec3 spec = D*G*F/(4.0*nl*nv+1e-4);
  return (albedo*(1.0-metal)*(1.0-F) + min(spec,vec3(8.0))*3.14159)*nl;
}

void main(){
  vec3 n = normalize(vNormal); vec3 v = normalize(uEye - vWorld);
  vec3 albedo = uUseTint ? uTint : vColor;
  float rough = clamp(vMat.x,0.08,1.0), metal = vMat.y, emissive = vMat.z + uGlow;
  int pat = int(vMat.w+0.5);
  if(pat==1){ // rubber floor tiles with lane markings
    float g = noise(vWorld*38.0)*0.6 + noise(vWorld*3.0)*0.4; albedo *= 0.82+g*0.36;
    float seam = max(gridLine(vWorld.x,2.0,0.012), gridLine(vWorld.z,2.0,0.012)); albedo *= 1.0-seam*0.55;
    rough = 0.38 + noise(vWorld*1.7)*0.3;
    float lane = (1.0-smoothstep(0.05,0.07,abs(abs(vWorld.x)-7.0)));
    albedo = mix(albedo, vec3(0.05,0.55,0.75), lane*0.8);
    float line = 1.0-smoothstep(0.06,0.08,abs(vWorld.z+0.6)); albedo = mix(albedo, vec3(0.85,0.5,0.08), line*step(abs(vWorld.x),7.0)*0.85);
  } else if(pat==2){ // acoustic wall panels
    float along = abs(n.x)>0.5 ? vWorld.z : vWorld.x;
    float seam = max(gridLine(along,2.4,0.018), gridLine(vWorld.y-0.2,1.6,0.018));
    albedo *= (0.9+noise(vWorld*22.0)*0.2)*(1.0-seam*0.5);
    albedo *= 0.93+0.14*hash(vec3(floor(along/2.4+0.5), floor((vWorld.y-0.2)/1.6+0.5), 2.0));
  } else if(pat==3){ float c = noise(vLocal*28.0)+0.5*noise(vLocal*61.0);
    albedo = c>0.95 ? albedo*1.5 : (c>0.7 ? albedo : albedo*0.45);
  } else if(pat==4){ albedo *= 0.8+0.4*noise(vLocal*260.0); 
  } else if(pat==5){ float s = noise(vec3(vLocal.x*500.0, vLocal.y*500.0, vLocal.z*18.0)); albedo*=0.85+0.3*s; rough = clamp(rough+(s-0.5)*0.2,0.08,1.0);
  } else if(pat==6){ float g = noise(vec3(vLocal.x*120.0, vLocal.y*120.0, vLocal.z*9.0)); albedo *= 0.65+0.7*g;
  } else if(pat==7){ float c = mod(floor(vLocal.z*220.0)+floor((vLocal.y+vLocal.x)*220.0),2.0); albedo *= 0.7+0.6*c; }

  vec3 F0 = mix(vec3(0.04), albedo, metal);
  float ao = 1.0;
  if(uAO){ // analytic ambient occlusion where walls, floor and ceiling meet
    float wall = min(15.0-abs(vWorld.x), min(vWorld.z+30.0, 12.0-vWorld.z));
    if(abs(n.y)>0.5) ao *= mix(0.45,1.0,smoothstep(0.0,1.8,wall));
    else ao *= mix(0.45,1.0,smoothstep(0.0,1.4,vWorld.y)) * mix(0.7,1.0,smoothstep(0.0,1.2,8.0-vWorld.y));
  }
  float hemi = n.y*0.5+0.5;
  vec3 col = albedo*(1.0-metal*0.8)*mix(vec3(0.12,0.115,0.11), vec3(0.27,0.30,0.36), hemi)*ao;
  float sh = shadow(n);
  col += brdf(n,v,uSunDir,albedo,rough,metal)*vec3(0.55,0.57,0.62)*sh;
  for(int i=0;i<4;i++){
    vec3 lp = vec3(i<2?-7.0:7.0, 7.2, (i==0||i==2)? -16.0 : 1.0);
    vec3 d = lp - vWorld; float dist = length(d);
    col += brdf(n,v,d/dist,albedo,rough,metal)*vec3(1.0,0.95,0.88)*(17.0/(10.0+dist*dist))*ao;
  }
  vec3 r = reflect(-v,n);
  vec3 F = F0 + (max(vec3(1.0-rough),F0)-F0)*pow(1.0-max(dot(n,v),0.0),5.0);
  col += envColor(r,rough)*F*(1.0-rough*0.6)*ao;
  col += albedo*emissive;
  if(!uViewModel) col = mix(col, vec3(0.06,0.07,0.09), smoothstep(28.0,60.0,length(uEye-vWorld)));
  col = col*(2.51*col+0.03)/(col*(2.43*col+0.59)+0.14); // ACES filmic
  frag = vec4(pow(clamp(col,0.0,1.0), vec3(1.0/2.2))*(uAlpha), uAlpha);
}`;

const SHADOW_FS = `#version 300 es
precision mediump float; void main(){}`;

export class Renderer {
  private gl: WebGL2RenderingContext;
  private main: WebGLProgram;
  private depth: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private du: Record<string, WebGLUniformLocation | null> = {};
  private shadowTex: WebGLTexture | null = null;
  private shadowFbo: WebGLFramebuffer | null = null;
  private shadowSize = 0;
  private instanceBuf: WebGLBuffer;
  private meshes = new Set<Mesh>();
  private sun: V3 = norm([0.35, 1, 0.45]);
  private lightVP: M4;
  renderScale = 1;
  shadows = 2048;
  drawCalls = 0;

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.main = this.program(VS, FS);
    this.depth = this.program(VS, SHADOW_FS);
    for (const n of ['uViewProj', 'uModel', 'uLightVP', 'uInstanced', 'uEye', 'uSunDir', 'uTint', 'uGlow', 'uAlpha', 'uShadowOn', 'uShadowTexel', 'uUseTint', 'uAO', 'uViewModel', 'uShadow'])
      this.u[n] = gl.getUniformLocation(this.main, n);
    for (const n of ['uViewProj', 'uModel', 'uLightVP', 'uInstanced']) this.du[n] = gl.getUniformLocation(this.depth, n);
    this.instanceBuf = gl.createBuffer()!;
    this.lightVP = mul(ortho(-28, 28, -28, 28, 1, 80), lookAt([this.sun[0] * 40, this.sun[1] * 40, this.sun[2] * 40 - 9], [0, 0, -9], [0, 0, -1]));
  }

  private program(vs: string, fs: string) {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
    return p;
  }

  createMesh(geo: Geo): Mesh {
    const gl = this.gl, vao = gl.createVertexArray()!, buf = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.data), gl.STATIC_DRAW);
    const sizes = [3, 3, 3, 4];
    let off = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, off * 4);
      off += size;
    });
    gl.bindVertexArray(null);
    const mesh = { vao, buf, count: geo.count };
    this.meshes.add(mesh);
    return mesh;
  }

  deleteMesh(mesh: Mesh) {
    if (!this.meshes.delete(mesh)) return;
    this.gl.deleteVertexArray(mesh.vao);
    this.gl.deleteBuffer(mesh.buf);
  }

  private setShadowSize(size: number) {
    if (size === this.shadowSize) return;
    const gl = this.gl;
    gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo);
    this.shadowSize = size;
    const dim = Math.max(size, 1);
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, dim, dim);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.renderScale;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  private issue(item: DrawItem, u: Record<string, WebGLUniformLocation | null>) {
    const gl = this.gl;
    gl.bindVertexArray(item.mesh.vao);
    this.drawCalls++;
    if (item.instances) {
      if (!item.instances.count) return;
      gl.uniform1i(u.uInstanced, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuf);
      gl.bufferData(gl.ARRAY_BUFFER, item.instances.data.subarray(0, item.instances.count * 16), gl.DYNAMIC_DRAW);
      for (let i = 0; i < 4; i++) {
        gl.enableVertexAttribArray(4 + i);
        gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 64, i * 16);
        gl.vertexAttribDivisor(4 + i, 1);
      }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, item.mesh.count, item.instances.count);
    } else {
      gl.uniform1i(u.uInstanced, 0);
      gl.uniformMatrix4fv(u.uModel, false, item.model ?? identity());
      gl.drawArrays(gl.TRIANGLES, 0, item.mesh.count);
    }
  }

  render(f: Frame) {
    const gl = this.gl;
    this.resize();
    this.setShadowSize(this.shadows);
    this.drawCalls = 0;
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    if (this.shadows) {
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadows, this.shadows);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth);
      gl.uniformMatrix4fv(this.du.uViewProj, false, this.lightVP);
      gl.uniformMatrix4fv(this.du.uLightVP, false, this.lightVP);
      for (const it of f.world) if (it.castShadow) this.issue(it, this.du);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.03, 0.035, 0.045, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.main);
    const u = this.u;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(u.uShadow, 0);
    gl.uniform1f(u.uShadowOn, this.shadows ? 1 : 0);
    gl.uniform1f(u.uShadowTexel, 1 / Math.max(1, this.shadows));
    gl.uniform3fv(u.uEye, f.eye);
    gl.uniform3fv(u.uSunDir, this.sun);
    gl.uniformMatrix4fv(u.uLightVP, false, this.lightVP);

    const pass = (items: DrawItem[], vp: M4, viewModel: boolean) => {
      gl.uniformMatrix4fv(u.uViewProj, false, vp);
      gl.uniform1i(u.uViewModel, viewModel ? 1 : 0);
      const ordered = [...items.filter(i => !i.additive && i.alpha === undefined), ...items.filter(i => i.additive || i.alpha !== undefined)];
      for (const it of ordered) {
        const blend = it.additive || it.alpha !== undefined;
        if (blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, it.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
        else { gl.disable(gl.BLEND); gl.depthMask(true); }
        gl.uniform1i(u.uUseTint, it.tint ? 1 : 0);
        if (it.tint) gl.uniform3fv(u.uTint, it.tint);
        gl.uniform1f(u.uGlow, it.glow ?? 0);
        gl.uniform1f(u.uAlpha, it.alpha ?? 1);
        gl.uniform1i(u.uAO, !viewModel && !it.instances ? 1 : 0);
        this.issue(it, u);
      }
      gl.depthMask(true);
    };
    pass(f.world, f.viewProj, false);
    gl.clear(gl.DEPTH_BUFFER_BIT); // weapon never clips into walls
    pass(f.viewModel, f.viewModelViewProj, true);
    gl.bindVertexArray(null);
  }

  dispose() {
    for (const m of [...this.meshes]) this.deleteMesh(m);
    const gl = this.gl;
    gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo);
    gl.deleteBuffer(this.instanceBuf); gl.deleteProgram(this.main); gl.deleteProgram(this.depth);
  }
}

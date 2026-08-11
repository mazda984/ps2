import { vertexShaderSource, fragmentShaderSource } from './shaders.js';
import { CONFIG } from './Config.js';

export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.gl = canvas.getContext('webgl2');
        if (!this.gl) throw new Error('WebGL2 not supported');

        this.init();
        window.addEventListener('resize', () => this.resize());
        this.resize();
    }

    init() {
        const gl = this.gl;

        // Ensure a known clear state and avoid undefined framebuffer contents
        gl.clearColor(0.0, 0.0, 0.0, 1.0);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.STENCIL_TEST);

        const program = this.createProgram(gl, vertexShaderSource, fragmentShaderSource);
        this.program = program;

        this.positionLoc = gl.getAttribLocation(program, 'a_position');
        this.timeLoc = gl.getUniformLocation(program, 'u_time');
        this.resLoc = gl.getUniformLocation(program, 'u_resolution');
        this.clockLoc = gl.getUniformLocation(program, 'u_clock');
        this.introTimeLoc = gl.getUniformLocation(program, 'u_intro_time');
        this.menuEnterAnimLoc = gl.getUniformLocation(program, 'u_menu_enter_anim');
        this.browserTransitionLoc = gl.getUniformLocation(program, 'u_browser_transition');
        this.systemConfigTransitionLoc = gl.getUniformLocation(program, 'u_system_config_transition');
        this.displayModeLoc = gl.getUniformLocation(program, 'u_display_mode');
        this.towerTexLoc = gl.getUniformLocation(program, 'u_tower_texture');
        this.prevSceneLoc = gl.getUniformLocation(program, 'u_prev_scene');

        this.towerTexture = this.loadTexture(CONFIG.ASSETS.TEXTURES.TOWER);

        // Upscaling / Optimization setup
        this.renderScale = CONFIG.RENDER.SCALE; 
        this.initOffscreenBuffer();
        this.frameIndex = 0;
        this.initCompositeProgram();

        const positionBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);

        this.vao = gl.createVertexArray();
        gl.bindVertexArray(this.vao);
        gl.enableVertexAttribArray(this.positionLoc);
        gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0);
    }

    createProgram(gl, vsSource, fsSource) {
        const vs = this.compileShader(gl, gl.VERTEX_SHADER, vsSource);
        const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);

        // Robust link error checking so shader bugs fail loudly
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            const info = gl.getProgramInfoLog(prog) || 'Unknown WebGL program link error';
            console.error('WebGL Program Link Error:', info);
            gl.deleteProgram(prog);
            throw new Error(info);
        }

        return prog;
    }

    compileShader(gl, type, source) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);

        // Robust compile error checking
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            const info = gl.getShaderInfoLog(s) || 'Unknown WebGL shader compile error';
            console.error('WebGL Shader Compile Error:', info, '\nSource:\n', source);
            gl.deleteShader(s);
            throw new Error(info);
        }

        return s;
    }

    loadTexture(url) {
        const gl = this.gl;
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        
        // Fill with a single pixel while waiting for load
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

        const image = new Image();
        image.onload = () => {
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        };
        image.src = url;
        return texture;
    }

    initOffscreenBuffer() {
        const gl = this.gl;
        // Create two FBOs for simple ping-pong framebuffer feedback
        this.fbos = [];
        this.fboTextures = [];
        for (let i = 0; i < 2; i++) {
            const fbo = gl.createFramebuffer();
            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
            this.fbos.push(fbo);
            this.fboTextures.push(tex);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    initCompositeProgram() {
        const gl = this.gl;
        const vsSource = `#version 300 es
            in vec4 a_position;
            out vec2 v_uv;
            void main() {
                v_uv = a_position.xy * 0.5 + 0.5;
                gl_Position = a_position;
            }
        `;
        const fsSource = `#version 300 es
            precision highp float;
            uniform sampler2D u_scene;
            uniform float u_time;
            uniform vec2 u_resolution;
            in vec2 v_uv;
            out vec4 outColor;
            float random(vec2 st) {
                return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
            }
            void main() {
                vec3 col = texture(u_scene, v_uv).rgb;
                // High-res grain to hide upscaling artifacts
                float grain = (random(v_uv + u_time) - 0.5) * 0.025;
                col += grain;
                outColor = vec4(col, 1.0);
            }
        `;
        this.compositeProgram = this.createProgram(gl, vsSource, fsSource);
        this.compSceneLoc = gl.getUniformLocation(this.compositeProgram, 'u_scene');
        this.compTimeLoc = gl.getUniformLocation(this.compositeProgram, 'u_time');
        this.compResLoc = gl.getUniformLocation(this.compositeProgram, 'u_resolution');
    }

    resize() {
        const gl = this.gl;
        const w = window.innerWidth * window.devicePixelRatio;
        const h = window.innerHeight * window.devicePixelRatio;
        this.canvas.width = w;
        this.canvas.height = h;

        // Resize FBOs
        this.fboWidth = Math.floor(w * this.renderScale);
        this.fboHeight = Math.floor(h * this.renderScale);

        if (this.fboTextures && this.fboTextures.length === 2) {
            for (let i = 0; i < 2; i++) {
                gl.bindTexture(gl.TEXTURE_2D, this.fboTextures[i]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.fboWidth, this.fboHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
    }

    render(time, clockData, introTime, menuEnterAnim, browserTransition = 0, systemConfigTransition = 0, displayMode = 0) {
        const gl = this.gl;
        const tSeconds = time * 0.001;

        // Determine write/read indices for ping-pong feedback
        const writeIndex = this.frameIndex % 2;
        const prevIndex = 1 - writeIndex;

        // Pass 1: Render heavy scene to Low-Res FBO
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos[writeIndex]);
        gl.viewport(0, 0, this.fboWidth, this.fboHeight);
        gl.clear(gl.COLOR_BUFFER_BIT);
        
        gl.useProgram(this.program);
        gl.bindVertexArray(this.vao);
        
        gl.uniform1f(this.timeLoc, tSeconds);
        gl.uniform2f(this.resLoc, this.fboWidth, this.fboHeight);
        gl.uniform1f(this.introTimeLoc, introTime);
        gl.uniform1f(this.menuEnterAnimLoc, menuEnterAnim);
        gl.uniform1f(this.browserTransitionLoc, browserTransition);
        gl.uniform1f(this.systemConfigTransitionLoc, systemConfigTransition);
        gl.uniform1f(this.displayModeLoc, displayMode);
        
        // Tower texture
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.towerTexture);
        gl.uniform1i(this.towerTexLoc, 0);

        // Previous scene texture for framebuffer feedback refraction
        if (this.fboTextures && this.fboTextures.length === 2) {
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.fboTextures[prevIndex]);
            gl.uniform1i(this.prevSceneLoc, 1);
        }

        if (clockData) {
            gl.uniform3f(this.clockLoc, clockData.h, clockData.m, clockData.s);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        // Pass 2: Upscale and composite to Full-Res Screen
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        
        gl.useProgram(this.compositeProgram);
        gl.uniform1f(this.compTimeLoc, tSeconds);
        gl.uniform2f(this.compResLoc, this.canvas.width, this.canvas.height);
        
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.fboTextures[writeIndex]);
        gl.uniform1i(this.compSceneLoc, 0);
        
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        // Advance frame index for next feedback pass
        this.frameIndex++;
    }
}
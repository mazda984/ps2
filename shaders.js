import { ShaderUtils } from './ShaderUtils.js';
import { ShaderIntro } from './ShaderIntro.js';
import { ShaderOrbs } from './ShaderOrbs.js';

export const vertexShaderSource = `#version 300 es
in vec4 a_position;
void main() {
    gl_Position = a_position;
}
`;

export const fragmentShaderSource = `#version 300 es
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec3 u_clock;
uniform float u_intro_time;
uniform float u_menu_enter_anim;
uniform float u_browser_transition;
uniform float u_system_config_transition;
uniform float u_display_mode;
uniform sampler2D u_tower_texture;
uniform sampler2D u_prev_scene;
out vec4 outColor;

${ShaderUtils}
${ShaderIntro}
${ShaderOrbs}

void main() {
    vec2 screenUv = gl_FragCoord.xy / u_resolution.xy;
    float chromaticStrength = smoothstep(6.5, 8.2, u_intro_time) * 0.012 * (1.0 - u_menu_enter_anim);
    
    vec2 p_r = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.y, u_resolution.x);
    // Note: We use p_r for the main logic to keep samples consistent
    
    vec3 introCol = vec3(0.0);
    if (u_intro_time < 8.5) {
        introCol = calculateIntroColor(p_r, u_time, u_intro_time, u_menu_enter_anim, u_tower_texture);
    }

    vec3 orbCol = calculateOrbColor(p_r, u_time, u_clock, u_menu_enter_anim, u_browser_transition, u_system_config_transition, u_display_mode, u_tower_texture, u_prev_scene, screenUv);
    
    vec3 finalColor = introCol + orbCol;
    // Base grain removed here, moved to high-res composite pass
    outColor = vec4(finalColor, 1.0);
}
`;
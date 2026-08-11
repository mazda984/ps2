export const ShaderIntro = `
float mapIntro(vec3 p) {
    float spacing = 1.35;
    vec2 cell = floor(p.xz / spacing + 0.5);
    float d = 1e10;
    
    for(int x = -1; x <= 1; x++) {
        for(int z = -1; z <= 1; z++) {
            vec2 curCell = cell + vec2(float(x), float(z));
            if(curCell.x < -6.0 || curCell.x > 5.0 || curCell.y < -6.0 || curCell.y > 5.0) continue;
            
            float hSeed = fract(sin(dot(curCell, vec2(12.9898, 78.233))) * 43758.5453);
            float h = 0.5 + hSeed * 5.5;
            vec3 pos = vec3(curCell.x * spacing, 0.0, curCell.y * spacing);
            d = min(d, sdRoundBox(p - pos, vec3(0.46, h, 0.46), 0.02));
        }
    }
    return d;
}

vec3 calculateIntroColor(vec2 p_r, float time, float intro_time, float menu_enter_anim, sampler2D tower_tex) {
    vec3 introColAccum = vec3(0.0);
    // Reduce samples for optimization during non-critical transition points
    int samples = (intro_time > 3.5 && intro_time < 7.0) ? 2 : 1;
    
    for(int s = 0; s < 2; s++) {
        if(s >= samples) break;
        
        float jitter = random(p_r + float(s) * 0.123 + fract(time)) * 0.045;
        float t_intro = max(0.0, intro_time - jitter);
        float dive = smoothstep(3.2, 7.2, t_intro);
        float diveEase = pow(dive, 3.2);
        float shake = sin(t_intro * 25.0) * 0.008 * dive;
        float camY = mix(13.0, 0.15, diveEase);
        
        float rotRamp = smoothstep(0.0, 7.5, t_intro);
        float easedIntro = pow(rotRamp, 2.5);
        float baseRot = 2.0;
        float rotAmount = baseRot * easedIntro * mix(0.1, 4.0, diveEase);
        
        vec3 ro = vec3(shake, camY, shake);
        vec3 ta = vec3(0.0, 0.0, 0.0);
        vec3 ww = normalize(ta - ro);
        vec3 uu = rotYIntro(rotAmount) * vec3(1.0, 0.0, 0.0);
        vec3 vv = normalize(cross(uu, ww));
        float forwardBias = mix(1.2, 4.5, pow(dive, 2.0));
        vec3 rd = normalize(p_r.x * uu + p_r.y * vv + forwardBias * ww);

        float d_dist = 0.0, t_total = 0.0;
        for(int i=0; i<80; i++) {
            d_dist = mapIntro(ro + rd * t_total);
            if(d_dist < 0.001 || t_total > 40.0) break;
            t_total += d_dist * 0.95; // Safety factor to prevent overshooting
        }
        float finalT = (d_dist < 0.001) ? t_total : 1000.0;

        vec3 sampleCol = vec3(0.0);
        if(finalT < 100.0) {
            vec3 pos_hit = ro + rd * finalT;
            vec2 e = vec2(1.0,-1.0)*0.002;
            vec3 n_hit = normalize( e.xyy*mapIntro( pos_hit + e.xyy ) + 
                                    e.yyx*mapIntro( pos_hit + e.yyx ) + 
                                    e.yxy*mapIntro( pos_hit + e.yxy ) + 
                                    e.xxx*mapIntro( pos_hit + e.xxx ) );
            
            vec3 lightPos = vec3(0.0, 9.0, 0.0);
            vec3 lightDir = normalize(lightPos - pos_hit);
            float distToLight = length(lightPos - pos_hit);
            float atten = 1.0 / (1.0 + distToLight * 0.3 + distToLight * distToLight * 0.04);
            float diff_hit = max(dot(n_hit, lightDir), 0.0);
            float rim = pow(1.0 - max(dot(n_hit, -rd), 0.0), 3.5);
            float spec = pow(max(dot(reflect(rd, n_hit), lightDir), 0.0), 48.0);
            float ao = smoothstep(-2.5, 6.0, pos_hit.y);
            
            vec3 blending = abs(n_hit);
            blending = pow(blending, vec3(4.0));
            blending /= (blending.x + blending.y + blending.z);
            
            vec2 uvY = pos_hit.xz * 0.4;
            vec2 uvSide = vec2(pos_hit.x + pos_hit.z, pos_hit.y) * 0.4;
            vec3 texY = texture(tower_tex, uvY).rgb;
            vec3 texSide = texture(tower_tex, uvSide).rgb;
            vec3 texCol = texY * blending.y + texSide * (blending.x + blending.z);

            vec3 baseColor = vec3(0.08, 0.1, 0.18);
            vec3 towerColor = baseColor * (diff_hit * 2.5 + 0.05) * ao;
            float emissivePulse = sin(time * 1.5 + pos_hit.y * 2.0) * 0.5 + 0.5;
            vec3 emissive = (texCol.r + texCol.g + texCol.b > 1.8) ? vec3(0.3, 0.6, 1.0) * emissivePulse : vec3(0.0);
            towerColor = mix(towerColor, towerColor * texCol * 5.0, 0.8) + emissive * 0.4;
            sampleCol = towerColor + (spec * 0.6 + rim * 0.2) * texCol * atten;
            sampleCol += vec3(0.015, 0.01, 0.04) * ao;
            sampleCol *= exp(-0.06 * finalT);
        }

        for(int i = 0; i < 4; i++) {
            float fi = float(i);
            float tx = t_intro * (0.35 + fi * 0.12) + fi * 12.5;
            float ty = t_intro * (0.25 + fi * 0.15) + fi * 8.4;
            float tz = t_intro * (0.45 + fi * 0.1) + fi * 4.3;
            vec3 orbPos = vec3(sin(tx) * 8.0 + cos(tz * 0.4) * 2.5, 2.5 + sin(ty) * 3.8, cos(tz) * 8.0 + sin(tx * 0.4) * 2.5);
            vec3 v = orbPos - ro;
            float t_orb = dot(v, rd);
            if (t_orb > 0.0) {
                vec3 closestPoint = ro + rd * t_orb;
                float d_orb = length(closestPoint - orbPos);
                if (t_orb < finalT) {
                    float glow = 0.018 / (d_orb + 0.015);
                    vec3 orbCol = (i==0)?vec3(0.1,1.,0.3):(i==1)?vec3(1.,.2,.7):(i==2)?vec3(1.,.1,0.):vec3(.1,.4,1.);
                    sampleCol += glow * orbCol;
                }
            }
        }

        float fogDepth = min(finalT, 25.0);
        float fogAccum = 0.0;
        for(int i = 0; i < 8; i++) {
            float f_t = float(i) * (fogDepth / 8.0);
            vec3 f_pos = ro + rd * f_t;
            float h_mask = smoothstep(2.2, -0.3, f_pos.y);
            if(h_mask > 0.01) {
                float n = fbm(f_pos.xz * 0.5 + vec2(time * 0.1, time * 0.07));
                fogAccum += n * h_mask;
            }
        }
        vec3 purpleFog = vec3(0.35, 0.12, 0.65) * (fogAccum / 8.0);
        vec3 blueFog = vec3(0.08, 0.28, 0.75) * (fogAccum / 14.0);
        sampleCol += (purpleFog + blueFog) * 2.8;

        float visualFadeOut = smoothstep(7.2, 8.0, t_intro);
        float visualFadeIn = smoothstep(0.0, 2.0, t_intro);
        sampleCol *= visualFadeIn * (1.0 - visualFadeOut);
        introColAccum += sampleCol;
    }
    
    vec3 finalIntro = introColAccum / float(samples);
    float flash = exp(-abs(intro_time - 7.2) * 4.0) * 0.8;
    return finalIntro + vec3(0.7, 0.9, 1.0) * flash;
}
`;
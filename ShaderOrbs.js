export const ShaderOrbs = `
float mapCrystals(vec3 p, float time, vec3 clock) {
    float d = 1e10;

    // Clock-driven parameters
    float hrFrac  = clock.x / 12.0;   // 0–1 over 12 hours
    float minFrac = clock.y / 60.0;   // 0–1 over 60 minutes
    float secFrac = clock.z / 60.0;   // 0–1 over 60 seconds

    // Pillars orbit once per minute with a gentle hour-based offset
    float orbitPhase = secFrac * 6.28318 + hrFrac * 0.5;
    float orbitSpeed = orbitPhase + time * 0.15;

    // Pillars spin about their own axes once every ~20 seconds,
    // with minute-hand influencing the tilt.
    float spinPhase = time * 0.3 + minFrac * 6.28318;

    // Global orbit rotation, subtly tied to hour hand
    mat3 orbitRot = rotateX(time * 0.15 + hrFrac * 1.2) * rotateY(time * 0.22 + hrFrac * 0.8);
    
    for(int i = 0; i < 12; i++) {
        float fi = float(i);
        float angle = (fi / 12.0) * 6.28318 + orbitSpeed;
        
        // Slight radius breathing based on seconds and pillar index for a mechanical feel
        float baseRadius = 1.30;
        float radiusJitter = 0.05 * sin(secFrac * 6.28318 + fi * 0.9);
        float radius = baseRadius + radiusJitter;

        vec3 pos = vec3(cos(angle) * radius, sin(angle) * radius, 0.0);
        pos = orbitRot * pos;
        
        vec3 localP = p - pos;

        // Orient each prism so its local Z points radially outward from the center,
        // ensuring the refraction directions are consistent with the orbit.
        vec3 dir = normalize(-pos);
        vec3 up = vec3(0.0, 1.0, 0.0);
        if (abs(dot(up, dir)) > 0.9) up = vec3(1.0, 0.0, 0.0);
        vec3 right = normalize(cross(up, dir));
        vec3 actualUp = cross(dir, right);
        
        mat3 rot = mat3(right, actualUp, dir);
        localP = transpose(rot) * localP; 
        
        // Local spin tied to clock so pillars "tick" with time
        float spin = spinPhase + fi * 0.35;
        float s = sin(spin), c = cos(spin);
        mat2 spinMat = mat2(c, -s, s, c);
        localP.xy = spinMat * localP.xy;
        
        float h = 0.065;
        float l = 0.45;
        d = min(d, sdHexPrism(localP, vec2(h, l)));
    }
    return d;
}

vec3 calculateCrystals(vec2 p, float time, float transition, out float outDepth, out vec3 outNormal, vec3 tunnelColor, sampler2D tex, sampler2D prevScene, vec2 screenUv, vec3 clock) {
    outDepth = 100.0;
    outNormal = vec3(0.0, 0.0, 1.0);
    if (transition <= 0.01) return vec3(0.0);
    
    vec3 ro = vec3(0.0, 0.0, 3.8);
    vec3 rd = normalize(vec3(p, -2.0));
    
    float t = 0.0;
    // Optimized step count for low-res pass
    for(int i = 0; i < 55; i++) {
        float d = mapCrystals(ro + rd * t, time, clock);
        if (d < 0.001 || t > 6.0) break;
        t += d;
    }
    
    if (t < 6.0) {
        outDepth = t;
        vec3 pos = ro + rd * t;
        vec2 e = vec2(0.001, -0.001);
        vec3 n = normalize( e.xyy*mapCrystals( pos + e.xyy, time, clock ) + 
                            e.yyx*mapCrystals( pos + e.yyx, time, clock ) + 
                            e.yxy*mapCrystals( pos + e.yxy, time, clock ) + 
                            e.xxx*mapCrystals( pos + e.xxx, time, clock ) );
        outNormal = n;

        // Screen-space refraction using previous scene as background
        // Compute simple normal-based offset; thicker crystals refract more near the center
        float thickness = smoothstep(0.0, 6.0, t);
        float offsetStrength = 0.035 * thickness;
        vec2 offset = n.xy * offsetStrength;
        vec2 refractUv = screenUv + offset;

        // Clamp UV to avoid sampling outside the frame
        refractUv = clamp(refractUv, vec2(0.0), vec2(1.0));

        vec3 refractedColor = texture(prevScene, refractUv).rgb;

        // Subtle glass tint and Fresnel highlight
        float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);
        vec3 glassTint = vec3(0.7, 0.85, 1.0);
        vec3 tinted = mix(refractedColor, refractedColor * glassTint, 0.25);

        vec3 lightDir = normalize(vec3(1.2, 1.0, 2.0));
        float spec = pow(max(dot(reflect(rd, n), lightDir), 0.0), 32.0);
        vec3 specular = vec3(0.8, 0.9, 1.0) * spec * 0.6;

        vec3 finalCol = mix(tinted, tinted + specular, fresnel);

        return finalCol * transition;
    }
    
    return vec3(0.0);
}

vec3 calculateTunnel(vec2 p, float time) {
    // Keep the tunnel centered on the standard layout even during display mode transitions
    vec2 tunnelCenter = vec2(-0.3, 0.0);
    vec2 tunnelP = p - tunnelCenter;
    float angle = atan(tunnelP.y, tunnelP.x);
    float dist = length(tunnelP);
    
    // Smooth tunnel mapping using trigonometric functions to eliminate seams
    float depth = 1.5 / (dist + 0.015);
    
    // Sampling noise on a circular path prevents the angular discontinuity seam.
    // We add depth and time to the coordinates to create the "forward movement" effect.
    vec2 noiseUV = vec2(cos(angle), sin(angle)) * 0.75 + vec2(0.0, depth * 0.4 + time * 0.2);
    float n = fbm(noiseUV);
    
    // Secondary layer for added complexity and scale variation
    vec2 noiseUV2 = vec2(cos(angle), sin(angle)) * 1.2 - vec2(0.0, depth * 0.2 - time * 0.1);
    n += fbm(noiseUV2) * 0.4;
    
    // Richer purple hues for the cloud tunnel
    vec3 purpleTunnel = vec3(0.18, 0.06, 0.45) * n;
    purpleTunnel += vec3(0.12, 0.06, 0.3) * (1.0 - smoothstep(0.0, 1.2, dist));
    
    // Depth glow at the tunnel exit
    float depthGlow = 0.04 / (dist + 0.04);
    purpleTunnel += vec3(0.45, 0.25, 0.75) * depthGlow * n;
    
    // Gradual fade into the distant blackness at the center
    float depthFade = smoothstep(0.015, 0.38, dist);
    return purpleTunnel * depthFade;
}

/**
 * Calculates orb and background colors, including the system configuration tunnel effect.
 */
vec3 calculateOrbColor(vec2 p, float time, vec3 clock, float menu_enter_anim, float browser_transition, float system_config_transition, float display_mode, sampler2D tex, sampler2D prevScene, vec2 screenUv) {
    // Clock fractions for synchronized orbits
    float hrFrac  = clock.x / 12.0;
    float minFrac = clock.y / 60.0;
    float secFrac = clock.z / 60.0;

    // Dynamic cluster movement
    vec2 clusterBase = mix(vec2(-0.3, 0.0), vec2(0.0, 0.0), display_mode);
    
    // Slight zoom effect during display mode for depth
    float zoom = mix(1.0, 0.85, display_mode);
    vec2 clusterPos = clusterBase;
    clusterPos.x += sin(time * 0.25) * 0.06;
    clusterPos.y += cos(time * 0.31) * 0.03;

    p *= zoom;

    vec3 backgroundColor = vec3(0.0, 0.0, 0.005);
    
    if (system_config_transition > 0.0) {
        vec3 tunnel = calculateTunnel(p, time);
        backgroundColor = mix(backgroundColor, tunnel, system_config_transition);
    }

    vec3 orbFinalColor = backgroundColor;
    
    // Render the 12 hexagonal crystals in System Configuration with clock-synced motion
    float crystalDepth = 100.0;
    vec3 crystalNormal = vec3(0.0, 0.0, 1.0);
    vec2 crystalUV = p - clusterPos;
    vec3 crystals = calculateCrystals(crystalUV, time, system_config_transition, crystalDepth, crystalNormal, backgroundColor, tex, prevScene, screenUv, clock);

    // Nebula glow behind orbs
    float nebula = 0.0;
    vec2 nebulaP = p - clusterPos;
    nebula += noise(nebulaP * 2.5 + time * 0.1) * 0.5;
    nebula += noise(nebulaP * 5.0 - time * 0.07) * 0.25;
    float nebulaGlow = exp(-length(nebulaP) * 3.0) * nebula * 0.5;
    orbFinalColor += vec3(0.05, 0.15, 0.35) * nebulaGlow;

    vec3 combinedOrbs = vec3(0.0);
    
    // Base constants for PS2 accurate swarm
    const int numOrbs = 7;
    float secProg = secFrac;
    float minProg = minFrac;
    float hrProg  = hrFrac;
    
    // Clock-based parameters
    // The whole cluster completes a revolution roughly every 30 seconds,
    // with subtle hour and minute offsets.
    float baseAngularSpeed = 6.28318 / 30.0;
    float rotationSpeed = baseAngularSpeed * (0.8 + minProg * 0.4);
    float sphereRadius = 0.30 + hrProg * 0.12;

    // Clock-synced global cluster rotation matching crystal orbit
    float clusterAngle = secFrac * 6.28318 + time * rotationSpeed * 0.5 + hrProg;
    mat3 rotCluster = rotateY(clusterAngle) * rotateX(0.3 + hrProg * 0.5);

    for(int i = 0; i < numOrbs; i++) {
        float fi = float(i);
        float localAnim = clamp((menu_enter_anim * 1.4) - (fi * 0.08), 0.0, 1.0);
        float ease = 1.0 - pow(1.0 - localAnim, 3.0);
        float entryAlpha = smoothstep(0.0, 0.3, localAnim);
        
        float flyInScale = mix(10.0, 1.0, ease);

        // Each orb gets a phase offset so they space evenly on the orbit,
        // and a slight inclination difference for layered depth.
        float basePhase = (fi / float(numOrbs)) * 6.28318;
        float angle = basePhase + time * rotationSpeed + secFrac * 6.28318;
        float inclination = 0.25 + hrProg * 0.4 + (fi - 3.0) * 0.05;

        // Clean circular orbit in an inclined ring
        vec3 pos3d = vec3(
            sphereRadius * cos(angle),
            sphereRadius * sin(angle) * sin(inclination),
            sphereRadius * sin(angle) * cos(inclination)
        );

        pos3d *= flyInScale;

        // Browser transition movement
        if (i == 3 && browser_transition > 0.0) {
            pos3d.x += browser_transition * 4.5;
            pos3d.z += browser_transition * 2.0;
            pos3d.y += sin(browser_transition * 4.0) * 0.4;
        }

        // Apply global cluster rotation shared with pillars
        vec3 rotatedPos = rotCluster * pos3d;
        
        // Render Trails (Ribbons) along the same orbital path
        const int trailSamples = 8;
        for(int j = 1; j <= trailSamples; j++) {
            float fj = float(j);
            float trailTimeOffset = fj * 0.035;
            float pastTime = time - trailTimeOffset;

            float trailAngle = basePhase + pastTime * rotationSpeed + secFrac * 6.28318;
            vec3 trailPos3d = vec3(
                sphereRadius * cos(trailAngle),
                sphereRadius * sin(trailAngle) * sin(inclination),
                sphereRadius * sin(trailAngle) * cos(inclination)
            );
            trailPos3d *= flyInScale;

            vec3 trailRotPos = rotCluster * trailPos3d;
            
            float trailRayDepth = 3.8 - trailRotPos.z;
            float trailIsBehind = step(crystalDepth, trailRayDepth);
            vec2 trailLookupP = p;
            float trailTransmission = 1.0;
            if (trailIsBehind > 0.5) {
                trailLookupP += crystalNormal.xy * 0.07 * (trailRayDepth - crystalDepth);
                trailTransmission = 0.5;
            }

            float trailD = length(trailLookupP - (clusterPos + trailRotPos.xy));
            float trailFade = (1.0 - fj / float(trailSamples)) * entryAlpha;
            
            // Per-orb color based on index to match user image reference
            vec3 colorPalette[7];
            colorPalette[0] = vec3(0.1, 0.9, 0.4); // Green
            colorPalette[1] = vec3(0.9, 0.2, 0.5); // Pink/Purple
            colorPalette[2] = vec3(0.9, 0.6, 0.1); // Orange/Yellow
            colorPalette[3] = vec3(0.1, 0.5, 0.9); // Cyan
            colorPalette[4] = vec3(0.6, 0.1, 0.9); // Deep Purple
            colorPalette[5] = vec3(0.1, 0.9, 0.7); // Teal
            colorPalette[6] = vec3(0.9, 0.9, 1.0); // Bright White/Blue
            
            vec3 initialColor = colorPalette[i % 7];
            vec3 finalBlue = vec3(0.1, 0.4, 0.9);
            // Transition to standard blue as fly-in completes
            vec3 currentOrbTheme = mix(initialColor, finalBlue, smoothstep(0.4, 0.95, localAnim));

            vec3 trailCol = currentOrbTheme * (0.00018 / (trailD * trailD + 0.0005)) * trailFade * trailTransmission;
            combinedOrbs += trailCol;
        }

        // Main Orb Rendering
        float orbRayDepth = 3.8 - rotatedPos.z;
        float isBehind = step(crystalDepth, orbRayDepth);
        vec2 orbLookupP = p;
        float transmission = 1.0;
        if (isBehind > 0.5) {
            orbLookupP += crystalNormal.xy * 0.07 * (orbRayDepth - crystalDepth);
            transmission = 0.7;
        }

        vec2 orbCenter = clusterPos + rotatedPos.xy;
        float d = length(orbLookupP - orbCenter);
        
        // Recalculate per-orb theme for the core/glow
        vec3 colorPalette[7];
        colorPalette[0] = vec3(0.1, 0.9, 0.4); 
        colorPalette[1] = vec3(0.9, 0.2, 0.5);
        colorPalette[2] = vec3(0.9, 0.6, 0.1);
        colorPalette[3] = vec3(0.1, 0.5, 0.9);
        colorPalette[4] = vec3(0.6, 0.1, 0.9);
        colorPalette[5] = vec3(0.1, 0.9, 0.7);
        colorPalette[6] = vec3(0.9, 0.9, 1.0);
        
        vec3 currentGlowBase = mix(colorPalette[i % 7], vec3(0.3, 0.7, 1.0), smoothstep(0.4, 0.95, localAnim));

        // Accurate white core and themed glow
        float arrivalPop = 1.0 + smoothstep(0.8, 1.0, localAnim) * (1.0 - localAnim) * 1.5;
        float core = (0.00012 * arrivalPop) / (d * d + 0.00004);
        float glow = (0.0012 * arrivalPop) / (d + 0.015);
        
        vec3 orbCol = (vec3(1.0, 1.0, 1.0) * core + currentGlowBase * glow) * entryAlpha * transmission;
        combinedOrbs += orbCol;
    }
    
    orbFinalColor += combinedOrbs;
    orbFinalColor += crystals; // Add crystals on top for realistic layering
    float grain = random(p + fract(time)) * 0.035;
    orbFinalColor += grain * vec3(0.5, 0.7, 1.0);
    // Expand vignette when tunnel is active to avoid cutting it off at screen corners
    float vigRadius = mix(1.6, 2.8, system_config_transition);
    float vignette = smoothstep(vigRadius, 0.45, length(p));
    orbFinalColor *= vignette * smoothstep(0.0, 1.0, menu_enter_anim);
    orbFinalColor *= (1.0 - smoothstep(0.7, 1.0, browser_transition));
    return orbFinalColor;
}
`;
/**
 * Tiny Asteroids-ish demo
 */
export async function startAsteroids(container, onClose) {
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.tabIndex = 0;
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let raf = null, running = true;
    function resize() {
        const r = container.getBoundingClientRect();
        canvas.width = Math.floor(r.width);
        canvas.height = Math.floor(r.height);
    }
    resize();
    new ResizeObserver(resize).observe(container);

    const ship = { x: canvas.width/2, y: canvas.height/2, a: -Math.PI/2, vx:0, vy:0 };
    const bullets = [];
    const asteroids = [];
    for (let i=0;i<6;i++) asteroids.push(randomAst());

    function randomAst() {
        return { x: Math.random()*canvas.width, y: Math.random()*canvas.height, r: 18+Math.random()*28, vx:(Math.random()-0.5)*60, vy:(Math.random()-0.5)*60 };
    }

    let last = performance.now();

    function step(dt) {
        // ship
        ship.x += ship.vx * dt;
        ship.y += ship.vy * dt;
        ship.x = (ship.x + canvas.width) % canvas.width;
        ship.y = (ship.y + canvas.height) % canvas.height;

        // bullets
        for (let i=bullets.length-1;i>=0;i--) {
            const b = bullets[i];
            b.x += b.vx * dt; b.y += b.vy * dt;
            b.life -= dt;
            if (b.life <= 0) bullets.splice(i,1);
        }

        // asteroids
        for (const a of asteroids) {
            a.x += a.vx * dt; a.y += a.vy * dt;
            a.x = (a.x + canvas.width) % canvas.width;
            a.y = (a.y + canvas.height) % canvas.height;
        }

        // collisions bullet-asteroid
        for (let i=asteroids.length-1;i>=0;i--) {
            const a = asteroids[i];
            for (let j=bullets.length-1;j>=0;j--) {
                const b = bullets[j];
                const dx = a.x - b.x, dy = a.y - b.y;
                if (dx*dx + dy*dy < a.r*a.r) {
                    bullets.splice(j,1);
                    asteroids.splice(i,1);
                    if (a.r > 22) {
                        asteroids.push({x:a.x+10,y:a.y+10,r:a.r*0.5+2,vx:(Math.random()-0.5)*80,vy:(Math.random()-0.5)*80});
                        asteroids.push({x:a.x-10,y:a.y-10,r:a.r*0.5+2,vx:(Math.random()-0.5)*80,vy:(Math.random()-0.5)*80});
                    }
                    break;
                }
            }
        }

        // spawn more occasionally
        if (asteroids.length < 4 && Math.random() < 0.01) asteroids.push(randomAst());
    }

    function draw() {
        ctx.fillStyle = '#001018';
        ctx.fillRect(0,0,canvas.width,canvas.height);

        // ship
        ctx.save();
        ctx.translate(ship.x, ship.y);
        ctx.rotate(ship.a);
        ctx.strokeStyle = '#00d2ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(12,0);
        ctx.lineTo(-10,8);
        ctx.lineTo(-6,0);
        ctx.lineTo(-10,-8);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // bullets
        ctx.fillStyle = '#fff';
        for (const b of bullets) ctx.fillRect(b.x-2,b.y-2,4,4);

        // asteroids
        ctx.strokeStyle = '#aaa';
        for (const a of asteroids) {
            ctx.beginPath();
            ctx.arc(a.x, a.y, a.r, 0, Math.PI*2);
            ctx.stroke();
        }
    }

    function loop() {
        if (!running) return;
        const now = performance.now();
        const dt = Math.min(0.033, (now - last)/1000);
        last = now;
        step(dt);
        draw();
        raf = requestAnimationFrame(loop);
    }

    function onKey(e) {
        if (e.key === 'ArrowLeft' || e.key === 'a') ship.a -= 0.18;
        if (e.key === 'ArrowRight' || e.key === 'd') ship.a += 0.18;
        if (e.key === 'ArrowUp' || e.key === 'w') { ship.vx += Math.cos(ship.a)*120*0.02; ship.vy += Math.sin(ship.a)*120*0.02; }
        if (e.key === ' ') {
            bullets.push({ x: ship.x + Math.cos(ship.a)*14, y: ship.y + Math.sin(ship.a)*14, vx: Math.cos(ship.a)*340 + ship.vx, vy: Math.sin(ship.a)*340 + ship.vy, life: 1.8 });
        }
        if (e.key === 'Escape' || e.key === 'Backspace') close();
    }
    window.addEventListener('keydown', onKey);

    raf = requestAnimationFrame(loop);

    function close() {
        running = false;
        window.removeEventListener('keydown', onKey);
        try { cancelAnimationFrame(raf); } catch(e){}
        container.innerHTML = '';
        if (onClose) onClose();
    }

    return { stop: close };
}
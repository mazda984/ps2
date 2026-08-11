/**
 * Small Breakout-style demo
 */
export async function startBreakout(container, onClose) {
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

    const paddleW = 120, paddleH = 14;
    let paddleX = (canvas.width - paddleW)/2;
    let ball = { x: canvas.width/2, y: canvas.height-80, vx: 200, vy: -220, r: 8 };
    const rows = 5, cols = 9;
    const brickW = Math.floor((canvas.width - 80)/cols);
    const bricks = [];
    for (let y=0;y<rows;y++){
        for (let x=0;x<cols;x++){
            bricks.push({x: 40 + x*brickW, y: 40 + y*24, w: brickW-8, h:16, alive:true});
        }
    }

    let last = performance.now();

    function step(dt) {
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // walls
        if (ball.x < ball.r) { ball.x = ball.r; ball.vx *= -1; }
        if (ball.x > canvas.width - ball.r) { ball.x = canvas.width - ball.r; ball.vx *= -1; }
        if (ball.y < ball.r) { ball.y = ball.r; ball.vy *= -1; }
        if (ball.y > canvas.height - ball.r) { reset(); }

        // paddle
        if (ball.y + ball.r > canvas.height - 60 && ball.x > paddleX && ball.x < paddleX + paddleW) {
            ball.y = canvas.height - 60 - ball.r;
            ball.vy *= -1.05;
            const rel = (ball.x - (paddleX + paddleW/2)) / (paddleW/2);
            ball.vx += rel * 160;
        }

        // bricks
        for (const b of bricks) {
            if (!b.alive) continue;
            if (ball.x > b.x && ball.x < b.x + b.w && ball.y - ball.r < b.y + b.h && ball.y + ball.r > b.y) {
                b.alive = false;
                ball.vy *= -1;
                break;
            }
        }
    }

    function reset() {
        ball.x = canvas.width/2;
        ball.y = canvas.height - 80;
        ball.vx = 200 * (Math.random() > 0.5 ? 1 : -1);
        ball.vy = -220;
    }

    function draw() {
        ctx.fillStyle = '#001018';
        ctx.fillRect(0,0,canvas.width,canvas.height);

        // paddle
        ctx.fillStyle = '#00d2ff';
        ctx.fillRect(paddleX, canvas.height-60, paddleW, paddleH);

        // ball
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI*2); ctx.fill();

        // bricks
        for (const b of bricks) if (b.alive) {
            ctx.fillStyle = '#ff8f66';
            ctx.fillRect(b.x, b.y, b.w, b.h);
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
        if (e.key === 'ArrowLeft' || e.key === 'a') paddleX -= 32;
        if (e.key === 'ArrowRight' || e.key === 'd') paddleX += 32;
        if (e.key === 'Escape' || e.key === 'Backspace') close();
        paddleX = Math.max(0, Math.min(canvas.width - paddleW, paddleX));
    }
    window.addEventListener('keydown', onKey);
    canvas.addEventListener('mousemove', (ev) => {
        const rect = canvas.getBoundingClientRect();
        paddleX = ev.clientX - rect.left - paddleW/2;
        paddleX = Math.max(0, Math.min(canvas.width - paddleW, paddleX));
    });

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
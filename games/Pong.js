/**
 * Minimal Pong game module
 * Exports startPong(container, onClose) -> { stop }
 */
export async function startPong(container, onClose) {
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.tabIndex = 0;
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let raf = null;
    let running = true;

    function resize() {
        const rect = container.getBoundingClientRect();
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
    }
    resize();
    new ResizeObserver(resize).observe(container);

    const paddleH = 80;
    const paddleW = 12;
    const ballSize = 10;

    let leftY = (canvas.height - paddleH)/2;
    let rightY = (canvas.height - paddleH)/2;

    let ball = { x: canvas.width/2, y: canvas.height/2, vx: 220, vy: 120 };

    let scoreL = 0, scoreR = 0;

    let last = performance.now();

    function step(dt) {
        // AI for right paddle
        const target = ball.y - paddleH/2;
        rightY += (target - rightY) * Math.min(1, 2 * dt);

        // Ball physics
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Top/bottom
        if (ball.y < ballSize/2) { ball.y = ballSize/2; ball.vy *= -1; }
        if (ball.y > canvas.height - ballSize/2) { ball.y = canvas.height - ballSize/2; ball.vy *= -1; }

        // Left paddle collision
        if (ball.x - ballSize/2 < paddleW) {
            if (ball.y > leftY && ball.y < leftY + paddleH) {
                ball.x = paddleW + ballSize/2;
                ball.vx *= -1.05;
                ball.vy += (Math.random()-0.5) * 120;
            } else {
                scoreR++;
                reset();
            }
        }

        // Right paddle collision
        if (ball.x + ballSize/2 > canvas.width - paddleW) {
            if (ball.y > rightY && ball.y < rightY + paddleH) {
                ball.x = canvas.width - paddleW - ballSize/2;
                ball.vx *= -1.05;
                ball.vy += (Math.random()-0.5) * 120;
            } else {
                scoreL++;
                reset();
            }
        }

        // Keep paddles on screen
        leftY = Math.max(0, Math.min(canvas.height - paddleH, leftY));
        rightY = Math.max(0, Math.min(canvas.height - paddleH, rightY));
    }

    function reset() {
        ball.x = canvas.width/2;
        ball.y = canvas.height/2;
        const speed = 220;
        const ang = (Math.random()*0.8 - 0.4);
        ball.vx = (Math.random() > 0.5 ? 1 : -1) * speed;
        ball.vy = ang * speed;
    }

    function draw() {
        ctx.fillStyle = '#001018';
        ctx.fillRect(0,0,canvas.width,canvas.height);

        // mid line
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        for (let y=10;y<canvas.height;y+=24) ctx.fillRect(canvas.width/2 -1, y, 2, 12);

        // paddles
        ctx.fillStyle = '#00d2ff';
        ctx.fillRect(4, leftY, paddleW, paddleH);
        ctx.fillRect(canvas.width - 4 - paddleW, rightY, paddleW, paddleH);

        // ball
        ctx.fillStyle = '#fff';
        ctx.fillRect(ball.x - ballSize/2, ball.y - ballSize/2, ballSize, ballSize);

        // scores
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = '28px sans-serif';
        ctx.fillText(scoreL, canvas.width*0.25, 40);
        ctx.fillText(scoreR, canvas.width*0.75, 40);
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

    // Controls - move left paddle
    function onKey(e) {
        if (e.key === 'ArrowUp' || e.key === 'w') leftY -= 28;
        if (e.key === 'ArrowDown' || e.key === 's') leftY += 28;
        if (e.key === 'Escape' || e.key === 'Backspace') close();
    }
    window.addEventListener('keydown', onKey);

    // Touch drag for left paddle
    let dragging = false;
    container.addEventListener('touchstart', (ev) => {
        dragging = true;
        leftY = ev.touches[0].clientY - paddleH/2;
    }, {passive:true});
    container.addEventListener('touchmove', (ev) => {
        if (!dragging) return;
        leftY = ev.touches[0].clientY - paddleH/2;
    }, {passive:true});
    container.addEventListener('touchend', ()=> dragging = false, {passive:true});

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
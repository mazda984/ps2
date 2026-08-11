/**
 * Minimal Snake game module
 * Exports startSnake(container, onClose) -> { stop }
 */
export async function startSnake(container, onClose) {
    // Create canvas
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

    // Game state
    const gridSize = 20;
    const cols = Math.floor(canvas.width / gridSize) || 20;
    const rows = Math.floor(canvas.height / gridSize) || 18;
    let snake = [{x: Math.floor(cols/2), y: Math.floor(rows/2)}];
    let dir = {x:1,y:0};
    let food = placeFood();
    let speed = 8; // ticks per second
    let tickAcc = 0;
    let last = performance.now();
    let score = 0;

    function placeFood() {
        const taken = new Set(snake.map(s => `${s.x},${s.y}`));
        for (let i=0;i<1000;i++) {
            const fx = Math.floor(Math.random()*cols);
            const fy = Math.floor(Math.random()*rows);
            if (!taken.has(`${fx},${fy}`)) return {x:fx,y:fy};
        }
        return {x:0,y:0};
    }

    function step() {
        const head = {x: snake[0].x + dir.x, y: snake[0].y + dir.y};
        if (head.x < 0) head.x = cols-1;
        if (head.x >= cols) head.x = 0;
        if (head.y < 0) head.y = rows-1;
        if (head.y >= rows) head.y = 0;

        // collision
        if (snake.some(s => s.x === head.x && s.y === head.y)) {
            // reset
            snake = [{x: Math.floor(cols/2), y: Math.floor(rows/2)}];
            dir = {x:1,y:0};
            food = placeFood();
            speed = 8;
            score = 0;
            return;
        }

        snake.unshift(head);
        if (head.x === food.x && head.y === food.y) {
            score += 1;
            speed = Math.min(18, speed + 0.4);
            food = placeFood();
        } else {
            snake.pop();
        }
    }

    function draw() {
        ctx.fillStyle = '#001018';
        ctx.fillRect(0,0,canvas.width,canvas.height);

        // draw grid lightly
        ctx.fillStyle = 'rgba(255,255,255,0.02)';
        for (let x=0;x<cols;x++) ctx.fillRect(x*gridSize,0,1,canvas.height);
        for (let y=0;y<rows;y++) ctx.fillRect(0,y*gridSize,canvas.width,1);

        // food
        ctx.fillStyle = '#ffcc00';
        ctx.fillRect(food.x*gridSize+2, food.y*gridSize+2, gridSize-4, gridSize-4);

        // snake
        for (let i=0;i<snake.length;i++) {
            const s = snake[i];
            ctx.fillStyle = i===0 ? '#00d2ff' : '#66f5ff';
            ctx.fillRect(s.x*gridSize+1, s.y*gridSize+1, gridSize-2, gridSize-2);
        }

        // score
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = '20px sans-serif';
        ctx.fillText('Score: ' + score, 12, 24);
    }

    function loop() {
        if (!running) return;
        const now = performance.now();
        const dt = (now - last) / 1000;
        last = now;
        tickAcc += dt;
        const tickInterval = 1 / speed;
        while (tickAcc > tickInterval) {
            step();
            tickAcc -= tickInterval;
        }
        draw();
        raf = requestAnimationFrame(loop);
    }

    // Controls
    function onKey(e) {
        if (e.key === 'ArrowUp' || e.key === 'w') { if (dir.y!==1) dir = {x:0,y:-1}; }
        if (e.key === 'ArrowDown' || e.key === 's') { if (dir.y!==-1) dir = {x:0,y:1}; }
        if (e.key === 'ArrowLeft' || e.key === 'a') { if (dir.x!==1) dir = {x:-1,y:0}; }
        if (e.key === 'ArrowRight' || e.key === 'd') { if (dir.x!==-1) dir = {x:1,y:0}; }
        if (e.key === 'Escape' || e.key === 'Backspace') close();
    }
    window.addEventListener('keydown', onKey);

    // Touch simple swipe
    let ts = null;
    container.addEventListener('touchstart', (ev)=> { ts = ev.touches[0]; }, {passive:true});
    container.addEventListener('touchend', (ev)=> {
        if (!ts) return;
        const te = ev.changedTouches[0];
        const dx = te.clientX - ts.clientX;
        const dy = te.clientY - ts.clientY;
        if (Math.abs(dx) > Math.abs(dy)) {
            if (dx > 30 && dir.x!==-1) dir = {x:1,y:0};
            if (dx < -30 && dir.x!==1) dir = {x:-1,y:0};
        } else {
            if (dy > 30 && dir.y!==-1) dir = {x:0,y:1};
            if (dy < -30 && dir.y!==1) dir = {x:0,y:-1};
        }
        ts = null;
    }, {passive:true});

    // Start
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
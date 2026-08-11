import { Renderer } from './Renderer.js';
import { AudioManager } from './AudioManager.js';
import { InputHandler } from './InputHandler.js';
import { CONFIG } from './Config.js';

class PS2App {
    constructor() {
        this.renderer = new Renderer(document.getElementById('glCanvas'));
        this.audio = new AudioManager();
        this.selectedIndex = 0;
        this.menuItems = document.querySelectorAll('.menu-item');
        this.uiLayer = document.getElementById('ui-layer');

        this.inactivityPrompt = document.getElementById('inactivity-prompt');
        
        this.startTime = null;
        this.appInitTime = performance.now();
        this.inactivityTriggered = false;
        this.introDuration = CONFIG.TIMING.INTRO_TOTAL_DURATION;
        this.menuStarted = false;
        this.introStartPlayed = false;
        this.introEndPlayed = false;

        this.browserLayer = document.getElementById('browser-layer');
        this.configLayer = document.getElementById('system-config-layer');
        
        this.isTransitioning = false;
        this.browserTransitionTime = 0;
        this.systemConfigTransitionTime = 0;
        this.displayModeTransition = 0;
        this.inBrowser = false;
        this.inSystemConfig = false;
        this.isDisplayMode = false;
        this.isReentering = false;
        this.reentryStartTime = 0;
        
        // Cooldown for inputs
        this.lastInputTime = 0;
        this.inputCooldown = CONFIG.INPUT.COOLDOWN_DEFAULT;
        this.navCooldown = CONFIG.INPUT.COOLDOWN_NAV;

        // Initialize state variables before input handler
        this.configIndex = 0;
        this.screenSizeIndex = 1; // "Full" is default
        this.isAdjustingClock = false;
        this.isAdjustingScreen = false;
        this.clockPartIndex = 0;
        this.customClock = new Date();
        this.configWrappers = [];

        this.setupMenuClicks();
        this.setupBrowserControls();
        this.setupSystemConfigControls();

        this.input = new InputHandler({
            onMove: (dx, dy) => this.handleInputMove(dx, dy),
            onSelect: () => this.handleInputSelect(),
            onBack: () => this.handleInputBack(),
            onOptions: () => {
                // Future expansion: Triangle/Options button behavior
                if (this.menuStarted && !this.inBrowser && !this.inSystemConfig) {
                    this.audio.play('select');
                }
            }
        });
        this.startLoop();

        // One-time interaction to start audio and the intro sequence
        const initAudio = async () => {
            if (this.inactivityPrompt) {
                this.inactivityPrompt.style.opacity = '0';
                setTimeout(() => this.inactivityPrompt.style.display = 'none', 1000);
            }
            await this.audio.init();
            this.startTime = performance.now();
            window.removeEventListener('mousedown', initAudio);
            window.removeEventListener('touchstart', initAudio);
            window.removeEventListener('keydown', initAudio);
        };
        window.addEventListener('mousedown', initAudio);
        window.addEventListener('touchstart', initAudio);
        window.addEventListener('keydown', initAudio);
    }

    setupMenuClicks() {
        this.menuItems.forEach((item, index) => {
            item.addEventListener('mouseenter', () => {
                if (!this.canInteract(0)) return;
                this.setSelection(index);
            });
            item.addEventListener('click', () => {
                if (!this.canInteract(0)) return;
                this.setSelection(index);
                this.handleInputSelect();
            });
        });
    }

    setupBrowserControls() {
        const backBtn = document.querySelector('#browser-layer .footer-item[data-action="back"]');
        if (backBtn) {
            backBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.handleInputBack();
            });
        }
    }

    setupSystemConfigControls() {
        const backBtn = document.querySelector('#system-config-layer .footer-item .icon.circle')?.parentElement;
        if (backBtn) {
            backBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.handleInputBack();
            });
        }

        // Clock parts interaction
        const parts = document.querySelectorAll('.clock-part');
        parts.forEach((part, index) => {
            part.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!this.canInteract(this.navCooldown)) return;
                if (this.configIndex === 0) {
                    if (!this.isAdjustingClock) {
                        this.startClockAdjustment(index);
                    } else {
                        this.clockPartIndex = index;
                        this.updateClockUI();
                    }
                }
            });
        });
        
        this.configWrappers = Array.from(document.querySelectorAll('.config-item-wrapper'));
        
        const displayBtn = document.getElementById('config-display-btn');
        if (displayBtn) {
            displayBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleDisplayMode();
            });
        }
    }

    moveSystemConfigSelection(dx, dy) {
        if (this.isAdjustingClock) {
            if (dx !== 0) {
                this.clockPartIndex = (this.clockPartIndex + dx + 7) % 7;
                this.audio.play('navigate');
            } else if (dy !== 0) {
                this.adjustClockValue(-dy);
                this.audio.play('navigate');
            }
            this.updateClockUI();
            return;
        }

        if (this.isAdjustingScreen) {
            if (dx !== 0) {
                this.screenSizeIndex = (this.screenSizeIndex + dx + CONFIG.UI.SCREEN_SIZES.length) % CONFIG.UI.SCREEN_SIZES.length;
                this.updateScreenSizeUI();
                this.audio.play('navigate');
            }
            return;
        }

        if (dy !== 0) {
            const next = (this.configIndex + dy + this.configWrappers.length) % this.configWrappers.length;
            this.configWrappers[this.configIndex].classList.remove('active');
            this.configIndex = next;
            this.configWrappers[this.configIndex].classList.add('active');
            this.audio.play('sub-navigate');
        }
    }

    updateScreenSizeUI() {
        const wrapper = this.configWrappers.find(w => w.dataset.id === 'screen');
        const options = wrapper.querySelectorAll('.size-opt');
        const size = CONFIG.UI.SCREEN_SIZES[this.screenSizeIndex];
        
        options.forEach(opt => {
            opt.classList.toggle('selected', opt.dataset.size === size);
        });

        // Apply visual classes to body for CSS borders
        document.body.classList.remove('ratio-4-3', 'ratio-full', 'ratio-16-9');
        if (size === '4:3') document.body.classList.add('ratio-4-3');
        else if (size === '16:9') document.body.classList.add('ratio-16-9');
        else document.body.classList.add('ratio-full');
    }

    selectSystemConfigOption() {
        const activeWrapper = this.configWrappers[this.configIndex];
        const configId = activeWrapper.dataset.id;

        if (configId === 'clock') {
            if (!this.isAdjustingClock) {
                this.startClockAdjustment();
            } else {
                this.stopClockAdjustment();
            }
        } else if (configId === 'screen') {
            if (!this.isAdjustingScreen) {
                this.startScreenAdjustment();
            } else {
                this.stopScreenAdjustment();
            }
        } else {
            this.audio.play('select');
        }
    }

    startClockAdjustment(partIndex = 0) {
        this.isAdjustingClock = true;
        this.configWrappers[this.configIndex].classList.add('editing');
        this.customClock = new Date(); 
        this.clockPartIndex = partIndex;
        this.audio.play('select');
        this.updateClockUI();
    }

    stopClockAdjustment() {
        this.isAdjustingClock = false;
        this.configWrappers[this.configIndex].classList.remove('editing');
        this.audio.play('select');
        this.updateClockUI();
    }

    startScreenAdjustment() {
        this.isAdjustingScreen = true;
        this.configWrappers[this.configIndex].classList.add('editing');
        this.audio.play('select');
    }

    stopScreenAdjustment() {
        this.isAdjustingScreen = false;
        this.configWrappers[this.configIndex].classList.remove('editing');
        this.audio.play('select');
    }

    adjustClockValue(dir) {
        const d = this.customClock;
        switch(this.clockPartIndex) {
            case 0: d.setMonth(d.getMonth() + dir); break;
            case 1: d.setDate(d.getDate() + dir); break;
            case 2: d.setFullYear(d.getFullYear() + dir); break;
            case 3: d.setHours(d.getHours() + dir); break;
            case 4: d.setMinutes(d.getMinutes() + dir); break;
            case 5: d.setSeconds(d.getSeconds() + dir); break;
            case 6: d.setHours(d.getHours() + 12); break; // Toggle AM/PM
        }
    }

    updateClockUI() {
        const d = this.isAdjustingClock ? this.customClock : new Date();
        const parts = document.querySelectorAll('.clock-part');
        
        const pad = (n) => n.toString().padStart(2, '0');
        
        parts[0].textContent = pad(d.getMonth() + 1);
        parts[1].textContent = pad(d.getDate());
        parts[2].textContent = d.getFullYear();
        
        let hours = d.getHours();
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        
        parts[3].textContent = pad(hours);
        parts[4].textContent = pad(d.getMinutes());
        parts[5].textContent = pad(d.getSeconds());
        parts[6].textContent = ampm;

        parts.forEach((p, i) => {
            p.classList.toggle('editing', this.isAdjustingClock && this.clockPartIndex === i);
        });
    }

    canInteract(cd = this.inputCooldown) {
        const now = performance.now();
        if (now - this.lastInputTime < cd) return false;
        if (!this.menuStarted || this.isTransitioning || this.isReentering) return false;
        return true;
    }

    toggleDisplayMode() {
        if (!this.canInteract() || !this.inSystemConfig || this.isTransitioning) return;
        this.lastInputTime = performance.now();
        this.isDisplayMode = !this.isDisplayMode;
        
        const displayBtn = document.getElementById('config-display-btn');
        if (displayBtn) {
            displayBtn.classList.add('cooldown');
            setTimeout(() => {
                displayBtn.classList.remove('cooldown');
            }, CONFIG.INPUT.COOLDOWN_DEFAULT);
        }
        
        if (this.isDisplayMode) {
            this.audio.play('display-in');
            this.configLayer.classList.add('display-mode');
        } else {
            this.audio.play('display-out');
            this.configLayer.classList.remove('display-mode');
        }
    }

    handleInputMove(dx, dy) {
        if (!this.canInteract(this.navCooldown)) return;
        if (this.isDisplayMode) return; // Lock inputs in display mode
        this.lastInputTime = performance.now();

        if (this.inSystemConfig) {
            this.moveSystemConfigSelection(dx, dy);
        } else if (!this.inBrowser) {
            if (dy !== 0) this.moveMainMenuSelection(dy);
        }
    }

    handleInputSelect() {
        if (this.inSystemConfig) {
            if (this.isDisplayMode) {
                if (!this.canInteract(this.inputCooldown)) return;
                this.toggleDisplayMode();
                return;
            } else {
                if (!this.canInteract(this.navCooldown)) return;
                this.lastInputTime = performance.now();
                this.selectSystemConfigOption();
                return;
            }
        } else if (!this.inBrowser) {
            if (!this.canInteract(this.inputCooldown)) return;
            this.lastInputTime = performance.now();
            this.audio.play('select');
            if (this.selectedIndex === 0) {
                this.startBrowserTransition();
            } else if (this.selectedIndex === 1) {
                this.startSystemConfigTransition();
            } else if (this.selectedIndex === 2) {
                this.startGamesTransition();
            }
        }
    }

    handleInputBack() {
        if (this.inSystemConfig) {
            if (this.isDisplayMode) {
                if (!this.canInteract(this.inputCooldown)) return;
                this.toggleDisplayMode();
                return;
            }
            if (this.isAdjustingClock) {
                if (!this.canInteract(this.navCooldown)) return;
                this.lastInputTime = performance.now();
                this.stopClockAdjustment();
            } else if (this.isAdjustingScreen) {
                if (!this.canInteract(this.navCooldown)) return;
                this.lastInputTime = performance.now();
                this.stopScreenAdjustment();
            } else {
                if (!this.canInteract(this.inputCooldown)) return;
                this.lastInputTime = performance.now();
                this.exitSystemConfig();
            }
        } else if (this.inBrowser) {
            if (!this.canInteract(this.inputCooldown)) return;
            this.lastInputTime = performance.now();
            this.exitBrowser();
        }
    }

    moveMainMenuSelection(dir) {
        let next = this.selectedIndex + dir;
        if (next < 0) next = this.menuItems.length - 1;
        if (next >= this.menuItems.length) next = 0;
        this.setSelection(next);
    }

    setSelection(index) {
        if (this.selectedIndex === index) return;
        this.menuItems[this.selectedIndex].classList.remove('selected');
        this.selectedIndex = index;
        this.menuItems[this.selectedIndex].classList.add('selected');
        this.audio.play('navigate');
    }

    startSystemConfigTransition() {
        this.isTransitioning = true;
        this.uiLayer.style.opacity = '0';
        this.uiLayer.style.pointerEvents = 'none';

        // Pre-show the System Config layer so the fade feels smooth instead of popping in
        this.configLayer.style.display = 'flex';
        this.configLayer.style.opacity = '0';
        this.configLayer.style.pointerEvents = 'none';

        const startTime = performance.now();
        const duration = CONFIG.TIMING.TRANSITION_DURATION_UI;

        const animateTransition = (now) => {
            const elapsed = now - startTime;
            this.systemConfigTransitionTime = Math.min(1, elapsed / duration);

            if (this.systemConfigTransitionTime < 1) {
                requestAnimationFrame(animateTransition);
            } else {
                this.inSystemConfig = true;
                this.isTransitioning = false;
                // Finalize visibility and interactivity after shader/UI transition
                requestAnimationFrame(() => {
                    this.configLayer.style.opacity = '1';
                    this.configLayer.style.pointerEvents = 'auto';
                });
            }
        };
        requestAnimationFrame(animateTransition);
    }

    exitSystemConfig() {
        if (!this.inSystemConfig || this.isTransitioning) return;
        this.audio.play('select');
        this.isTransitioning = true;
        
        // Ensure display mode is off when exiting
        if (this.isDisplayMode) {
            this.isDisplayMode = false;
            this.configLayer.classList.remove('display-mode');
        }
        
        this.configLayer.style.opacity = '0';
        this.configLayer.style.pointerEvents = 'none';

        const startTime = performance.now();
        const duration = CONFIG.TIMING.TRANSITION_DURATION_UI;

        const animateTransition = (now) => {
            const elapsed = now - startTime;
            this.systemConfigTransitionTime = 1 - Math.min(1, elapsed / duration);

            if (this.systemConfigTransitionTime > 0) {
                requestAnimationFrame(animateTransition);
            } else {
                this.inSystemConfig = false;
                this.isTransitioning = false;
                this.configLayer.style.display = 'none';
                this.uiLayer.style.opacity = '1';
                this.uiLayer.style.pointerEvents = 'auto';
            }
        };
        requestAnimationFrame(animateTransition);
    }

    startBrowserTransition() {
        this._openBrowserMode = 'browser';
        this._populateBrowserMode();
        this.isTransitioning = true;
        this.uiLayer.style.opacity = '0';
        this.uiLayer.style.pointerEvents = 'none';
        
        // Fade out ambience
        this.audio.stopAmbient(CONFIG.TIMING.REENTRY_FLYIN_DURATION);

        const startTime = performance.now();
        const duration = CONFIG.TIMING.TRANSITION_DURATION_BROWSER;

        const animateTransition = (now) => {
            const elapsed = now - startTime;
            this.browserTransitionTime = Math.min(1, elapsed / duration);

            if (this.browserTransitionTime < 1) {
                requestAnimationFrame(animateTransition);
            } else {
                this.finishBrowserTransition();
            }
        };
        requestAnimationFrame(animateTransition);
    }

    startGamesTransition() {
        this._openBrowserMode = 'games';
        this._populateBrowserMode();
        this.isTransitioning = true;
        this.uiLayer.style.opacity = '0';
        this.uiLayer.style.pointerEvents = 'none';

        // Play UI sound and stop ambient sound for transition
        this.audio.play('navigate');
        this.audio.stopAmbient(CONFIG.TIMING.REENTRY_FLYIN_DURATION);

        const startTime = performance.now();
        const duration = CONFIG.TIMING.TRANSITION_DURATION_BROWSER;

        const animateTransition = (now) => {
            const elapsed = now - startTime;
            this.browserTransitionTime = Math.min(1, elapsed / duration);

            if (this.browserTransitionTime < 1) {
                requestAnimationFrame(animateTransition);
            } else {
                this.finishBrowserTransition();
            }
        };
        requestAnimationFrame(animateTransition);
    }

    async _populateBrowserMode() {
        // Ensure browser layer is ready and set content based on mode
        const browserContent = document.querySelector('#browser-layer .browser-content');
        if (!browserContent) return;
        const gameListEl = browserContent.querySelector('.game-list');
        const noData = browserContent.querySelector('.no-data-msg');
        if (!gameListEl || !noData) return;

        // Simple playable mini-games collection (expanded)
        const playableGames = [
            { id: 'pong', title: 'Pong', region: 'Demo', size: '0KB' },
            { id: 'snake', title: 'Snake', region: 'Demo', size: '0KB' },
            { id: 'breakout', title: 'Breakout', region: 'Demo', size: '0KB' },
            { id: 'asteroids', title: 'Asteroids', region: 'Demo', size: '0KB' },
            { id: 'gran-t', title: 'Gran Turismo (Web)', region: 'Forkphorus', size: 'Embed' },
            { id: 'vectoid', title: 'Vectoid 3D (Web)', region: 'Turbowarp', size: 'Embed' },
            { id: 'sonic', title: 'Sonic the Hedgehog', region: 'RetroGames', size: 'Embed' },
            { id: 'browser-mode', title: 'Browser (No Games)', region: '', size: '' }
        ];

        gameListEl.innerHTML = '';

        if (this._openBrowserMode === 'games') {
            playableGames.forEach((g, idx) => {
                // Skip the "browser-mode" entry for the games list
                if (g.id === 'browser-mode') return;

                const div = document.createElement('div');
                div.className = 'game-entry';
                div.tabIndex = 0;
                div.dataset.index = idx;
                div.dataset.gameId = g.id;
                div.innerHTML = `<div class="title">${g.title}</div><div class="meta">${g.region} • ${g.size}</div>`;

                div.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    this.audio.play('select');

                    // Brief highlight
                    const prev = div.style.background;
                    div.style.background = 'rgba(0,210,255,0.06)';
                    setTimeout(() => div.style.background = prev, 200);

                    // Launch game overlay
                    await this.launchGame(g.id);
                });

                gameListEl.appendChild(div);
            });

            gameListEl.style.display = 'flex';
            noData.style.display = 'none';
        } else {
            // browser mode (no games)
            gameListEl.style.display = 'none';
            noData.style.display = 'block';
            gameListEl.innerHTML = '';
        }
    }

    exitBrowser() {
        if (!this.inBrowser || this.isTransitioning) return;
        this.audio.play('select');
        
        this.isTransitioning = true;
        this.inBrowser = false;

        // Hide browser UI
        this.browserLayer.style.opacity = '0';
        this.browserLayer.style.pointerEvents = 'none';

        // Reset shader transition states immediately as UI covers the pop
        this.browserTransitionTime = 0;
        
        // Clear games list content if present
        const gameListEl = document.querySelector('#browser-layer .game-list');
        if (gameListEl) gameListEl.innerHTML = '';

        // Replay sequence:
        // 1. Play intro-end sound
        this.audio.play('intro-end');
        
        // 2. Setup timing for fly-in
        this.reentryStartTime = performance.now();
        this.isReentering = true;
        this.menuStarted = false; 
        
        // Ensure main UI is hidden while re-entering
        this.uiLayer.style.opacity = '0';
        this.uiLayer.style.pointerEvents = 'none';
        
        setTimeout(() => {
            this.browserLayer.style.display = 'none';
            this.isTransitioning = false;
        }, 1000);
    }

    // Game overlay helper: creates an absolute container over the browser layer for playing games
    async launchGame(gameId) {
        // prevent multiple launches
        if (this._gameOverlayActive) return;
        this._gameOverlayActive = true;

        // create overlay
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.zIndex = '60';
        overlay.style.display = 'flex';
        overlay.style.justifyContent = 'center';
        overlay.style.alignItems = 'center';
        overlay.style.background = 'linear-gradient(180deg, rgba(0,0,0,0.6), rgba(0,0,0,0.9))';
        document.body.appendChild(overlay);

        // small close hint
        const closeHint = document.createElement('div');
        closeHint.textContent = 'Press Back / Escape to exit';
        closeHint.style.position = 'absolute';
        closeHint.style.top = '14px';
        closeHint.style.left = '14px';
        closeHint.style.color = 'rgba(255,255,255,0.8)';
        closeHint.style.fontSize = '14px';
        overlay.appendChild(closeHint);

        // container for game canvas
        const container = document.createElement('div');
        container.style.width = '92%';
        container.style.height = '82%';
        container.style.maxWidth = '1200px';
        container.style.maxHeight = '800px';
        container.style.background = '#001018';
        container.style.border = '2px solid rgba(255,255,255,0.06)';
        container.style.borderRadius = '8px';
        container.style.overflow = 'hidden';
        overlay.appendChild(container);

        // load game module or embed dynamically
        let gameHandle = null;
        try {
            if (gameId === 'pong') {
                const mod = await import('./games/Pong.js');
                gameHandle = await mod.startPong(container, () => close());
            } else if (gameId === 'snake') {
                const mod = await import('./games/Snake.js');
                gameHandle = await mod.startSnake(container, () => close());
            } else if (gameId === 'breakout') {
                const mod = await import('./games/Breakout.js');
                gameHandle = await mod.startBreakout(container, () => close());
            } else if (gameId === 'asteroids') {
                const mod = await import('./games/Asteroids.js');
                gameHandle = await mod.startAsteroids(container, () => close());
            } else if (gameId === 'gran-t') {
                // Embed Forkphorus / Scratch player page in an iframe for Gran Turismo demo
                const iframe = document.createElement('iframe');
                iframe.src = 'https://forkphorus.github.io/app.html?id=1135084294';
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.border = '0';
                iframe.style.background = 'transparent';
                iframe.allow = 'fullscreen';
                container.appendChild(iframe);

                // Provide a simple stop handler to remove iframe on close
                gameHandle = {
                    stop: () => {
                        try { iframe.remove(); } catch (e) {}
                    }
                };
            } else if (gameId === 'vectoid') {
                // Embed Turbowarp (Vectoid 3D) in an iframe
                const iframe = document.createElement('iframe');
                iframe.src = 'https://turbowarp.org/670754400/embed';
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.border = '0';
                iframe.style.background = 'transparent';
                iframe.allow = 'fullscreen';
                container.appendChild(iframe);

                gameHandle = {
                    stop: () => {
                        try { iframe.remove(); } catch (e) {}
                    }
                };
            } else if (gameId === 'sonic') {
                // Embed RetroGames Sonic the Hedgehog
                const iframe = document.createElement('iframe');
                iframe.src = 'https://www.retrogames.cc/embed/30899-sonic-the-hedgehog-usa-europe.html';
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.border = '0';
                iframe.style.background = 'transparent';
                iframe.allow = 'cross-origin-isolated';
                iframe.allowFullscreen = true;
                iframe.setAttribute('allowfullscreen', 'true');
                iframe.setAttribute('webkitallowfullscreen', 'true');
                iframe.setAttribute('mozallowfullscreen', 'true');
                iframe.setAttribute('scrolling', 'no');
                container.appendChild(iframe);

                gameHandle = {
                    stop: () => {
                        try { iframe.remove(); } catch (e) {}
                    }
                };
            } else {
                // unknown game
                container.innerHTML = '<div style="color:#fff;padding:20px;">Game not available.</div>';
            }
        } catch (e) {
            console.error('Failed to start game', e);
            container.innerHTML = '<div style="color:#fff;padding:20px;">Failed to start game.</div>';
        }

        const onKey = (e) => {
            if (e.key === 'Escape' || e.key === 'Backspace') {
                close();
            }
        };
        window.addEventListener('keydown', onKey);

        const close = () => {
            if (!this._gameOverlayActive) return;
            window.removeEventListener('keydown', onKey);
            try { if (gameHandle && gameHandle.stop) gameHandle.stop(); } catch(e){}
            overlay.remove();
            this._gameOverlayActive = false;
        };

        // return an object so callers could close programmatically
        return { close };
    }

    finishBrowserTransition() {
        this.inBrowser = true;
        this.isTransitioning = false;
        this.browserLayer.style.display = 'flex';
        // Force reflow
        this.browserLayer.offsetHeight;
        // Populate the content for the active browser mode (games or browser)
        this._populateBrowserMode();
        this.browserLayer.style.opacity = '1';
        this.browserLayer.style.pointerEvents = 'auto';
    }

    startLoop() {
        // Init UI for default screen size
        this.updateScreenSizeUI();

        const loop = (t) => {
            if (!this.startTime) {
                // Check for inactivity at the start
                if (!this.inactivityTriggered && t - this.appInitTime > CONFIG.TIMING.INACTIVITY_TRIGGER_MS) {
                    this.inactivityTriggered = true;
                    if (this.inactivityPrompt) {
                        this.inactivityPrompt.style.display = 'block';
                        // Use a small delay for the opacity transition
                        requestAnimationFrame(() => {
                            this.inactivityPrompt.style.opacity = '1';
                        });
                        // Audio context might be suspended until interaction, but init handles it
                        this.audio.init().then(() => {
                            this.audio.play('blip');
                        }).catch(() => {});
                    }
                }
                // Show a black screen or simple prompt state before start
                this.renderer.render(0, null, 0, 0, 0);
                requestAnimationFrame(loop);
                return;
            }

            const elapsed = t - this.startTime;
            const introTime = elapsed / 1000;



            // Trigger intro start sound
            if (!this.introStartPlayed) {
                this.audio.play('intro-start');
                this.introStartPlayed = true;
            }

            // Trigger intro end (transition) sound - adjusted for faster intro
            if (introTime >= CONFIG.TIMING.INTRO_SOUND_END_TRIGGER && !this.introEndPlayed) {
                this.audio.play('intro-end');
                this.introEndPlayed = true;
            }

            // Handle Menu Enter Anim Logic (Re-triggerable)
            let menuEnterAnim = 0;
            if (this.isReentering) {
                const reElapsed = (t - this.reentryStartTime) / 1000;
                menuEnterAnim = Math.max(0, Math.min(1, (reElapsed - CONFIG.TIMING.REENTRY_FLYIN_DELAY) / CONFIG.TIMING.REENTRY_FLYIN_DURATION));
                
                if (reElapsed >= CONFIG.TIMING.REENTRY_TOTAL_TIMEOUT && !this.menuStarted) {
                    this.menuStarted = true;
                    this.isReentering = false;
                    this.audio.startAmbient();
                    this.uiLayer.style.opacity = '1';
                    this.uiLayer.style.pointerEvents = 'auto';
                }
            } else {
                menuEnterAnim = Math.max(0, Math.min(1, (introTime - CONFIG.TIMING.INTRO_FLYIN_START) / CONFIG.TIMING.REENTRY_FLYIN_DURATION));

                if (introTime >= (CONFIG.TIMING.INTRO_FLYIN_START + CONFIG.TIMING.REENTRY_FLYIN_DURATION) && !this.menuStarted) {
                    this.menuStarted = true;
                    this.audio.startAmbient();
                    this.uiLayer.classList.add('active');
                    this.uiLayer.style.visibility = 'visible';
                    this.uiLayer.style.transition = `opacity ${CONFIG.TIMING.UI_FADE_DURATION / 1000}s ease-out`;
                    this.uiLayer.style.opacity = '1';
                    this.uiLayer.style.pointerEvents = 'auto';
                }
            }

            const now = new Date();
            const clockData = {
                h: now.getHours() % 12,
                m: now.getMinutes(),
                s: now.getSeconds() + now.getMilliseconds() / 1000
            };
            
            // Update live clock in UI if in system config
            if (this.inSystemConfig) {
                const activeTime = this.isAdjustingClock ? this.customClock : now;
                const nowText = activeTime.toLocaleTimeString(CONFIG.UI.CLOCK_TIME_FORMAT, { hour12: true });
                const nowDate = activeTime.toLocaleDateString(CONFIG.UI.CLOCK_DATE_FORMAT);
                
                // Update top headers
                const timeDisplays = document.querySelectorAll('.time-text');
                const dateDisplays = document.querySelectorAll('.config-date-top');
                timeDisplays.forEach(el => el.textContent = nowText);
                dateDisplays.forEach(el => el.textContent = nowDate);

                // Update clock adjustment specific UI
                if (!this.isAdjustingClock) {
                    this.updateClockUI();
                } else {
                    // Tick seconds if adjusting but not second field? Actually usually it pauses when adjusting.
                    // We'll keep it static during adjustment for UX.
                }
            }

            // Update display mode transition value with smoother easing
            const targetDisplay = this.isDisplayMode ? 1 : 0;
            const displayDiff = targetDisplay - this.displayModeTransition;
            if (Math.abs(displayDiff) > 0.0001) {
                // Using a spring-like or cubic-like approach for smoother movement
                this.displayModeTransition += displayDiff * 0.065;
            } else {
                this.displayModeTransition = targetDisplay;
            }

            // Apply easing to transitions for shader rendering
            const easedDisplay = this.displayModeTransition * this.displayModeTransition * (3.0 - 2.0 * this.displayModeTransition);
            const easedBrowser = this.browserTransitionTime * this.browserTransitionTime * (3.0 - 2.0 * this.browserTransitionTime);
            const easedConfig = this.systemConfigTransitionTime * this.systemConfigTransitionTime * (3.0 - 2.0 * this.systemConfigTransitionTime);

            this.renderer.render(t, clockData, introTime, menuEnterAnim, easedBrowser, easedConfig, easedDisplay);
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }
}

new PS2App();
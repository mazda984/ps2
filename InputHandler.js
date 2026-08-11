import { CONFIG } from './Config.js';

/**
 * Advanced InputHandler that manages Keyboard, Gamepad, and Touch inputs.
 * Features unified action mapping and professional-grade key repeating.
 */
export class InputHandler {
    constructor(callbacks) {
        this.onMove = callbacks.onMove;
        this.onSelect = callbacks.onSelect;
        this.onBack = callbacks.onBack;
        this.onOptions = callbacks.onOptions;

        this.touchStart = { x: 0, y: 0 };
        this.activeKeys = new Set();
        this.repeatTimers = {};
        
        // Gamepad state
        this.gamepads = {};
        this.prevGamepadState = {};
        
        this.actions = {
            UP: 'UP',
            DOWN: 'DOWN',
            LEFT: 'LEFT',
            RIGHT: 'RIGHT',
            SELECT: 'SELECT',
            BACK: 'BACK',
            OPTIONS: 'OPTIONS'
        };

        this.keyMap = {
            'ArrowUp': this.actions.UP,
            'w': this.actions.UP,
            'ArrowDown': this.actions.DOWN,
            's': this.actions.DOWN,
            'ArrowLeft': this.actions.LEFT,
            'a': this.actions.LEFT,
            'ArrowRight': this.actions.RIGHT,
            'd': this.actions.RIGHT,
            'Enter': this.actions.SELECT,
            ' ': this.actions.SELECT,
            'Escape': this.actions.BACK,
            'Backspace': this.actions.BACK,
            'v': this.actions.OPTIONS,
            'o': this.actions.OPTIONS
        };

        this.init();
    }

    init() {
        window.addEventListener('keydown', (e) => this.handleKeyDown(e));
        window.addEventListener('keyup', (e) => this.handleKeyUp(e));
        
        // Touch events
        window.addEventListener('touchstart', (e) => {
            this.touchStart.x = e.touches[0].clientX;
            this.touchStart.y = e.touches[0].clientY;
        }, { passive: true });

        window.addEventListener('touchend', (e) => this.handleTouchEnd(e), { passive: true });

        // Gamepad API
        window.addEventListener('gamepadconnected', (e) => {
            console.log("Gamepad connected:", e.gamepad.id);
            this.gamepads[e.gamepad.index] = e.gamepad;
        });
        window.addEventListener('gamepaddisconnected', (e) => {
            delete this.gamepads[e.gamepad.index];
            delete this.prevGamepadState[e.gamepad.index];
        });

        // Start polling for Gamepad inputs
        this.pollGamepad();
    }

    handleKeyDown(e) {
        const action = this.keyMap[e.key];
        if (!action) return;
        
        e.preventDefault();
        
        if (!this.activeKeys.has(e.key)) {
            this.activeKeys.add(e.key);
            this.triggerAction(action);
            
            // Set up repetition for navigation keys
            if ([this.actions.UP, this.actions.DOWN, this.actions.LEFT, this.actions.RIGHT].includes(action)) {
                this.startRepeat(e.key, action);
            }
        }
    }

    handleKeyUp(e) {
        this.activeKeys.delete(e.key);
        this.stopRepeat(e.key);
    }

    startRepeat(key, action) {
        this.stopRepeat(key);
        this.repeatTimers[key] = setTimeout(() => {
            this.repeatTimers[key] = setInterval(() => {
                this.triggerAction(action);
            }, CONFIG.INPUT.KEY_REPEAT_RATE);
        }, CONFIG.INPUT.KEY_REPEAT_DELAY);
    }

    stopRepeat(key) {
        if (this.repeatTimers[key]) {
            clearTimeout(this.repeatTimers[key]);
            clearInterval(this.repeatTimers[key]);
            delete this.repeatTimers[key];
        }
    }

    handleTouchEnd(e) {
        const touchEnd = {
            x: e.changedTouches[0].clientX,
            y: e.changedTouches[0].clientY
        };
        
        const dx = touchEnd.x - this.touchStart.x;
        const dy = touchEnd.y - this.touchStart.y;
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);

        if (Math.max(absX, absY) > CONFIG.INPUT.TOUCH_THRESHOLD) {
            if (absX > absY) {
                this.triggerAction(dx > 0 ? this.actions.RIGHT : this.actions.LEFT);
            } else {
                this.triggerAction(dy > 0 ? this.actions.DOWN : this.actions.UP);
            }
        }
    }

    triggerAction(action) {
        switch(action) {
            case this.actions.UP: this.onMove(0, -1); break;
            case this.actions.DOWN: this.onMove(0, 1); break;
            case this.actions.LEFT: this.onMove(-1, 0); break;
            case this.actions.RIGHT: this.onMove(1, 0); break;
            case this.actions.SELECT: this.onSelect(); break;
            case this.actions.BACK: this.onBack(); break;
            case this.actions.OPTIONS: if (this.onOptions) this.onOptions(); break;
        }
    }

    pollGamepad() {
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (const gp of gamepads) {
            if (!gp) continue;

            const prevState = this.prevGamepadState[gp.index] || { buttons: [], axes: [] };
            const currentState = {
                buttons: gp.buttons.map(b => b.pressed),
                axes: gp.axes.map(a => a)
            };

            // D-Pad and Face Buttons
            // Cross (0), Circle (1), Square (2), Triangle (3)
            // D-Pad Up (12), Down (13), Left (14), Right (15)
            const mappings = [
                { idx: 12, action: this.actions.UP },
                { idx: 13, action: this.actions.DOWN },
                { idx: 14, action: this.actions.LEFT },
                { idx: 15, action: this.actions.RIGHT },
                { idx: 0,  action: this.actions.SELECT },
                { idx: 1,  action: this.actions.BACK },
                { idx: 3,  action: this.actions.OPTIONS }
            ];

            mappings.forEach(m => {
                if (currentState.buttons[m.idx] && !prevState.buttons[m.idx]) {
                    this.triggerAction(m.action);
                }
            });

            // Analog Stick (Left Stick)
            const deadzone = 0.5;
            const checkAxis = (axisIdx, negAction, posAction) => {
                const val = currentState.axes[axisIdx];
                const prevVal = prevState.axes[axisIdx] || 0;
                
                if (val < -deadzone && prevVal >= -deadzone) this.triggerAction(negAction);
                if (val > deadzone && prevVal <= deadzone) this.triggerAction(posAction);
            };

            checkAxis(1, this.actions.UP, this.actions.DOWN);
            checkAxis(0, this.actions.LEFT, this.actions.RIGHT);

            this.prevGamepadState[gp.index] = currentState;
        }
        
        // Use configurable polling rate instead of tying to frame rate
        setTimeout(() => this.pollGamepad(), CONFIG.INPUT.GAMEPAD_POLLING_RATE);
    }
}
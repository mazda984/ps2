export const CONFIG = {
    ASSETS: {
        SOUNDS: {
            AMBIENT: '/ps2-ambient.mp3',
            NAVIGATE: '/ps2-navigate.mp3',
            SUB_NAVIGATE: '/sub-menu-navigate.mp3',
            SELECT: '/ps2-select.mp3',
            INTRO_START: '/intro-start.mp3',
            INTRO_END: '/intro-end.mp3',
            BLIP: '/ps2-blip.mp3',
            DISPLAY_IN: '/display-in.mp3',
            DISPLAY_OUT: '/display-out.mp3'
        },
        TEXTURES: {
            TOWER: '/tower_texture.png'
        }
    },
    TIMING: {
        INTRO_TOTAL_DURATION: 10000,
        INTRO_SOUND_END_TRIGGER: 5.5,
        INTRO_FLYIN_START: 7.2,
        TRANSITION_DURATION_UI: 1000,
        TRANSITION_DURATION_BROWSER: 2000,
        REENTRY_FLYIN_DELAY: 1.5,
        REENTRY_FLYIN_DURATION: 2.0,
        REENTRY_TOTAL_TIMEOUT: 3.5,
        INACTIVITY_TRIGGER_MS: 5000,
        UI_FADE_DURATION: 2000
    },
    INPUT: {
        COOLDOWN_DEFAULT: 900,
        COOLDOWN_NAV: 150,
        TOUCH_THRESHOLD: 40,
        KEY_REPEAT_DELAY: 400,
        KEY_REPEAT_RATE: 100,
        GAMEPAD_POLLING_RATE: 16 // ms
    },
    RENDER: {
        SCALE: 0.75,
        GRAIN_STRENGTH: 0.025,
        CHROMATIC_STRENGTH: 0.012
    },
    AUDIO: {
        REVERB: {
            DURATION: 4.0,
            DECAY: 4.0,
            GAIN: 0.4,
            FILTER_FREQ: 3200
        },
        VOLUMES: {
            MASTER: 1.0,
            AMBIENT: 0.35,
            NAVIGATE: 0.45,
            SELECT: 0.6,
            BLIP: 0.4,
            DISPLAY: 0.8
        },
        REVERB_SENDS: {
            DEFAULT: 0.35,
            UI: 0.7,
            AMBIENT: 0.3
        }
    },
    COLORS: {
        ORB_PALETTE: [
            [0.1, 0.9, 0.4], // Green
            [0.9, 0.2, 0.5], // Pink
            [0.9, 0.6, 0.1], // Orange
            [0.1, 0.5, 0.9], // Cyan
            [0.6, 0.1, 0.9], // Purple
            [0.1, 0.9, 0.7], // Teal
            [0.9, 0.9, 1.0]  // White
        ],
        ORB_THEME_FINAL: [0.3, 0.7, 1.0]
    },
    UI: {
        CLOCK_DATE_FORMAT: 'en-GB',
        CLOCK_TIME_FORMAT: 'en-US',
        SCREEN_SIZES: ['4:3', 'Full', '16:9']
    }
};
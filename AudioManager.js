import { CONFIG } from './Config.js';

export class AudioManager {
    constructor() {
        this.ctx = null;
        this.sounds = {};
        this.initialized = false;
        this.reverbNode = null;
        this.masterGain = null;
    }

    createImpulseResponse(duration, decay) {
        const sampleRate = this.ctx.sampleRate;
        const length = sampleRate * duration;
        const impulse = this.ctx.createBuffer(2, length, sampleRate);
        const left = impulse.getChannelData(0);
        const right = impulse.getChannelData(1);

        // More sophisticated reverb: Pre-delay and denser diffusion
        const preDelay = Math.floor(sampleRate * 0.015); 
        for (let i = 0; i < length; i++) {
            if (i < preDelay) {
                left[i] = right[i] = 0;
                continue;
            }
            const n = (i - preDelay) / (length - preDelay);
            const multi = Math.pow(1 - n, decay);
            // Add some "jitter" to the noise for a more natural room feel
            const jitter = (Math.sin(i * 0.1) * 0.1);
            left[i] = (Math.random() * 2 - 1 + jitter) * multi;
            right[i] = (Math.random() * 2 - 1 + jitter) * multi;
        }
        return impulse;
    }

    async init() {
        if (this.initialized) return;
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.voiceCount = {}; // For limiting overlapping sounds
        
        // --- MASTER CHAIN ---
        // 1. Master Gain
        this.masterGain = this.ctx.createGain();
        
        // 2. Warmth EQ (Analog feel)
        this.lowShelf = this.ctx.createBiquadFilter();
        this.lowShelf.type = 'lowshelf';
        this.lowShelf.frequency.value = 220;
        this.lowShelf.gain.value = 3.0;

        this.highShelf = this.ctx.createBiquadFilter();
        this.highShelf.type = 'highshelf';
        this.highShelf.frequency.value = 8000;
        this.highShelf.gain.value = -2.0;

        // 3. Final Limiter
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.setValueAtTime(-1.0, this.ctx.currentTime);
        this.limiter.knee.setValueAtTime(0, this.ctx.currentTime);
        this.limiter.ratio.setValueAtTime(20, this.ctx.currentTime);
        this.limiter.attack.setValueAtTime(0.001, this.ctx.currentTime);
        this.limiter.release.setValueAtTime(0.1, this.ctx.currentTime);

        this.masterGain.connect(this.lowShelf);
        this.lowShelf.connect(this.highShelf);
        this.highShelf.connect(this.limiter);
        this.limiter.connect(this.ctx.destination);

        // --- EFFECTS BUS ---
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this.createImpulseResponse(CONFIG.AUDIO.REVERB.DURATION, CONFIG.AUDIO.REVERB.DECAY);
        
        this.reverbGain = this.ctx.createGain();
        this.reverbGain.gain.value = CONFIG.AUDIO.REVERB.GAIN;
        
        this.reverbFilter = this.ctx.createBiquadFilter();
        this.reverbFilter.type = 'lowpass';
        this.reverbFilter.frequency.value = CONFIG.AUDIO.REVERB.FILTER_FREQ;

        // Voice Submix (Compressor for UI)
        this.submix = this.ctx.createDynamicsCompressor();
        this.submix.threshold.setValueAtTime(-18, this.ctx.currentTime);
        this.submix.knee.setValueAtTime(12, this.ctx.currentTime);
        this.submix.ratio.setValueAtTime(4, this.ctx.currentTime);

        this.reverbNode.connect(this.reverbFilter);
        this.reverbFilter.connect(this.reverbGain);
        this.reverbGain.connect(this.submix);
        this.submix.connect(this.masterGain);
        
        const load = async (name, url) => {
            try {
                const res = await fetch(url);
                const buf = await res.arrayBuffer();
                this.sounds[name] = await this.ctx.decodeAudioData(buf);
            } catch (e) {
                console.warn(`Failed to load sound: ${name}`, e);
            }
        };

        await Promise.all([
            load('ambient', CONFIG.ASSETS.SOUNDS.AMBIENT),
            load('navigate', CONFIG.ASSETS.SOUNDS.NAVIGATE),
            load('sub-navigate', CONFIG.ASSETS.SOUNDS.SUB_NAVIGATE),
            load('select', CONFIG.ASSETS.SOUNDS.SELECT),
            load('intro-start', CONFIG.ASSETS.SOUNDS.INTRO_START),
            load('intro-end', CONFIG.ASSETS.SOUNDS.INTRO_END),
            load('blip', CONFIG.ASSETS.SOUNDS.BLIP),
            load('display-in', CONFIG.ASSETS.SOUNDS.DISPLAY_IN),
            load('display-out', CONFIG.ASSETS.SOUNDS.DISPLAY_OUT)
        ]);
        
        this.initialized = true;
    }

    async startAmbient() {
        if (!this.initialized || this.ambientSource) return;

        if (this.ctx.state === 'suspended') {
            await this.ctx.resume();
        }
        
        this.ambientSource = this.ctx.createBufferSource();
        this.ambientSource.buffer = this.sounds['ambient'];
        this.ambientSource.loop = true;
        
        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.setValueAtTime(0, this.ctx.currentTime);
        // Smoother exponential fade-in
        this.ambientGain.gain.exponentialRampToValueAtTime(CONFIG.AUDIO.VOLUMES.AMBIENT, this.ctx.currentTime + 4.5);
        
        this.ambientSource.connect(this.ambientGain);
        this.ambientGain.connect(this.masterGain);
        
        const ambientReverbSend = this.ctx.createGain();
        ambientReverbSend.gain.value = CONFIG.AUDIO.REVERB_SENDS.AMBIENT;
        this.ambientGain.connect(ambientReverbSend);
        ambientReverbSend.connect(this.reverbNode);

        this.ambientSource.start();
    }

    stopAmbient(fadeTime = 2) {
        if (!this.ambientSource) return;
        const gain = this.ambientGain;
        const source = this.ambientSource;
        
        // Track the source we are stopping to prevent race conditions
        this.ambientSource = null;
        this.ambientGain = null;

        try {
            gain.gain.setValueAtTime(gain.gain.value, this.ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.001, this.ctx.currentTime + fadeTime);
            source.stop(this.ctx.currentTime + fadeTime);
        } catch (e) {
            console.warn("Error stopping ambient sound", e);
        }
    }

    async play(name, volume = CONFIG.AUDIO.VOLUMES.MASTER) {
        if (!this.initialized || !this.sounds[name]) return;
        
        // Reliability: Resume context if suspended (browser policy)
        if (this.ctx.state === 'suspended') {
            await this.ctx.resume();
        }

        // Voice Limiting: Prevent "phasing" and browser lag from mashing buttons
        const now = this.ctx.currentTime;
        if (this.voiceCount[name] && now - this.voiceCount[name] < 0.05) {
            return; // Throttle triggers of the same sound
        }
        this.voiceCount[name] = now;

        const s = this.ctx.createBufferSource();
        s.buffer = this.sounds[name];
        
        const g = this.ctx.createGain();
        let baseVol = volume;
        
        // Sound-specific balancing from Config
        if (name === 'navigate') baseVol *= CONFIG.AUDIO.VOLUMES.NAVIGATE;
        if (name === 'sub-navigate') baseVol *= CONFIG.AUDIO.VOLUMES.NAVIGATE * 0.8;
        if (name === 'select') baseVol *= CONFIG.AUDIO.VOLUMES.SELECT;
        if (name === 'blip') baseVol *= CONFIG.AUDIO.VOLUMES.BLIP;
        if (name.includes('display')) baseVol *= CONFIG.AUDIO.VOLUMES.DISPLAY;
        
        // Refinement: Sample-accurate scheduling with tiny fade-in to avoid pops
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(baseVol, now + 0.005);
        
        s.connect(g);
        g.connect(this.submix);
        
        // Sophisticated Reverb Send
        const send = this.ctx.createGain();
        const sendAmount = (name === 'navigate' || name === 'sub-navigate' || name === 'select') 
            ? CONFIG.AUDIO.REVERB_SENDS.UI 
            : CONFIG.AUDIO.REVERB_SENDS.DEFAULT;
            
        send.gain.setValueAtTime(sendAmount, now);
        g.connect(send);
        send.connect(this.reverbNode);
        
        s.start(now);

        // Cleanup tracking (optional, but good for long sounds)
        s.onended = () => {
            s.disconnect();
            g.disconnect();
            send.disconnect();
        };
    }
}
(function (global) {
  'use strict';

  const HNAIM = (global.HNAIM = global.HNAIM || {});

  let audioCtx = null;

  function getContext() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AudioCtx();
      } catch (_e) {
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(ctx, freq, startOffset, duration, volume, type, endFreq) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function play(soundName, prefs, awayActive) {
    if (!prefs || !prefs.soundsEnabled) return;
    if (awayActive && soundName !== 'test') return;
    const ctx = getContext();
    if (!ctx) return;

    const vol = Math.max(0.02, Math.min(0.8, (prefs.soundVolume || 0.35) * 0.45));

    try {
      switch (soundName) {
        case 'doorOpen':
          // Classic AIM-inspired warm creak + welcoming ascending chime
          playTone(ctx, 210, 0.0, 0.14, vol * 0.45, 'sawtooth', 330);
          playTone(ctx, 523.25, 0.11, 0.13, vol * 0.85, 'triangle');
          playTone(ctx, 659.25, 0.21, 0.14, vol * 0.9, 'triangle');
          playTone(ctx, 783.99, 0.31, 0.22, vol, 'sine');
          break;

        case 'doorSlam':
          // Classic AIM-inspired closing thud + descending two-note
          playTone(ctx, 440, 0.0, 0.1, vol * 0.7, 'triangle');
          playTone(ctx, 293.66, 0.09, 0.14, vol * 0.75, 'triangle');
          playTone(ctx, 130, 0.17, 0.12, vol * 0.95, 'square', 52);
          break;

        case 'imReceive':
          // Classic crisp AIM-like IM chime
          playTone(ctx, 783.99, 0.0, 0.11, vol * 0.85, 'triangle');
          playTone(ctx, 1046.5, 0.085, 0.18, vol * 0.95, 'sine');
          break;

        case 'imSend':
          // Quick crisp pop/ping
          playTone(ctx, 587.33, 0.0, 0.07, vol * 0.65, 'triangle');
          playTone(ctx, 880, 0.055, 0.11, vol * 0.7, 'sine');
          break;

        case 'offline':
        default:
          // Gentle Win98 ding
          playTone(ctx, 392, 0.0, 0.13, vol * 0.6, 'sine', 349.23);
          break;
      }
    } catch (_e) {
      // Audio playback blocked before user gesture; fail silently
    }
  }

  HNAIM.Sounds = { play };
})(globalThis);

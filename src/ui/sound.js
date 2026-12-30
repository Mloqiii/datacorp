// Quiet office music and small sounds, made in the browser. All original, and nothing to download.
const KEY = 'datacorp-sound', set = (() => { try { return { music: true, fx: true, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { music: true, fx: true }; } })();
let ctx, music, fx, timer, at = 0, step = 0;
const hz = n => 440 * 2 ** ((n - 69) / 12);
// Four slow chords, with a small tune that rests as often as it plays
const CHORDS = [[53, 60, 64, 69], [50, 57, 60, 65], [55, 58, 62, 67], [48, 58, 64, 67]], TUNE = [72, 0, 0, 76, 0, 74, 0, 0, 69, 0, 72, 0, 0, 0, 0, 0, 70, 0, 0, 74, 0, 72, 0, 0, 67, 0, 0, 70, 69, 0, 0, 0], BEAT = 0.42;
function note(out, n, when, long, loud, type = 'triangle') { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = hz(n); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + Math.min(0.04, long / 4)); g.gain.exponentialRampToValueAtTime(0.0004, when + long); o.connect(g).connect(out); o.start(when); o.stop(when + long + 0.05); }
function plan() {
  while (at < ctx.currentTime + 0.6) {
    const bar = (step / 8 | 0) % 4, i = step % 8; if (i === 0) CHORDS[bar].forEach((n, k) => note(music, n, at + k * 0.03, BEAT * 8.5, 0.1, 'sine')); if (i === 0 || i === 5) note(music, CHORDS[bar][0] - 12, at, BEAT * 3, 0.16, 'sine');
    const t = TUNE[step % 32]; if (t && (step / 32 | 0) % 3 !== 2) note(music, t, at, BEAT * 2.4, 0.07); at += BEAT; step++;
  }
}
const play = () => { if (!ctx || timer || !set.music || document.hidden) return; at = Math.max(at, ctx.currentTime + 0.1); plan(); timer = setInterval(plan, 200); };
const pause = () => { clearInterval(timer); timer = null; };
// Browsers only allow sound after a click, so signing in starts it
export function begin() { try { if (!ctx) { ctx = new AudioContext(); music = ctx.createGain(); fx = ctx.createGain(); const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1500; music.gain.value = 0.16; fx.gain.value = 0.2; music.connect(soft).connect(ctx.destination); fx.connect(ctx.destination); document.addEventListener('visibilitychange', () => document.hidden ? pause() : play()); } ctx.resume(); play(); } catch { ctx = null; } }
const SOUNDS = { mail: [[76, 0], [81, 0.11]], right: [[72, 0], [76, 0.09], [79, 0.18], [84, 0.27]], wrong: [[64, 0], [60, 0.14]], badge: [[79, 0], [84, 0.1], [88, 0.2]], day: [[60, 0], [67, 0.16], [72, 0.32], [76, 0.48]] };
export function sound(name) { if (!ctx || !set.fx) return; for (const [n, d] of SOUNDS[name]) note(fx, n, ctx.currentTime + d, 0.4, 0.5); }
export const isOn = k => set[k];
export function toggle(k) { set[k] = !set[k]; try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* the choice lasts until the page closes */ } if (k === 'music') set.music ? play() : pause(); return set[k]; }

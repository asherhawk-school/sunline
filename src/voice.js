// Spoken directions with the browser's own speech engine. Nothing is sent
// anywhere. Off until the player turns it on in Settings.

// Turn HUD text into something that reads naturally aloud.
export function spoken(title) {
  return String(title)
    .replace(/\s+[−-]\d+$/, '')
    .replace(/\s*·\s*/g, ', ')
    .replace(/(\d+) ft\b/g, '$1 feet')
    .replace(/(\d+) mph\b/g, '$1 miles per hour')
    .replace(/(\d+) s gap\b/g, '$1 second gap')
    .replace(/\s+/g, ' ')
    .trim();
}
// Distances count down every frame. Compare instructions without numbers so
// each one is said once, then again only when it changes.
export const meaning = (title) => spoken(title).replace(/[\d.]+/g, '#');

export class Voice {
  constructor(clock = () => performance.now()) {
    this.clock = clock;
    this.supported =
      typeof globalThis.speechSynthesis !== 'undefined' &&
      typeof globalThis.SpeechSynthesisUtterance !== 'undefined';
    this.enabled = false;
    this.last = {};
    this.at = -Infinity;
    this.spoken = [];
  }
  set(on) {
    this.enabled = !!on && this.supported;
    this.last = {};
    if (!this.enabled) this.stop();
  }
  stop() {
    try {
      globalThis.speechSynthesis?.cancel();
    } catch {}
  }
  say(text, urgent = false) {
    this.spoken.push(text);
    if (this.spoken.length > 20) this.spoken.shift();
    if (!this.supported) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 1.06;
      if (urgent) speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {}
  }
  // Called with HUD card data, [icon, title, detail, tone], for each card
  // ('instruction' or 'toast'). Each keeps its own memory so they never echo.
  card(data, channel = 'instruction') {
    if (!this.enabled || !data) return;
    const [, title, , tone] = data,
      key = meaning(title),
      now = this.clock();
    if (!key || key === this.last[channel]) return;
    // Leave a moment between phrases unless something needs action now.
    if (tone !== 'bad' && now - this.at < 1500) return;
    this.last[channel] = key;
    this.at = now;
    this.say(spoken(title), tone === 'bad');
  }
}

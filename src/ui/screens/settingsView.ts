import type { App } from '../app';
import { h, modal, clear, put } from '../dom';
import { settings, updateSettings, type Settings } from '../../core/settings';
import { applyVolumes } from '../../audio/audio';
import { deviceReducesMotion } from '../render/motionPreference';
import { applyNarrationVolume } from '../../audio/narration';
import { applySpeechVolume, forgetVoices, prepareVoices, speak, stopSpeech } from '../../audio/voice';
import { DOWNLOAD_MB, VOICES_AVAILABLE } from '../../audio/voice/models';
import { storedBytes } from '../../audio/voice/fetchCache';

export function openSettings(app: App): void {
  const root = h('div', { class: 'settings' });
  const voiceStore = h('p', { class: 'muted small' });
  void storedBytes().then((n) => { if (n > 5e6) voiceStore.textContent = `This game stores about ${Math.round(n / 1e6)} MB in your browser (mostly voices).`; });
  const render = () => {
    clear(root);
    const st = settings();
    const sel = <K extends keyof Settings>(label: string, key: K, opts: [Settings[K], string][], tip = '') =>
      h('div', { class: 'set-row', 'data-tip': tip }, h('span', null, label), h('select', { 'aria-label': label, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; const o = opts.find(([x]) => String(x) === v)!; set(key, o[0]); } },
        opts.map(([v, l]) => h('option', { value: String(v), selected: st[key] === v }, l))));
    const chk = <K extends keyof Settings>(label: string, key: K, tip = '') =>
      h('label', { class: 'set-row check', 'data-tip': tip }, h('span', null, label), h('input', { type: 'checkbox', checked: !!st[key], onchange: (e: Event) => set(key, (e.target as HTMLInputElement).checked as any) }));
    const rng = <K extends keyof Settings>(label: string, key: K, min: number, max: number, step: number) =>
      h('div', { class: 'set-row' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: st[key] as any, oninput: (e: Event) => set(key, +(e.target as HTMLInputElement).value as any) }));
    put(root, 
      h('h4', null, 'Gameplay'),
      sel('CPU turn speed', 'cpuSpeed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']]),
      h('p', { class: 'muted small' }, 'Slow, Normal and Fast show combat animations. Instant skips them.'),
      sel('Character animation', 'animation', [['device', 'Follow device'], ['full', 'Full'], ['subtle', 'Subtle']], 'How much the figures move when they walk, attack and cast. Follow device uses Subtle when your device asks for reduced motion.'),
      deviceReducesMotion()
        ? h('p', { class: 'muted small' }, 'Your device asks for reduced motion (on many phones battery saver does this), so Follow device keeps movement subtle. Choose Full for full movement.') : null,
      chk('Manual dice rolling (click to roll)', 'manualDice', 'You trigger skill-check rolls yourself. The result is still random.'),
      chk('Show detailed dice calculations', 'showDiceDetails'),
      chk('Hide exact enemy health', 'hideEnemyHp'),
      chk('Automatically end empty turns', 'autoEndTurn'),
      sel('Companion level-ups', 'companionLevelUp', [['auto', 'Automatic'], ['manual', 'I choose (Character sheet)']]),
      sel('Companion chatter', 'companionChatter', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], 'How often companions make unprompted remarks and banter.'),
      h('h4', null, 'Display'),
      sel('Dialogue text speed', 'textSpeed', [['instant', 'Instant'], ['fast', 'Fast'], ['normal', 'Normal']]),
      rng('Font size', 'fontScale', 0.85, 1.4, 0.05),
      h('div', { class: 'set-row' }, h('span', null, 'Language'), h('span', { class: 'muted' }, 'English')),
      h('h4', null, 'Audio'),
      rng('Music volume', 'musicVolume', 0, 1, 0.05),
      rng('Effects volume', 'sfxVolume', 0, 1, 0.05),
      VOICES_AVAILABLE ? null : h('p', { class: 'muted small' }, 'Voice acting needs the voices from Hugging Face, which this copy of the game cannot reach. Play on davyschroeder.nl/chronicles-of-aether to hear them.'),
      !VOICES_AVAILABLE ? null : sel('Voice acting', 'voices', [['off', 'Off'], ['light', `Light: Piper voices (~${DOWNLOAD_MB.light} MB)`], ['full', `Full: Supertonic + Piper (~${DOWNLOAD_MB.full} MB)`], ['ask', 'Ask me in the next dialogue']],
        'The voices are open text-to-speech models that your browser downloads from Hugging Face the first time, then keeps. Full gives the Dungeon Master and the companions the most natural voices; Light is smaller and easier on phones.'),
      rng('Voice volume', 'voiceVolume', 0, 1, 0.05),
      !VOICES_AVAILABLE ? null : h('div', { class: 'set-row' },
        h('button', { class: 'btn small', onclick: () => speak([{ speaker: 'dm', text: 'The lanterns are lit, and the road ahead is long.' }, { speaker: 'comp:kael', text: '“Stay close. And keep your purse closer.”' }, { speaker: 'hob', text: "“Evenin'! You're not from here, I can tell. Locals don't look up.”" }]) }, '▶ Test the voices'),
        h('button', { class: 'btn small ghost', 'data-tip': 'Frees the space the voices use. They download again when needed.', onclick: async (e: Event) => { const b = e.target as HTMLButtonElement; b.disabled = true; await forgetVoices(); b.textContent = 'Voices deleted'; } }, '🗑 Delete downloaded voices')),
      voiceStore,
      h('p', { class: 'muted small' }, 'Voices: Supertonic 2 by Supertone (OpenRAIL-M) and Piper by Rhasspy with the VCTK voices (CC BY 4.0, University of Edinburgh), running in your browser.'),
      app.state ? h('p', { class: 'muted small' }, `Difficulty: ${app.state.difficulty}${app.state.rules.permadeath ? ' · permadeath' : ''}${app.state.rules.limitedRest ? ' · limited rest' : ''} (chosen at character creation).`) : null,
      app.state ? h('div', { class: 'set-row' }, h('span', null, 'Difficulty'), h('select', { onchange: (e: Event) => { app.state!.difficulty = (e.target as HTMLSelectElement).value as any; } },
        ['storyteller', 'adventurer', 'veteran', 'tactician'].map((d) => h('option', { value: d, selected: app.state!.difficulty === d }, d)))) : null);
  };
  const set = (k: keyof Settings, v: any) => {
    updateSettings({ [k]: v } as any);
    document.documentElement.style.setProperty('--font-scale', String(settings().fontScale));
    applyVolumes();
    applyNarrationVolume();
    applySpeechVolume();
    if (k === 'voices') { if (v === 'off' || v === 'ask') stopSpeech(); else prepareVoices(); }
    render();
  };
  render();
  modal('Settings', root);
}

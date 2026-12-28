/**
 * The small voice-acting strip at the top of the dialogue panel: asks once whether to switch the
 * voices on, then shows download progress the first time they load.
 */
import { h, clear } from '../dom';
import { settings, updateSettings } from '../../core/settings';
import { onVoiceStatus, prepareVoices, voiceMode, voiceStatus, type VoiceStatus } from '../../audio/voice';
import { DOWNLOAD_MB, VOICES_AVAILABLE } from '../../audio/voice/models';

const onPhone = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function voiceBar(onChosen: () => void): { el: HTMLElement; dispose: () => void } {
  const el = h('div', { class: 'voice-bar' });
  const draw = (st: VoiceStatus) => {
    clear(el);
    const choice = settings().voices;
    if (!VOICES_AVAILABLE) { el.style.display = 'none'; return; }
    if (choice === 'ask') {
      const pick = (v: 'light' | 'full' | 'off') => { updateSettings({ voices: v }); prepareVoices(); draw(voiceStatus()); onChosen(); };
      el.append(
        h('span', null, '🔊 Voice acting? The browser downloads the voices once.'),
        h('button', { class: 'btn small', 'data-tip': 'Supertonic voices for the Dungeon Master and companions, Piper voices for everyone else.', onclick: () => pick('full') }, `Full voices (~${DOWNLOAD_MB.full} MB)${onPhone() ? '' : ' ★'}`),
        h('button', { class: 'btn small', 'data-tip': 'Piper voices for everyone: smaller and lighter on phones.', onclick: () => pick('light') }, `Light (~${DOWNLOAD_MB.light} MB)${onPhone() ? ' ★' : ''}`),
        h('button', { class: 'btn small ghost', onclick: () => pick('off') }, 'No voices'));
      el.style.display = '';
      return;
    }
    const mode = voiceMode();
    const loading = mode ? (['piper', 'supertonic'] as const).filter((e) => (e === 'piper' || mode === 'full') && st[e].state === 'loading') : [];
    const failed = mode ? (['piper', 'supertonic'] as const).find((e) => st[e].state === 'error') : undefined;
    if (loading.length) {
      const l = loading.reduce((a, e) => a + st[e].loaded, 0);
      const t = loading.reduce((a, e) => a + st[e].total, 0);
      const pct = t ? Math.min(99, Math.floor((100 * l) / t)) : 0;
      const which = loading.includes('piper') ? 'voices' : 'the Supertonic voices (Piper speaks meanwhile)';
      el.append(h('span', { class: 'muted small' }, `🔊 Loading ${which}… ${pct}%${t ? ` of ${Math.round(t / 1e6)} MB` : ''} (first time only)`));
      el.style.display = '';
    } else if (failed) {
      el.append(h('span', { class: 'muted small' }, `🔇 Voices could not load: ${st[failed].message ?? 'unknown error'}. Try again via Settings → Audio.`));
      el.style.display = '';
    } else el.style.display = 'none';
  };
  const off = onVoiceStatus(draw);
  return { el, dispose: off };
}

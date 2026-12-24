// Draws a recorded match frame by frame and packs it into an MP4 with sound. It runs as fast as the machine allows, not in real time, so the video is smooth on any computer.
// Interface: canFilm() -> '' or why not · film({stage, record, size: [w, h], view, onProgress, signal}) -> {blob, still, seconds}. `view`: 0 / 1 for a player's eyes, or 'arena'. `peak`: the tick to keep as a JPEG `still`, for the thumbnail.
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } from 'mediabunny';
import { ReplayMatch } from '../game/replay.js';
import { FIGHTERS } from '../data/fighters.js';
import { Sound } from '../audio/sound.js';
import { Overlay } from './overlay.js';

const FPS = 60, OUTRO = 210, RATE = 48000;
export const canFilm = () => typeof VideoEncoder === 'undefined' ? 'This browser can\'t make videos. Open the game in Chrome or Edge on a computer.' : '';
/** Unlike a timer, a message is not slowed down when the player looks at another tab. */
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

export async function film({ stage, record, size: [w, h], view = 'arena', peak = -1, onProgress = () => {}, signal }) {
  const bitrate = Math.round(16e6 * (w * h / (1920 * 1080)) ** 0.75), codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: w, height: h, bitrate });
  if (!codec) throw new Error('This device can\'t make a video that size. Try the smaller one, or a computer.');
  const voice = await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: RATE, bitrate: 192e3 });
  const match = new ReplayMatch(record, view === 1 ? 1 : 0), frames = match.length + OUTRO, sound = Sound.offline(frames / FPS + 0.5, RATE);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = canvas.getContext('2d', { alpha: false }), over = new Overlay(pen, w, h, record, view === 1 ? 1 : 0, view !== 'arena'); let still = null;
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() }), video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2, latencyMode: 'quality' }), audio = voice && new AudioBufferSource({ codec: voice, bitrate: 192e3 });
  out.addVideoTrack(video, { frameRate: FPS }); if (audio) out.addAudioTrack(audio);
  const kept = { onNumber: stage.onNumber, onCall: stage.onCall, onSound: stage.onSound, onFlash: stage.onFlash }; let flash = null;
  stage.onNumber = (at, text, o) => over.number(stage.project(at), text, o); stage.onCall = (text, who, kind) => over.call(text, who, kind); stage.onSound = (n, o) => sound.play(n, o); stage.onFlash = (color, a) => { flash = { color, a: Math.min(0.35, a * 1.4), t: 0 }; };
  try {
    stage.fix(w, h); await stage.cast(record.a, record.b); await out.start(); const order = view === 1 ? [1, 0] : [0, 1]; over.banner(order.map(i => record.names[i]).join(' vs '), order.map(i => FIGHTERS[[record.a, record.b][i]].name).join(' against '), 125); sound.at = 0; sound.play('gong');
    match.onEvents = ev => { stage.handle(ev, match.state); over.handle(ev); for (const e of ev) if (e.k === 'go') sound.play('gong'); else if (e.k === 'match' && e.winner >= 0) sound.play('win'); };
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      sound.at = i / FPS; match.tick();
      stage.update(1 / FPS, { mode: 'fight', state: match.state, side: match.side, aim: { yaw: match.yawOf(match.side), pitch: 0.2 }, high: null, wide: view === 'arena', clear: view !== 'arena', arrow: null, alpha: 0, frozen: match.state.freeze > 0 }); stage.render();
      pen.drawImage(stage.renderer.domElement, 0, 0, w, h); // Straight after drawing: the 3D picture is gone once the browser takes over.
      if (flash) { const a = flash.a * (1 - flash.t++ / 13); if (a <= 0) flash = null; else { pen.globalCompositeOperation = 'screen'; pen.globalAlpha = a; pen.fillStyle = flash.color; pen.fillRect(0, 0, w, h); pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; } }
      over.draw(match.state);
      if (i === peak) still = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
      if (i > frames - 24) { pen.fillStyle = `rgba(0,0,0,${1 - (frames - i) / 24})`; pen.fillRect(0, 0, w, h); }
      await video.add(i / FPS, 1 / FPS); if (i % 6 === 0) { onProgress(i / frames * 0.97); await breathe(); }
    }
    video.close(); if (audio) { await audio.add(await sound.finish()); audio.close(); }
    await out.finalize(); onProgress(1); return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), still, seconds: frames / FPS, codec, voice };
  } catch (e) { if (out.state === 'started') await out.cancel().catch(() => {}); throw e; } finally { Object.assign(stage, kept); stage.fix(null); stage.clear(); }
}

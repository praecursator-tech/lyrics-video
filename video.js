"use strict";

const LV_WIDTH = 1920;
const LV_HEIGHT = 1080;
const LV_FPS = 30;
const LV_BG = "#000000";
const LV_COLOR = "#ffffff";
const LV_FONT_SIZE = 64;
const LV_MAX_LINES = 4;
const LV_AVC_CANDIDATES = ["avc1.640028", "avc1.4d0032", "avc1.42003e", "avc1.42001f"];

function buildTimeline(song) {
  const timeline = [];
  let t = 0;
  for (const p of song.paragraphs) {
    const dur = Math.max(0, Number(p.duration) || 0);
    const text = String(p.text || "").replace(/\s+/g, " ").trim();
    if (text && dur > 0) {
      timeline.push({ text, start: t, end: t + dur, rate: text.length / dur });
    }
    t += dur;
  }
  return timeline;
}

function totalDuration(song) {
  return song.paragraphs.reduce((a, p) => a + (Number(p.duration) || 0), 0);
}

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (cur && ctx.measureText(next).width > maxWidth) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

const wrapCache = new Map();

function getWrappedLines(ctx, text, maxWidth) {
  const key = maxWidth + "\u0000" + text;
  let lines = wrapCache.get(key);
  if (!lines) {
    let count = 0;
    lines = wrapLines(ctx, text, maxWidth).map(lineText => {
      const entry = { text: lineText, start: count };
      count += lineText.length + 1;
      return entry;
    });
    wrapCache.set(key, lines);
  }
  return lines;
}

function drawFrame(ctx, width, height, timeline, t) {
  ctx.fillStyle = LV_BG;
  ctx.fillRect(0, 0, width, height);
  if (!timeline.length) return;
  let para = timeline.find(p => t >= p.start && t < p.end);
  if (!para) para = t < timeline[0].start ? timeline[0] : timeline[timeline.length - 1];
  const dur = para.end - para.start;
  const progress = dur > 0 ? Math.min(1, Math.max(0, (t - para.start) / dur)) : 1;
  const visibleChars = Math.min(
    para.text.length,
    Math.max(1, Math.ceil(progress * para.text.length))
  );

  const scale = width / LV_WIDTH;
  const fontSize = LV_FONT_SIZE * scale;
  ctx.font = "700 " + fontSize + "px system-ui, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = LV_COLOR;

  const lines = getWrappedLines(ctx, para.text, width * 0.82);
  let lastLine = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].start < visibleChars) lastLine = i;
    else break;
  }
  const firstLine = Math.max(0, lastLine - (LV_MAX_LINES - 1));

  const lineH = fontSize * 1.35;
  const blockH = (lastLine - firstLine + 1) * lineH;
  let y = (height - blockH) / 2 + lineH / 2 + fontSize * 0.35;
  for (let i = firstLine; i <= lastLine; i++) {
    const line = lines[i];
    const text = line.text.slice(0, Math.max(0, visibleChars - line.start));
    if (text) ctx.fillText(text, width / 2, y);
    y += lineH;
  }
}

async function pickAvcCodec() {
  if (!("VideoEncoder" in window)) return null;
  for (const codec of LV_AVC_CANDIDATES) {
    const config = {
      codec,
      width: LV_WIDTH,
      height: LV_HEIGHT,
      bitrate: 6000000,
      framerate: LV_FPS
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support && support.supported) return codec;
    } catch (e) {}
  }
  return null;
}

async function exportSongToMp4(song, onProgress) {
  const codec = await pickAvcCodec();
  if (!codec) {
    throw new Error("L'export MP4 nécessite un navigateur avec WebCodecs (Chrome, Edge ou Safari récents).");
  }
  const timeline = buildTimeline(song);
  const total = totalDuration(song);
  if (!timeline.length || total <= 0) {
    throw new Error("Rien à exporter : ajoute au moins un paragraphe avec une durée.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = LV_WIDTH;
  canvas.height = LV_HEIGHT;
  const ctx = canvas.getContext("2d");

  const muxer = new Mp4Muxer.Muxer({
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: { codec: "avc", width: LV_WIDTH, height: LV_HEIGHT },
    fastStart: "in-memory"
  });

  let encError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: e => { encError = e; }
  });
  encoder.configure({
    codec,
    width: LV_WIDTH,
    height: LV_HEIGHT,
    bitrate: 6000000,
    framerate: LV_FPS
  });

  const frames = Math.max(1, Math.round(total * LV_FPS));
  const frameDur = Math.round(1000000 / LV_FPS);
  for (let i = 0; i < frames; i++) {
    if (encError) throw encError;
    drawFrame(ctx, LV_WIDTH, LV_HEIGHT, timeline, i / LV_FPS);
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((i * 1000000) / LV_FPS),
      duration: frameDur
    });
    encoder.encode(frame, { keyFrame: i % (LV_FPS * 2) === 0 });
    frame.close();
    while (encoder.encodeQueueSize > 8) {
      await new Promise(r => setTimeout(r, 4));
    }
    if (i % 15 === 0 && onProgress) onProgress(i / frames);
  }
  await encoder.flush();
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: "video/mp4" });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildTimeline, totalDuration, wrapLines, getWrappedLines, drawFrame };
}

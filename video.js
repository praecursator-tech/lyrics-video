"use strict";

const LV_WIDTH = 1920;
const LV_HEIGHT = 1080;
const LV_FPS = 30;
const LV_BG = "#000000";
const LV_COLOR = "#ffffff";
const LV_MAX_CHARS = 140;
const LV_MIN_SEGMENT = 1.5;
const LV_FADE = 0.25;
const LV_AVC_CANDIDATES = ["avc1.640028", "avc1.4d0032", "avc1.42003e", "avc1.42001f"];

function chunkByChars(text, maxChars) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];
  let cur = "";
  for (const w of words) {
    if (cur && (cur + " " + w).length > maxChars) {
      chunks.push(cur);
      cur = w;
    } else {
      cur = cur ? cur + " " + w : w;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

function chunkByCount(text, count) {
  const words = text.split(/\s+/).filter(Boolean);
  const groups = [];
  const per = Math.ceil(words.length / count);
  for (let i = 0; i < words.length; i += per) {
    groups.push(words.slice(i, i + per).join(" "));
  }
  return groups;
}

function computeSegments(song) {
  const segments = [];
  let t = 0;
  for (const p of song.paragraphs) {
    const dur = Math.max(0, Number(p.duration) || 0);
    const text = String(p.text || "").replace(/\s+/g, " ").trim();
    if (!text || dur <= 0) {
      t += dur;
      continue;
    }
    let chunks = chunkByChars(text, LV_MAX_CHARS);
    const maxSegs = Math.max(1, Math.floor(dur / LV_MIN_SEGMENT));
    if (chunks.length > maxSegs) chunks = chunkByCount(text, maxSegs);
    const per = dur / chunks.length;
    chunks.forEach((c, i) => {
      segments.push({ text: c, start: t + i * per, end: t + (i + 1) * per });
    });
    t += dur;
  }
  return segments;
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

function drawFrame(ctx, width, height, segments, t) {
  ctx.fillStyle = LV_BG;
  ctx.fillRect(0, 0, width, height);
  if (!segments.length) return;
  let seg = segments.find(s => t >= s.start && t < s.end);
  if (!seg) seg = t < segments[0].start ? segments[0] : segments[segments.length - 1];

  const scale = width / LV_WIDTH;
  const maxWidth = width * 0.82;
  let fontSize = 64 * scale;
  let lines;
  for (;;) {
    ctx.font = "700 " + fontSize + "px system-ui, 'Segoe UI', sans-serif";
    lines = wrapLines(ctx, seg.text, maxWidth);
    if (lines.length <= 5 || fontSize <= 30 * scale) break;
    fontSize -= 4 * scale;
  }

  const lineH = fontSize * 1.35;
  const blockH = lines.length * lineH;
  let y = (height - blockH) / 2 + lineH / 2 + fontSize * 0.35;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = LV_COLOR;

  const fade = Math.min(
    1,
    (t - seg.start) / LV_FADE,
    (seg.end - t) / LV_FADE
  );
  ctx.globalAlpha = Math.max(0, Math.min(1, fade));

  for (const line of lines) {
    ctx.fillText(line, width / 2, y);
    y += lineH;
  }
  ctx.globalAlpha = 1;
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
  const segments = computeSegments(song);
  const total = totalDuration(song);
  if (!segments.length || total <= 0) {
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
    drawFrame(ctx, LV_WIDTH, LV_HEIGHT, segments, i / LV_FPS);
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
  module.exports = { computeSegments, totalDuration, chunkByChars, chunkByCount, wrapLines, drawFrame };
}

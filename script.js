// script.js
// Asume que nums.json está en la misma carpeta y exporta un array de frames.
// Cada frame debe ser una matriz 2D: frame[row][col] = número (0..255 o fuera de rango)

'use strict';

const statusEl = document.getElementById('status');
const canvas = document.getElementById('viewer');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;

const firstBtn = document.getElementById('firstBtn');
const prevBtn = document.getElementById('prevBtn');
const playBtn = document.getElementById('playBtn');
const nextBtn = document.getElementById('nextBtn');
const lastBtn = document.getElementById('lastBtn');
const downloadBtn = document.getElementById('downloadBtn');

const frameRange = document.getElementById('frameRange');
const frameIndexEl = document.getElementById('frameIndex');
const frameTotalEl = document.getElementById('frameTotal');

const fpsRange = document.getElementById('fpsRange');
const fpsLabel = document.getElementById('fpsLabel');

const zoomSelect = document.getElementById('zoomSelect');
const invertCheck = document.getElementById('invertCheck');
const clipCheck = document.getElementById('clipCheck');

const dimLabel = document.getElementById('dimLabel');
const meanLabel = document.getElementById('meanLabel');

let frames = [];
let current = 0;
let playing = false;
let timer = null;
let fps = Number(fpsRange.value) || 6;
let scale = Number(zoomSelect.value) || 8;
let width = 0, height = 0;

function clamp(n, a=0, b=255){ return Math.max(a, Math.min(b, n)); }

function showError(msg){
  statusEl.innerText = msg;
  statusEl.classList.add('error');
}

function updateUI(){
  frameIndexEl.innerText = (frames.length === 0) ? 0 : (current + 1);
  frameTotalEl.innerText = frames.length;
  frameRange.max = Math.max(0, frames.length - 1);
  frameRange.value = current;
  fpsLabel.innerText = fps;
  dimLabel.innerText = (width && height) ? `${width} × ${height}` : '—';
}

function computeMean(frame){
  let sum = 0, cnt = 0;
  for(let y=0;y<frame.length;y++){
    for(let x=0;x<frame[y].length;x++){
      let v = Number(frame[y][x]) || 0;
      sum += v;
      cnt++;
    }
  }
  return cnt ? Math.round(sum / cnt) : 0;
}

function setCanvasSize(w,h){
  width = w; height = h;
  canvas.width = width;
  canvas.height = height;
  // Visual scale via CSS for pixelated effect
  canvas.style.width = (width * scale) + 'px';
  canvas.style.height = (height * scale) + 'px';
  ctx.imageSmoothingEnabled = false;
}

function renderFrame(idx){
  if (!frames.length) return;
  const frame = frames[idx];
  if (!Array.isArray(frame) || !Array.isArray(frame[0])){
    showError('Formato de frame inválido (se espera matriz 2D).');
    return;
  }

  const h = frame.length;
  const w = frame[0].length;
  // if dims changed adjust canvas
  if (w !== width || h !== height) setCanvasSize(w, h);

  // create imageData
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++){
    const row = frame[y] || [];
    for (let x = 0; x < width; x++){
      let v = Number(row[x]);
      if (!Number.isFinite(v)) v = 0;
      if (clipCheck.checked) v = clamp(v, 0, 255);
      // según tu indicación: "entre más alto es más negro"
      // canvas uses 0 = black, 255 = white, so invert: color = 255 - v
      let color = 255 - v;
      if (invertCheck.checked) color = 255 - color; // allow invert toggle
      color = clamp(Math.round(color), 0, 255);

      const i = (y * width + x) * 4;
      data[i] = color;
      data[i+1] = color;
      data[i+2] = color;
      data[i+3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // update meta
  statusEl.innerText = 'cargado';
  statusEl.classList.remove('error');
  const mean = computeMean(frame);
  meanLabel.innerText = mean;
  updateUI();
}

function play(){
  if (playing) return;
  playing = true;
  playBtn.innerText = 'Pause ⏸';
  timer = setInterval(()=>{
    current = (current + 1) % frames.length;
    renderFrame(current);
  }, 1000 / fps);
}

function pause(){
  playing = false;
  playBtn.innerText = 'Play ▶';
  if (timer) { clearInterval(timer); timer = null; }
}

function togglePlay(){
  if (!frames.length) return;
  playing ? pause() : play();
}

firstBtn.addEventListener('click', ()=>{ current = 0; renderFrame(current); });
prevBtn.addEventListener('click', ()=>{ current = (current - 1 + frames.length) % frames.length; renderFrame(current); });
nextBtn.addEventListener('click', ()=>{ current = (current + 1) % frames.length; renderFrame(current); });
lastBtn.addEventListener('click', ()=>{ current = Math.max(0, frames.length - 1); renderFrame(current); });
playBtn.addEventListener('click', togglePlay);

frameRange.addEventListener('input', (e)=>{
  current = Number(e.target.value);
  renderFrame(current);
});

fpsRange.addEventListener('input', (e)=>{
  fps = Number(e.target.value) || 6;
  fpsLabel.innerText = fps;
  if (playing){
    pause();
    play();
  }
});

zoomSelect.addEventListener('change', (e)=>{
  scale = Number(e.target.value) || 8;
  canvas.style.width = (width * scale) + 'px';
  canvas.style.height = (height * scale) + 'px';
});

invertCheck.addEventListener('change', ()=> renderFrame(current));
clipCheck.addEventListener('change', ()=> renderFrame(current));

downloadBtn.addEventListener('click', ()=>{
  const link = document.createElement('a');
  link.download = `frame-${String(current).padStart(4,'0')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
});

window.addEventListener('keydown', (e)=>{
  if (e.code === 'ArrowRight'){ e.preventDefault(); current = (current + 1) % frames.length; renderFrame(current); }
  if (e.code === 'ArrowLeft'){ e.preventDefault(); current = (current - 1 + frames.length) % frames.length; renderFrame(current); }
  if (e.code === 'Space'){ e.preventDefault(); togglePlay(); }
});

async function loadFrames(){
  try {
    const resp = await fetch('http://127.0.0.1:5500/projectos/visor/nums110.json', { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    // console.log('Frames cargados:', data.length);
    if (!Array.isArray(data) || data.length === 0) {
      showError('nums110.json está vacío o mal.');
      return;
    }
    for (let i = 0; i < data.length; i++) {
        frames.push( data[i].inp);
    }
    console.log('frames:',frames.length);
    // console.log(frames[0]);
    current = 0;
    // try determine dims from first valid frame
    let firstFrame = frames.find(f => Array.isArray(f) && f.length>0);
    // console.log(firstFrame);
    if (!firstFrame) {
      showError('No hay frames válidos (se espera matriz 2D).');
      return;
    }
    setCanvasSize(firstFrame[0].length, firstFrame.length);
    updateUI();
    renderFrame(0);
  } catch (err){
    showError('Error cargando nums110.json — revisa la consola. ' + err.message);
    console.error(err);
  }
}

loadFrames();

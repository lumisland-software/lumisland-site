/* A manual three-stop carousel. Artwork and local effects share a 1050 × 700 plane.
   The sky uses CSS pixels and is resampled only on resize. */
(() => {
  'use strict';
  const hero = document.querySelector('.studio-hero');
  if (!hero) return;
  const sky = hero.querySelector('.airspace');
  const weather = sky.querySelector('.weather');
  const atmosphere = weather.getContext('2d');
  const tide = document.querySelector('.tide');
  const lines = tide?.getContext('2d');
  const islands = [...sky.querySelectorAll('.isle')];
  const titles = [...sky.querySelectorAll('.sky-word')];
  const cards = [...hero.querySelectorAll('.destination')];
  const effects = islands.map(el => el.querySelector('canvas').getContext('2d'));
  const toggle = hero.querySelector('.motion-toggle');
  const nightSwitch = hero.querySelector('.night-toggle');
  const sound = hero.querySelector('.sound-toggle');
  const prev = hero.querySelector('.prev-isle');
  const next = hero.querySelector('.next-isle');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = matchMedia('(forced-colors: active)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const {sin, cos, random} = Math;
  const tau = Math.PI * 2;
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  let elapsed = 0, last = 0, frame = 0, flowFrame = 0;
  let visible = false, inProcess = false, paused = reduce.matches;
  let index = 0, night = hero.classList.contains('night'), darkness = Number(night);
  let audio, drag, width, height;
  let dragged = false;
  let flight = null;
  let x = 0, y = 0, tx = 0, ty = 0;

  // Effects are anchored to the corresponding waterfall, lamps and windows.
  const falls = [[797,411],null,[775,455]];
  const lamps = [
    [[566,78,88],[672,232,22],[716,235,17],[774,219,16]],
    [[258,220,43],[414,211,38],[494,206,35],[578,220,43],[474,328,22],[534,325,20]],
    [[250,256,26],[300,219,26],[379,239,24],[584,129,20],[674,147,21],[610,223,21],[504,104,23],[838,192,20]]
  ];
  const drops = Array.from({length: 170}, () => [random(),random() + random() - 1,random()]);
  const stars = Array.from({length: 125}, () => [random(),random() * .7,random() * tau]);
  const flocks = [[0,.09,.401,1],[1,.68,.44,.7],[2,.26,.49,.5]];

  function halo(ctx, x, y, radius, color) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawTerrain(t) {
    const ctx = effects[index];
    if (!ctx) return;
    ctx.clearRect(0,0,1050,700);
    // Downward acceleration and a fan of spray carried away by the wind.
    if (falls[index]) {
      const [fx,fy] = falls[index];
      ctx.fillStyle = '#e0fbff';
      for (const [seed,offset,speed] of drops) {
        const d = (seed + t * (.66 + speed * .42)) % 1;
        const u = d * d;
        const px = fx + offset * (18 + u * 10) + u * (9 + 12 * sin(t + offset * 3));
        ctx.globalAlpha = .67 * (1 - u) * speed;
        ctx.fillRect(px,fy + (694 - fy) * u,.7 + speed, .8 + d * 6);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const [lx,ly,radius] of lamps[index]) {
      const beacon = radius === 88;
      const front = Math.max(0,cos(t * 1.16)) ** 14;
      ctx.globalAlpha = beacon ? .38 + .47 * front : darkness * (.59 + .07 * sin(t + lx));
      halo(ctx,lx,ly,radius * (beacon ? .49 + front : 1),'#ff912a');
      halo(ctx,lx,ly,radius * .24,'#ffec9f');
      if (beacon) {
        const length = 445 * sin(t * 1.16);
        const beam = ctx.createLinearGradient(lx,ly,lx + length,ly);
        beam.addColorStop(0,'#ffeda1c9');
        beam.addColorStop(1,'#ffefa300');
        ctx.fillStyle = beam;
        ctx.globalAlpha = .23 + .51 * darkness;
        ctx.beginPath();
        ctx.moveTo(lx,ly-3);
        ctx.lineTo(lx+length,ly-42);
        ctx.lineTo(lx+length,ly+66);
        ctx.lineTo(lx,ly+3);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function drawSky(t) {
    const ctx = atmosphere;
    if (!ctx) return;
    ctx.clearRect(0,0,width,height);
    if (darkness > .01) {
      ctx.fillStyle = '#fff';
      for (const [u,v,phase] of stars) {
        ctx.globalAlpha = darkness * (.5 + .43 * cos(phase + t * 1.2));
        ctx.beginPath();
        ctx.arc(u * width,v * height,.5 + phase / 7,0,tau);
        ctx.fill();
      }
      const p = (t / 9) % 1;
      if (p < .16) {
        const mx = width * (.89 - p * 1.42), my = height * (.08 + p);
        ctx.globalAlpha = darkness * sin(p * Math.PI / .16);
        const trail = ctx.createLinearGradient(mx,my,mx+116,my-47);
        trail.addColorStop(0,'#fff'); trail.addColorStop(1,'#ffffff00');
        ctx.strokeStyle = trail;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(mx,my); ctx.lineTo(mx+116,my-47); ctx.stroke();
      }
    }
    if (darkness < .99) {
      // Each gull alternates a short wing beat with a long glide.
      for (const [group,origin,altitude,size] of flocks) {
        ctx.fillStyle = '#102a45';
        ctx.globalAlpha = (1 - darkness) * .87 * size;
        for (let i=0; i<5; i++) {
          const u = ((origin + t * (.024 + .007 * size) + i * .023) % 1.14) - .07;
          const v = altitude + .012 * sin(t * .81 + i) + .038 * sin(i * 3.8 + group);
          const scale = clamp(width / 1450,.56,1.3) * size * (.64 + .14 * (i % 3));
          const bend = 5 + 6 * sin(t * 8 + i) * Math.max(0,cos(t * 1.34 + i));
          ctx.save();
          ctx.translate(width * u,height * v);
          ctx.scale(scale,scale);
          ctx.rotate(.26 * sin(t + i));
          ctx.beginPath();
          ctx.moveTo(-14,-bend*.55);
          ctx.quadraticCurveTo(-7,-bend*1.6,0,-1);
          ctx.quadraticCurveTo(8,-bend*1.8,15,-bend*.74);
          ctx.quadraticCurveTo(8,-bend*1.25,1,1.5);
          ctx.lineTo(-1,1.5);
          ctx.quadraticCurveTo(-7,-bend*1.08,-14,-bend*.55);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    if (flight) {
      // The gust follows the direction of travel and fades before landing.
      const progress = (t - flight.start) / .95;
      if (progress >= 1) flight = null;
      else {
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#ffffff';
        for (const [seed,offset,speed] of drops) {
          const u = (seed + progress * (.28 + speed * .74)) % 1;
          const v = height * (.45 + offset * .51 + .052 * sin(u * 4 + seed));
          const px = width * (flight.direction > 0 ? 1 - u : u);
          ctx.globalAlpha = .45 * sin(progress * Math.PI) * speed;
          ctx.beginPath();
          ctx.moveTo(px,v);
          ctx.lineTo(px + flight.direction * width * .042 * speed, v - 4 * cos(u * 4 + seed));
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function flyTo(destination) {
    const target = (destination + islands.length) % islands.length;
    if (target === index) return;
    const restoreFocus = cards.some(card => card.contains(document.activeElement));
    if (!paused && !reduce.matches) {
      flight = {start:elapsed, direction:(target + islands.length - index) % islands.length === 1 ? 1 : -1};
    }
    index = target;
    islands.forEach((island,i) => {
      const distance = (i - index + islands.length) % islands.length;
      island.dataset.place = ['here','east','west'][distance];
      if (!distance) island.querySelector('img').sizes = '(max-width: 760px) 90vw, 52vw';
    });
    // The opening presents the studio. After the first move each stop presents its app.
    titles.forEach((title,i) => title.classList.toggle('current', i === index + 1));
    cards.forEach((card,i) => { card.hidden = i !== index + 1; });
    hero.style.setProperty('--number', index);
    if (restoreFocus) cards[index+1].querySelector('a').focus({preventScroll:true});
    drawTerrain(elapsed);
    if (audio) chime(audio.ctx, audio.master, index);
  }

  hero.querySelector('.island-nav').hidden = false;
  prev.addEventListener('click', () => flyTo(index-1));
  next.addEventListener('click', () => flyTo(index+1));
  document.addEventListener('keydown', e => {
    if (!visible || document.querySelector('.screen-viewer[open]') || scrollY > innerHeight / 2 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        !(hero.contains(e.target) || e.target === document.body)) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      flyTo(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  // Keep the link as the capture target so taps, keyboard and modifier clicks
  // follow the localised URL. Suppress the synthetic click at the end of a drag.
  sky.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    dragged = false;
    drag = {x:e.clientX, y:e.clientY, id:e.pointerId};
    (e.target.closest('.isle') || sky).setPointerCapture(e.pointerId);
  });
  sky.addEventListener('click', e => {
    if (dragged && e.detail) e.preventDefault();
  }, true);
  sky.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = drag.x - e.clientX;
    const dy = drag.y - e.clientY;
    dragged ||= Math.hypot(dx,dy) > 10;
    if (Math.abs(dx) > Math.max(42,width * .05) && Math.abs(dx) > Math.abs(dy) * 1.5) {
      flyTo(index + Math.sign(dx));
    }
    drag = null;
  });
  sky.addEventListener('lostpointercapture', e => {
    if (!drag || drag.id === e.pointerId) { drag = null; tx = ty = 0; }
  });
  sky.addEventListener('pointermove', e => {
    if (drag?.id === e.pointerId) dragged ||= Math.hypot(drag.x-e.clientX,drag.y-e.clientY) > 10;
    if (paused) return;
    if (drag) tx = clamp((e.clientX - drag.x) * .3,-56,56);
    else if (fine.matches && e.pointerType !== 'touch') {
      tx = (e.clientX / width - .5) * 29;
      ty = (e.clientY / height - .5) * 17;
    }
  },{passive:true});
  sky.addEventListener('pointerleave', () => { tx = ty = 0; });

  // This field is driven by document position. It has no idle animation loop.
  function drawTide() {
    flowFrame = 0;
    if (!lines || !inProcess || document.hidden || contrast.matches) return;
    const rect = tide.getBoundingClientRect();
    const phase = paused || reduce.matches ? .7 : 4 * rect.top / innerHeight;
    lines.clearRect(0, 0, 1400, 600);
    const ink = lines.createLinearGradient(450, 0, 1400, 0);
    ink.addColorStop(0, '#f2fbff00');
    ink.addColorStop(.53, '#94dbff33');
    ink.addColorStop(1, '#94dbffb5');
    lines.strokeStyle = ink;
    lines.lineWidth = 1;
    for (let i = 0; i < 53; i++) {
      lines.beginPath();
      for (let x = 450; x <= 1410; x += 7) {
        const u = x / 1400;
        const v = i / 52;
        const y = 348 + 135 * (v - .5) + 120 * u * sin(10 * u + 2.8 * v + phase)
          + 58 * cos(17 * u + v - phase * .5) + 25 * sin(23 * u - 3.5 * v);
        lines.lineTo(x, y);
      }
      lines.stroke();
    }
  }
  function queueTide() {
    if (inProcess && !flowFrame && !paused && !reduce.matches && !document.hidden) {
      flowFrame = requestAnimationFrame(drawTide);
    }
  }
  function animate(now) {
    const delta = now - last;
    if (delta >= (fine.matches ? 30 : 46)) {
      elapsed += Math.min(delta, 80) / 1000;
      last = now;
      if (Math.abs(darkness - Number(night)) > .001) {
        darkness += clamp(Number(night) - darkness,-.055,.055);
      }
      if (Math.abs(tx - x) + Math.abs(ty - y) > .08) {
        x += (tx - x) * .155;
        y += (ty - y) * .155;
        hero.style.setProperty('--drift-x',x.toFixed(2) + 'px');
        hero.style.setProperty('--drift-y',y.toFixed(2) + 'px');
      }
      drawTerrain(elapsed);
      drawSky(elapsed);
    }
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(flowFrame);
    frame = flowFrame = 0;
    toggle.hidden = !atmosphere || contrast.matches;
    toggle.setAttribute('aria-pressed',String(paused));
    const label = paused ? 'Retomar animação' : 'Pausar animação';
    if (toggle.dataset.state !== label) {
      toggle.dataset.state = label;
      toggle.setAttribute('aria-label',label);
      toggle.setAttribute('title',label);
    }
    if (paused) {
      flight = null;
      darkness = Number(night);
      drawSky(elapsed);
      drawTerrain(elapsed);
    }
    hero.classList.toggle('paused',paused);
    if (paused || visible) hero.style.setProperty('--rise',(paused ? 0 : Math.min(scrollY,height || 0)) + 'px');
    if (!paused && visible && !document.hidden && !contrast.matches && !document.querySelector('.screen-viewer[open]')) {
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
    drawTide();
  }
  function layout() {
    width = weather.clientWidth;
    height = weather.clientHeight;
    if (width && atmosphere) {
      const ratio = Math.min(1.5,devicePixelRatio,1900/width);
      weather.width = Math.round(width * ratio);
      weather.height = Math.round(height * ratio);
      atmosphere.setTransform(ratio,0,0,ratio,0,0);
      drawSky(elapsed);
      drawTerrain(elapsed);
    }
    if (lines) {
      tide.width = 1400;
      tide.height = 600;
      drawTide();
    }
  }
  nightSwitch.hidden = false;
  nightSwitch.addEventListener('click', () => {
    night = !night;
    hero.classList.toggle('night',night);
    nightSwitch.setAttribute('aria-pressed',String(night));
    if (paused || reduce.matches) {
      darkness = Number(night);
      drawSky(elapsed);
      drawTerrain(elapsed);
    }
  });
  toggle.addEventListener('click', () => { paused = !paused; sync(); });
  reduce.addEventListener('change', () => { paused = reduce.matches; sync(); });
  contrast.addEventListener('change', sync);
  document.addEventListener('gallerychange', () => {
    if (document.querySelector('.screen-viewer[open]')) stopSound();
    sync();
  });
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pageshow',sync);
  window.addEventListener('scroll', () => {
    if (!paused && visible) hero.style.setProperty('--rise',Math.min(scrollY,height) + 'px');
    queueTide();
  },{passive:true});
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(layout);
    resize.observe(weather);
    if (tide) resize.observe(tide);
  } else window.addEventListener('resize',layout);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.target === hero) {
          visible = e.isIntersecting;
          if (!visible) stopSound();
          document.body.classList.toggle('past-coast', !visible);
        } else inProcess = e.isIntersecting;
      }
      sync();
    });
    observer.observe(hero);
    if (tide) observer.observe(tide);
  } else {
    document.body.classList.add('past-coast');
    paused = true;
    visible = true;
  }
  layout();
  sync();

  function chime(ctx, master, stop) {
    // One quiet chord per destination, with a different inversion at night.
    const root = [349.23,392,440][stop] * (night ? .75 : 1);
    [1,1.5,2,2.52].forEach((ratio,i) => {
      const start = ctx.currentTime + i * .115;
      const tone = ctx.createOscillator();
      tone.frequency.value = root * ratio;
      const volume = ctx.createGain();
      volume.gain.setValueAtTime(0,start);
      volume.gain.linearRampToValueAtTime(.052/(1+i),start+.04);
      volume.gain.exponentialRampToValueAtTime(.0001,start+2.7);
      tone.connect(volume).connect(master);
      tone.start(start);
      tone.stop(start+2.8);
    });
  }

  // Two independently filtered swells, generated locally after explicit opt-in.
  // No network requests, microphone access or persistent sound preference.
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  function waves(ctx) {
    const buffer = ctx.createBuffer(2, 6 * ctx.sampleRate, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
    }
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(.32, ctx.currentTime + 1.4);
    master.connect(ctx.destination);
    for (const [frequency, rate, volume] of [[230,.108,.65], [1080,.154,.14]]) {
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = frequency;
      const swell = ctx.createGain();
      swell.gain.value = volume;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const amount = ctx.createGain();
      amount.gain.value = .72 * volume;
      lfo.connect(amount).connect(swell.gain);
      noise.connect(filter).connect(swell).connect(master);
      lfo.start();
      noise.start(0, random() * 5);
    }
    return master;
  }
  function stopSound() {
    if (!audio) return;
    const {ctx, master} = audio;
    audio = null;
    sound.setAttribute('aria-pressed', 'false');
    if (master.gain.cancelAndHoldAtTime) master.gain.cancelAndHoldAtTime(ctx.currentTime);
    else master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, .065);
    setTimeout(() => ctx.close(), 360);
  }
  sound.hidden = false;
  sound.addEventListener('click', async () => {
    if (audio) return stopSound();
    try {
      const ctx = new Audio();
      audio = {ctx, master: waves(ctx)};
      await ctx.resume();
      if (audio?.ctx === ctx) chime(ctx,audio.master,index);
      if (audio?.ctx === ctx) sound.setAttribute('aria-pressed', 'true');
    } catch { stopSound(); sound.hidden = true; }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopSound(); });
  window.addEventListener('pagehide', stopSound);
})();

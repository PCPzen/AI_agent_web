import type { AnimeAtmosphere, VideoScene } from './types';

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        // Handle long Thai strings without spaces by slicing characters
        let chunk = '';
        for (const ch of Array.from(word)) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
            if (lines.length >= maxLines) break;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawAnimeBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  atmosphere: AnimeAtmosphere,
  localTime: number,
  progress: number,
  accent: string
) {
  // Base cinematic gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (atmosphere === 'sakura-sunset') {
    grad.addColorStop(0, '#1e1035');
    grad.addColorStop(0.5, '#6d214f');
    grad.addColorStop(1, '#f97316');
  } else if (atmosphere === 'shonen-energy') {
    grad.addColorStop(0, '#09090b');
    grad.addColorStop(0.5, '#450a0a');
    grad.addColorStop(1, '#b45309');
  } else if (atmosphere === 'cosmic-nebula') {
    grad.addColorStop(0, '#050816');
    grad.addColorStop(0.5, '#1e1b4b');
    grad.addColorStop(1, '#4c1d95');
  } else {
    // neon-rain
    grad.addColorStop(0, '#050b18');
    grad.addColorStop(0.55, '#0f172a');
    grad.addColorStop(1, '#1e1b4b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Glowing celestial orb / energy core
  const orbX = w * (0.65 - progress * 0.12);
  const orbY = h * 0.36;
  const orbR = Math.min(w, h) * 0.42;
  const orb = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, orbR);
  orb.addColorStop(0, `${accent}66`);
  orb.addColorStop(0.45, `${accent}22`);
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, w, h);

  // Atmosphere-specific anime VFX
  if (atmosphere === 'neon-rain') {
    // Slanted glowing neon rain streaks
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 65; i++) {
      const seed = (i * 197.3) % 1000;
      const x = ((seed * 1.7 + localTime * 220) % (w + 120)) - 60;
      const y = ((seed * 3.1 + localTime * 780) % (h + 120)) - 60;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 10, y + 36);
      ctx.stroke();
    }
    ctx.restore();
  } else if (atmosphere === 'sakura-sunset') {
    // Drifting glowing sakura petals
    ctx.save();
    for (let i = 0; i < 36; i++) {
      const seed = (i * 131.7) % 1000;
      const x = ((seed * 2.1 + localTime * (75 + (i % 4) * 20)) % (w + 80)) - 40;
      const y =
        ((seed * 1.9 + localTime * (48 + (i % 3) * 18) + Math.sin(localTime * 2 + i) * 18) %
          (h + 80)) -
        40;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(localTime * 1.2 + i);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 207, 232, 0.75)' : 'rgba(244, 114, 182, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (atmosphere === 'shonen-energy') {
    // Dramatic radial anime Speed Lines + rising fire embers
    ctx.save();
    const cx = w * 0.5;
    const cy = h * 0.48;
    const outerR = Math.hypot(w, h) * 0.7;
    for (let i = 0; i < 56; i++) {
      const angle = (i / 56) * Math.PI * 2 + Math.sin(localTime * 6 + i) * 0.015;
      const innerR = Math.min(w, h) * (0.28 + ((i * 17) % 15) * 0.015);
      ctx.strokeStyle = i % 3 === 0 ? `${accent}55` : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = i % 4 === 0 ? 2.5 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
      ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
      ctx.stroke();
    }
    // Rising embers
    for (let i = 0; i < 32; i++) {
      const x = ((i * 89 + Math.sin(localTime * 3 + i) * 30) % w + w) % w;
      const y = h - (((i * 73 + localTime * 160) % (h + 40)) - 20);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
      ctx.beginPath();
      ctx.arc(x, y, 2.2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // cosmic-nebula: twinkling stars + shooting streaks
    ctx.save();
    for (let i = 0; i < 70; i++) {
      const x = (i * 173.3) % w;
      const y = (i * 97.1) % h;
      const alpha = 0.25 + 0.65 * Math.abs(Math.sin(localTime * 2 + i));
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, i % 5 === 0 ? 2.4 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: VideoScene,
  localTime: number,
  sceneIndex: number,
  totalScenes: number,
  loadedImages: Map<string, HTMLImageElement>
) {
  const duration = Math.max(1, scene.durationSec);
  const progress = Math.max(0, Math.min(1, localTime / duration));
  const enter = easeOutCubic(Math.min(1, localTime / 0.65));
  const fadeOut =
    localTime > duration - 0.35
      ? Math.max(0, (duration - localTime) / 0.35)
      : 1;
  const sceneAlpha = Math.min(enter, fadeOut);
  const accent = scene.accentColor || '#f59e0b';
  const isVertical = h > w;

  ctx.clearRect(0, 0, w, h);

  // --- ANIME CINEMATIC RENDERER ---
  if (scene.layout === 'anime-cinematic') {
    const customImg = scene.customImageUrl
      ? loadedImages.get(scene.customImageUrl)
      : undefined;

    if (customImg && customImg.complete && customImg.naturalWidth > 0) {
      // Draw custom anime artwork with smooth Ken Burns camera movement
      ctx.save();
      const move = scene.cameraMove || 'zoom-in';
      const scale =
        move === 'zoom-out'
          ? 1.16 - progress * 0.12
          : 1.04 + progress * 0.14;
      const panX =
        move === 'pan-left'
          ? (0.5 - progress) * 40
          : move === 'pan-right'
            ? (progress - 0.5) * 40
            : 0;

      const imgRatio = customImg.naturalWidth / customImg.naturalHeight;
      const canvasRatio = w / h;
      let drawW = w;
      let drawH = h;
      if (imgRatio > canvasRatio) {
        drawH = h * scale;
        drawW = drawH * imgRatio;
      } else {
        drawW = w * scale;
        drawH = drawW / imgRatio;
      }
      ctx.drawImage(
        customImg,
        (w - drawW) / 2 + panX,
        (h - drawH) / 2,
        drawW,
        drawH
      );
      // Subtle dark vignette for text readability
      const vig = ctx.createLinearGradient(0, 0, 0, h);
      vig.addColorStop(0, 'rgba(5,8,20,0.45)');
      vig.addColorStop(0.5, 'rgba(5,8,20,0.18)');
      vig.addColorStop(1, 'rgba(5,8,20,0.78)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } else {
      drawAnimeBackdrop(
        ctx,
        w,
        h,
        scene.atmosphere || 'neon-rain',
        localTime,
        progress,
        accent
      );
    }

    // Cinematic 2.39:1 Letterbox Bars
    const barH = Math.round(h * (isVertical ? 0.06 : 0.1));
    ctx.fillStyle = '#03050a';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);

    // Center dramatic anime typography
    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    const padX = Math.round(w * 0.08);
    const centerY = h * 0.45 + (1 - enter) * 28;

    if (scene.badge) {
      ctx.font = `700 ${isVertical ? 20 : 18}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.fillText(scene.badge.toUpperCase(), w / 2, centerY - (isVertical ? 76 : 64));
    }

    ctx.font = `800 ${isVertical ? 52 : 60}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 18;
    const headLines = wrapText(ctx, scene.headline, w - padX * 2, 2);
    headLines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, centerY + idx * (isVertical ? 62 : 70));
    });

    if (scene.subtext) {
      ctx.shadowBlur = 8;
      ctx.font = `500 ${isVertical ? 26 : 24}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
      const subLines = wrapText(ctx, scene.subtext, w - padX * 2, 2);
      const subStartY = centerY + headLines.length * (isVertical ? 62 : 70) + 22;
      subLines.forEach((line, idx) => {
        ctx.fillText(line, w / 2, subStartY + idx * 34);
      });
    }

    // Bottom Anime Subtitle
    const subText = scene.subtitle || scene.subtext;
    if (subText) {
      ctx.shadowBlur = 6;
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.font = `600 ${isVertical ? 24 : 22}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      const capLines = wrapText(ctx, subText, w - padX * 1.8, 2);
      const capY = h - barH - (capLines.length === 2 ? 52 : 26);
      capLines.forEach((line, idx) => {
        ctx.fillText(line, w / 2, capY + idx * 30);
      });
    }
    ctx.restore();
  } else {
    // --- MOTION GRAPHICS STUDIO RENDERER (CLAUDE STYLE) ---
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#070b14');
    bg.addColorStop(1, '#111827');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle animated ambient glow
    const gx = w * (0.2 + progress * 0.6);
    const gy = h * 0.25;
    const glow = ctx.createRadialGradient(gx, gy, 20, gx, gy, Math.min(w, h) * 0.55);
    glow.addColorStop(0, `${accent}2e`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle architectural dot grid
    ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
    const step = 44;
    for (let x = step; x < w; x += step) {
      for (let y = step; y < h; y += step) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    const padX = Math.round(w * 0.08);
    const contentW = w - padX * 2;

    // Scene Counter top-right
    ctx.font = '600 16px monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.textAlign = 'right';
    ctx.fillText(`0${sceneIndex + 1} / 0${totalScenes}`, w - padX, 54);

    if (scene.layout === 'title' || scene.layout === 'outro') {
      const cy = h * 0.44 + (1 - enter) * 28;

      if (scene.badge) {
        ctx.font = '700 18px Inter, system-ui, sans-serif';
        const bw = ctx.measureText(scene.badge).width + 36;
        drawRoundedRect(ctx, w / 2 - bw / 2, cy - 92, bw, 36, 18);
        ctx.fillStyle = `${accent}22`;
        ctx.fill();
        ctx.strokeStyle = `${accent}88`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.fillText(scene.badge, w / 2, cy - 68);
      }

      ctx.font = `800 ${isVertical ? 54 : 64}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      const lines = wrapText(ctx, scene.headline, contentW, 3);
      lines.forEach((line, idx) => {
        ctx.fillText(line, w / 2, cy + idx * (isVertical ? 66 : 76));
      });

      // Animated accent bar
      const barW = Math.round(140 * enter);
      ctx.fillStyle = accent;
      drawRoundedRect(
        ctx,
        w / 2 - barW / 2,
        cy + lines.length * (isVertical ? 66 : 76) - 10,
        barW,
        5,
        3
      );
      ctx.fill();

      if (scene.subtext) {
        ctx.font = `400 ${isVertical ? 26 : 26}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = '#cbd5e1';
        const subLines = wrapText(ctx, scene.subtext, contentW * 0.9, 3);
        const startY = cy + lines.length * (isVertical ? 66 : 76) + 34;
        subLines.forEach((line, idx) => {
          ctx.fillText(line, w / 2, startY + idx * 36);
        });
      }
    } else if (scene.layout === 'bullets') {
      const topY = isVertical ? h * 0.16 : h * 0.18;
      ctx.textAlign = 'left';

      if (scene.badge) {
        ctx.font = '700 17px Inter, system-ui, sans-serif';
        ctx.fillStyle = accent;
        ctx.fillText(scene.badge.toUpperCase(), padX, topY);
      }

      ctx.font = `800 ${isVertical ? 42 : 48}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = '#ffffff';
      const headLines = wrapText(ctx, scene.headline, contentW, 2);
      headLines.forEach((line, idx) => {
        ctx.fillText(line, padX, topY + 52 + idx * 56);
      });

      const bullets =
        scene.bullets && scene.bullets.length > 0
          ? scene.bullets
          : [scene.subtext || 'ประเด็นสำคัญ'];
      const listStartY = topY + 76 + headLines.length * 56;
      const cardH = isVertical ? 110 : 84;
      const gap = 18;

      bullets.slice(0, 4).forEach((item, idx) => {
        const itemEnter = easeOutCubic(Math.min(1, Math.max(0, (localTime - 0.15 * idx) / 0.55)));
        const y = listStartY + idx * (cardH + gap) + (1 - itemEnter) * 24;
        ctx.save();
        ctx.globalAlpha = sceneAlpha * itemEnter;
        drawRoundedRect(ctx, padX, y, contentW, cardH, 16);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Number badge
        drawRoundedRect(ctx, padX + 18, y + cardH / 2 - 20, 40, 40, 12);
        ctx.fillStyle = `${accent}26`;
        ctx.fill();
        ctx.font = '700 20px monospace';
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.fillText(`${idx + 1}`, padX + 38, y + cardH / 2 + 7);

        // Bullet text
        ctx.font = `500 ${isVertical ? 24 : 23}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = '#f1f5f9';
        ctx.textAlign = 'left';
        const bLines = wrapText(ctx, item, contentW - 96, 2);
        const textY = y + (bLines.length === 1 ? cardH / 2 + 8 : cardH / 2 - 6);
        bLines.forEach((line, lIdx) => {
          ctx.fillText(line, padX + 76, textY + lIdx * 30);
        });
        ctx.restore();
      });
    } else if (scene.layout === 'stats') {
      const topY = isVertical ? h * 0.16 : h * 0.18;
      ctx.textAlign = 'left';

      if (scene.badge) {
        ctx.font = '700 17px Inter, system-ui, sans-serif';
        ctx.fillStyle = accent;
        ctx.fillText(scene.badge.toUpperCase(), padX, topY);
      }

      ctx.font = `800 ${isVertical ? 42 : 48}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = '#ffffff';
      const headLines = wrapText(ctx, scene.headline, contentW, 2);
      headLines.forEach((line, idx) => {
        ctx.fillText(line, padX, topY + 52 + idx * 56);
      });

      const stats =
        scene.stats && scene.stats.length > 0
          ? scene.stats
          : [{ label: 'Score', value: 92, displayValue: '92%' }];
      const startY = topY + 90 + headLines.length * 56;
      const rowGap = isVertical ? 115 : 96;

      stats.slice(0, 4).forEach((st, idx) => {
        const barAnim = easeOutCubic(Math.min(1, Math.max(0, (localTime - 0.18 * idx) / 0.9)));
        const y = startY + idx * rowGap;

        ctx.font = `600 ${isVertical ? 24 : 22}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'left';
        ctx.fillText(st.label, padX, y);

        ctx.font = `700 ${isVertical ? 26 : 24}px monospace`;
        ctx.fillStyle = accent;
        ctx.textAlign = 'right';
        ctx.fillText(st.displayValue, padX + contentW, y);

        // Bar track
        const barY = y + 16;
        const barH = 22;
        drawRoundedRect(ctx, padX, barY, contentW, barH, 11);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
        ctx.fill();

        // Animated fill
        const fillW = Math.max(24, (contentW * Math.min(100, st.value) * barAnim) / 100);
        drawRoundedRect(ctx, padX, barY, fillW, barH, 11);
        const barGrad = ctx.createLinearGradient(padX, barY, padX + fillW, barY);
        barGrad.addColorStop(0, accent);
        barGrad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = barGrad;
        ctx.fill();
      });
    }

    ctx.restore();
  }

  // Bottom global scene progress strip
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, h - 5, w, 5);
  ctx.fillStyle = accent;
  ctx.fillRect(0, h - 5, w * progress, 5);
}

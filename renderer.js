window.SweetDash = window.SweetDash || {};

(function (SD) {
  const C = SD.CONST;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 0;
      this.height = 0;
      this.dpr = 1;

      this.camX = 0;
      this.camY = 4.8;
      this.camZ = -8.5;
      this.focal = 500;
      this.horizonY = 260;

      this.clouds = Array.from({ length: 8 }, (_, i) => ({
        x: Math.random(),
        y: 0.05 + Math.random() * 0.21,
        scale: 0.65 + Math.random() * 0.8,
        speed: 0.004 + Math.random() * 0.008,
        seed: i * 17
      }));

      this.stars = Array.from({ length: 56 }, () => ({
        x: Math.random(),
        y: Math.random() * 0.34,
        r: 0.8 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2
      }));

      this.ambientMotes = Array.from({ length: 28 }, () => ({
        x: Math.random(),
        y: Math.random(),
        vx: -0.02 - Math.random() * 0.03,
        vy: 0.04 + Math.random() * 0.07,
        size: 3 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3
      }));
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      // Native 3x Retina support for iPhone 17 OLED sharpness
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.width = Math.max(300, rect.width);
      this.height = Math.max(400, rect.height);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const isPhonePortrait = this.height > this.width && this.width <= 460;
      this.focal = isPhonePortrait
        ? this.width * 1.04
        : Math.min(this.width * 0.96, this.height * 0.84);
      this.horizonY = this.height * (isPhonePortrait ? 0.30 : 0.34);
    }

    updateCamera(game, dt) {
      const aspectBoost = this.height > this.width
        ? Math.min(2.35, Math.max(0, (this.height / this.width - 1.25) * 2.05))
        : 0;
      const targetCamX = game.player.x * 0.42;
      const targetCamY = 4.65 + aspectBoost + game.player.y * 0.48 + (game.activePowerups.jetpack > 0 ? 1.2 : 0);

      const lerp = Math.min(1, dt * 8);
      this.camX += (targetCamX - this.camX) * lerp;
      this.camY += (targetCamY - this.camY) * lerp;

      for (const cl of this.clouds) {
        cl.x += cl.speed * dt;
        if (cl.x > 1.2) cl.x = -0.2;
      }
      for (const m of this.ambientMotes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.rot += m.vrot * dt;
        if (m.y > 1.05) { m.y = -0.05; m.x = Math.random() * 1.1; }
        if (m.x < -0.05) { m.x = 1.05; }
      }
    }

    project(wx, wy, wz) {
      const dz = wz - this.camZ;
      if (dz <= 0.4) return null;
      const scale = this.focal / dz;
      return {
        x: this.width * 0.5 + (wx - this.camX) * scale,
        y: this.horizonY + (this.camY - wy) * scale,
        scale,
        dz
      };
    }

    render(game) {
      const ctx = this.ctx;
      const theme = game.getCurrentTheme ? game.getCurrentTheme() : SD.getThemeById(game.save.selectedTheme);
      const time = game.time;

      ctx.save();
      if (game.shakeTime > 0) {
        const mag = game.shakeTime * 22;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      this.drawSky(ctx, theme, time);
      this.drawCityline(ctx, theme, game.distance);
      this.drawTrack(ctx, theme, game.distance);
      this.drawHorizonFog(ctx, theme);
      this.drawRoadsideProps(ctx, theme, game.distance, time);

      // Two-layer depth sorting: ground layer + rooftop/air layer
      const groundLayer = [];
      const airLayer = [];
      const airThreshold = C.TRAIN_HEIGHT - 0.18;

      for (const obs of game.obstacles) {
        if (obs.z + obs.length < this.camZ + 1.2 || obs.z > C.DRAW_DISTANCE) continue;
        const sortZ = (obs.type === 'train' || obs.type === 'ramp_train')
          ? obs.z + Math.min(2.2, obs.length * 0.14)
          : obs.z;
        groundLayer.push({ z: sortZ, kind: 'obstacle', data: obs });
      }

      for (const coin of game.coins) {
        if (coin.collected || coin.z < this.camZ + 1 || coin.z > C.DRAW_DISTANCE) continue;
        const target = coin.y >= airThreshold ? airLayer : groundLayer;
        target.push({ z: coin.z, kind: 'coin', data: coin });
      }

      for (const pu of game.powerups) {
        if (pu.collected || pu.z < this.camZ + 1 || pu.z > C.DRAW_DISTANCE) continue;
        const target = pu.y >= airThreshold ? airLayer : groundLayer;
        target.push({ z: pu.z, kind: 'powerup', data: pu });
      }

      const playerLayer = (game.player.y >= airThreshold || game.player.groundY >= airThreshold)
        ? airLayer
        : groundLayer;
      playerLayer.push({ z: 0.01, kind: 'player', data: game.player });

      groundLayer.sort((a, b) => b.z - a.z);
      airLayer.sort((a, b) => b.z - a.z);

      for (const list of [groundLayer, airLayer]) {
        for (const item of list) {
          if (item.kind === 'obstacle') {
            this.drawObstacle(ctx, item.data, theme, time);
          } else if (item.kind === 'coin') {
            this.drawCoin(ctx, item.data, time);
          } else if (item.kind === 'powerup') {
            this.drawPowerup(ctx, item.data, time);
          } else if (item.kind === 'player') {
            this.drawPlayer(ctx, game, time);
          }
        }
      }

      this.drawParticles(ctx, game.particles);
      this.drawFloatingTexts(ctx, game.floatingTexts);
      this.drawAmbientMotes(ctx, theme);
      this.drawSpeedLines(ctx, game);

      // Soft zone transition flash
      if (game.zoneFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${game.zoneFlash * 0.45})`;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      ctx.restore();
    }

    drawSky(ctx, theme, time) {
      const grad = ctx.createLinearGradient(0, 0, 0, this.horizonY + 40);
      grad.addColorStop(0, theme.skyTop);
      grad.addColorStop(0.58, theme.skyMid);
      grad.addColorStop(1, theme.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.horizonY + 40);

      // Stars for night / aurora
      if (theme.id === 'starlight' || theme.id === 'aurora') {
        for (const s of this.stars) {
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + s.phase));
          ctx.fillStyle = `rgba(255, 252, 230, ${twinkle})`;
          ctx.beginPath();
          ctx.arc(s.x * this.width, s.y * this.height, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Shimmering Aurora ribbon for Ice zone
      if (theme.id === 'aurora') {
        ctx.save();
        for (let band = 0; band < 2; band++) {
          const gradA = ctx.createLinearGradient(0, this.horizonY * 0.12, 0, this.horizonY * 0.72);
          gradA.addColorStop(0, 'rgba(114, 239, 221, 0)');
          gradA.addColorStop(0.5, band === 0 ? 'rgba(114, 239, 221, 0.28)' : 'rgba(166, 124, 255, 0.22)');
          gradA.addColorStop(1, 'rgba(114, 239, 221, 0)');
          ctx.fillStyle = gradA;
          ctx.beginPath();
          ctx.moveTo(0, this.horizonY * 0.65);
          for (let x = 0; x <= this.width; x += 28) {
            const wave = Math.sin(x * 0.012 + time * 1.1 + band * 2) * 18;
            ctx.lineTo(x, this.horizonY * (0.28 + band * 0.14) + wave);
          }
          ctx.lineTo(this.width, this.horizonY * 0.75);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Sun or Moon with layered halo
      const sunX = this.width * 0.78;
      const sunY = this.horizonY * 0.44;
      const sunR = Math.min(this.width, this.height) * 0.078;
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.1);
      glow.addColorStop(0, theme.sunGlow);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 3.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy layered pastel clouds
      const cloudAlpha = theme.id === 'starlight' ? 0.14 : theme.id === 'aurora' ? 0.25 : 0.78;
      for (const cl of this.clouds) {
        const cx = cl.x * this.width;
        const cy = cl.y * this.height;
        const r = 24 * cl.scale;
        ctx.fillStyle = `rgba(255, 255, 255, ${cloudAlpha * 0.6})`;
        ctx.beginPath();
        ctx.arc(cx + 4, cy + 5, r * 0.96, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.94, cy + 4, r * 0.78, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 255, ${cloudAlpha})`;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.9, cy - r * 0.25, r * 0.8, 0, Math.PI * 2);
        ctx.arc(cx + r * 1.7, cy + r * 0.05, r * 0.7, 0, Math.PI * 2);
        ctx.arc(cx - r * 0.85, cy + r * 0.1, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawCityline(ctx, theme, distance) {
      const baseY = this.horizonY + 2;
      const count = 16;
      const segW = this.width / count;

      // Far mountain/city silhouette
      ctx.fillStyle = theme.cityFar;
      for (let i = -1; i <= count + 1; i++) {
        const h = 30 + ((i * 37 + 19) % 52);
        const x = i * segW - ((this.camX * 6) % segW);
        if (theme.id === 'aurora') {
          // Snow-capped crystal peaks
          ctx.beginPath();
          ctx.moveTo(x - segW * 0.2, baseY + 6);
          ctx.lineTo(x + segW * 0.45, baseY - h * 1.15);
          ctx.lineTo(x + segW * 1.1, baseY + 6);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(x, baseY - h, segW * 0.86, h + 10);
          // Roof antenna / spire
          if (i % 3 === 0) {
            ctx.fillRect(x + segW * 0.36, baseY - h - 10, 3, 10);
          }
        }
      }

      // Near skyline with windows
      ctx.fillStyle = theme.cityNear;
      for (let i = -1; i <= count + 1; i++) {
        const h = 18 + ((i * 53 + 11) % 36);
        const x = i * segW + 10 - ((this.camX * 11) % segW);
        ctx.fillRect(x, baseY - h, segW * 0.72, h + 10);

        if ((theme.id === 'starlight' || theme.id === 'sunset') && h > 22) {
          ctx.fillStyle = theme.id === 'starlight'
            ? 'rgba(255, 232, 140, 0.62)'
            : 'rgba(255, 214, 150, 0.38)';
          for (let wy = baseY - h + 6; wy < baseY - 6; wy += 9) {
            ctx.fillRect(x + 5, wy, 4, 4);
            ctx.fillRect(x + 13, wy, 4, 4);
          }
          ctx.fillStyle = theme.cityNear;
        }
      }
    }

    drawHorizonFog(ctx, theme) {
      const fogH = Math.max(36, this.height * 0.085);
      const grad = ctx.createLinearGradient(0, this.horizonY - fogH * 0.4, 0, this.horizonY + fogH);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.35, theme.fogColor || 'rgba(255,255,255,0.45)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, this.horizonY - fogH * 0.4, this.width, fogH * 1.4);
    }

    drawTrack(ctx, theme, distance) {
      ctx.fillStyle = theme.groundSide;
      ctx.fillRect(0, this.horizonY, this.width, this.height - this.horizonY);

      const segLen = 4.5;
      const offset = distance % (segLen * 2);
      const startZ = -6;
      const endZ = C.DRAW_DISTANCE;

      for (let z = endZ; z > startZ; z -= segLen) {
        const z1 = Math.max(startZ, z - (offset % segLen));
        const z0 = Math.max(startZ, z1 - segLen);
        if (z1 <= this.camZ + 0.6) continue;

        const p0L = this.project(-C.TRACK_HALF_WIDTH, 0, z0);
        const p0R = this.project(C.TRACK_HALF_WIDTH, 0, z0);
        const p1L = this.project(-C.TRACK_HALF_WIDTH, 0, z1);
        const p1R = this.project(C.TRACK_HALF_WIDTH, 0, z1);
        if (!p0L || !p1L) continue;

        const alt = (Math.floor((z1 + distance) / segLen)) % 2 === 0;

        // Side ground strip
        ctx.fillStyle = alt ? theme.groundSide : theme.groundStripe;
        ctx.fillRect(0, p1L.y, this.width, p0L.y - p1L.y + 1);

        // Main track bed
        ctx.fillStyle = alt ? theme.trackBase : theme.trackAlt;
        ctx.beginPath();
        ctx.moveTo(p1L.x, p1L.y);
        ctx.lineTo(p1R.x, p1R.y);
        ctx.lineTo(p0R.x, p0R.y);
        ctx.lineTo(p0L.x, p0L.y);
        ctx.closePath();
        ctx.fill();

        // Raised curbs
        const curbW = 0.3;
        const c0L = this.project(-C.TRACK_HALF_WIDTH - curbW, 0, z0);
        const c1L = this.project(-C.TRACK_HALF_WIDTH - curbW, 0, z1);
        const c0R = this.project(C.TRACK_HALF_WIDTH + curbW, 0, z0);
        const c1R = this.project(C.TRACK_HALF_WIDTH + curbW, 0, z1);
        ctx.fillStyle = alt ? theme.curbA : theme.curbB;

        ctx.beginPath();
        ctx.moveTo(c1L.x, c1L.y);
        ctx.lineTo(p1L.x, p1L.y);
        ctx.lineTo(p0L.x, p0L.y);
        ctx.lineTo(c0L.x, c0L.y);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(p1R.x, p1R.y);
        ctx.lineTo(c1R.x, c1R.y);
        ctx.lineTo(c0R.x, c0R.y);
        ctx.lineTo(p0R.x, p0R.y);
        ctx.closePath();
        ctx.fill();

        // Detailed railway sleepers inside each lane
        if (z1 < 98) {
          const midZ = (z0 + z1) * 0.5;
          ctx.strokeStyle = theme.sleeper;
          ctx.lineWidth = Math.max(1.2, p0L.scale * 0.085);
          for (let lane = -1; lane <= 1; lane++) {
            const lx = lane * C.LANE_WIDTH;
            const sL = this.project(lx - 0.62, 0.01, midZ);
            const sR = this.project(lx + 0.62, 0.01, midZ);
            if (sL && sR) {
              ctx.beginPath();
              ctx.moveTo(sL.x, sL.y);
              ctx.lineTo(sR.x, sR.y);
              ctx.stroke();
            }
          }
        }
      }

      // Metallic twin steel rails in every lane!
      const nearZ = -5;
      const farZ = C.DRAW_DISTANCE;
      ctx.strokeStyle = theme.railColor || '#d9dce6';
      ctx.lineWidth = 2;
      for (let lane = -1; lane <= 1; lane++) {
        const cx = lane * C.LANE_WIDTH;
        for (const offsetRail of [-0.46, 0.46]) {
          const pNear = this.project(cx + offsetRail, 0.03, nearZ);
          const pFar = this.project(cx + offsetRail, 0.03, farZ);
          if (pNear && pFar) {
            ctx.beginPath();
            ctx.moveTo(pNear.x, pNear.y);
            ctx.lineTo(pFar.x, pFar.y);
            ctx.stroke();
          }
        }
      }

      // Glowing lane divider lines
      ctx.strokeStyle = theme.laneLine;
      ctx.lineWidth = 2.4;
      for (const dx of [-C.LANE_WIDTH * 0.5, C.LANE_WIDTH * 0.5]) {
        const pNear = this.project(dx, 0.02, nearZ);
        const pFar = this.project(dx, 0.02, farZ);
        if (pNear && pFar) {
          ctx.beginPath();
          ctx.moveTo(pNear.x, pNear.y);
          ctx.lineTo(pFar.x, pFar.y);
          ctx.stroke();
        }
      }
    }

    drawRoadsideProps(ctx, theme, distance) {
      const spacing = 14;
      const startSlot = Math.floor(distance / spacing);
      for (let i = 9; i >= 0; i--) {
        const worldZ = (startSlot + i) * spacing - distance;
        if (worldZ < -3 || worldZ > C.DRAW_DISTANCE - 10) continue;

        for (const side of [-1, 1]) {
          const wx = side * (C.TRACK_HALF_WIDTH + 1.85);
          const base = this.project(wx, 0, worldZ);
          const top = this.project(wx, 3.7, worldZ);
          if (!base || !top) continue;

          const h = base.y - top.y;
          // Contact shadow on ground
          ctx.fillStyle = 'rgba(20, 15, 35, 0.16)';
          ctx.beginPath();
          ctx.ellipse(base.x, base.y, h * 0.28, h * 0.08, 0, 0, Math.PI * 2);
          ctx.fill();

          if (theme.id === 'sakura') {
            ctx.fillStyle = '#7f5539';
            ctx.fillRect(base.x - h * 0.065, base.y - h * 0.54, h * 0.13, h * 0.54);
            ctx.fillStyle = '#ff8fab';
            ctx.beginPath();
            ctx.arc(base.x, top.y + h * 0.28, h * 0.35, 0, Math.PI * 2);
            ctx.arc(base.x - h * 0.22, top.y + h * 0.4, h * 0.24, 0, Math.PI * 2);
            ctx.arc(base.x + h * 0.22, top.y + h * 0.4, h * 0.24, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffc8dd';
            ctx.beginPath();
            ctx.arc(base.x - h * 0.08, top.y + h * 0.2, h * 0.16, 0, Math.PI * 2);
            ctx.fill();
          } else if (theme.id === 'starlight') {
            ctx.fillStyle = '#4a4e69';
            ctx.fillRect(base.x - h * 0.04, top.y, h * 0.08, h);
            const lampX = base.x - side * h * 0.2;
            const lampY = top.y + h * 0.08;
            ctx.strokeStyle = '#72efdd';
            ctx.lineWidth = Math.max(1.5, h * 0.045);
            ctx.beginPath();
            ctx.moveTo(base.x, top.y + h * 0.04);
            ctx.lineTo(lampX, lampY);
            ctx.stroke();

            const glow = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, h * 0.38);
            glow.addColorStop(0, 'rgba(255, 214, 112, 0.95)');
            glow.addColorStop(1, 'rgba(255, 112, 166, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(lampX, lampY, h * 0.38, 0, Math.PI * 2);
            ctx.fill();
          } else if (theme.id === 'aurora') {
            // Frosted pine tree
            ctx.fillStyle = '#5c4b51';
            ctx.fillRect(base.x - h * 0.05, base.y - h * 0.26, h * 0.1, h * 0.26);
            for (let tier = 0; tier < 3; tier++) {
              const ty = top.y + h * (0.08 + tier * 0.2);
              const tw = h * (0.2 + tier * 0.1);
              ctx.fillStyle = tier === 0 ? '#e0fbfc' : tier === 1 ? '#80ced7' : '#4ea8de';
              ctx.beginPath();
              ctx.moveTo(base.x, ty);
              ctx.lineTo(base.x - tw, ty + h * 0.28);
              ctx.lineTo(base.x + tw, ty + h * 0.28);
              ctx.closePath();
              ctx.fill();
            }
          } else {
            // Sunset palm / warm lamp tree
            ctx.fillStyle = '#4d2c5e';
            ctx.fillRect(base.x - h * 0.055, base.y - h * 0.65, h * 0.11, h * 0.65);
            ctx.fillStyle = '#8b4c70';
            ctx.beginPath();
            ctx.arc(base.x, top.y + h * 0.3, h * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffb36b';
            ctx.beginPath();
            ctx.arc(base.x - h * 0.08, top.y + h * 0.24, h * 0.13, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    drawObstacle(ctx, obs, theme, time) {
      const wx = obs.lane * C.LANE_WIDTH;
      if (obs.type === 'train' || obs.type === 'ramp_train') {
        this.drawTrain(ctx, obs, wx, time);
      } else if (obs.type === 'barrier') {
        this.drawLowBarrier(ctx, obs, wx);
      } else if (obs.type === 'arch') {
        this.drawHighArch(ctx, obs, wx, time);
      }
    }

    drawTrain(ctx, obs, wx, time) {
      const hw = 0.94;
      const h = C.TRAIN_HEIGHT;
      const zFront = Math.max(this.camZ + 0.8, obs.z);
      const zBack = obs.z + obs.length;
      if (zBack <= this.camZ + 0.8) return;

      const fBL = this.project(wx - hw, 0, zFront);
      const fBR = this.project(wx + hw, 0, zFront);
      const fTL = this.project(wx - hw, h, zFront);
      const fTR = this.project(wx + hw, h, zFront);

      const bBL = this.project(wx - hw, 0, zBack);
      const bBR = this.project(wx + hw, 0, zBack);
      const bTL = this.project(wx - hw, h, zBack);
      const bTR = this.project(wx + hw, h, zBack);

      if (!fBL || !bBL) return;

      const mainColor = obs.color || '#ff758f';
      const darkColor = shadeColor(mainColor, -26);
      const roofColor = shadeColor(mainColor, 26);
      const rimColor = shadeColor(mainColor, -42);

      // Soft ground shadow under train
      ctx.fillStyle = 'rgba(18, 12, 32, 0.28)';
      ctx.beginPath();
      ctx.moveTo(fBL.x - 4, fBL.y + 2);
      ctx.lineTo(fBR.x + 4, fBR.y + 2);
      ctx.lineTo(bBR.x + 2, bBR.y + 1);
      ctx.lineTo(bBL.x - 2, bBL.y + 1);
      ctx.closePath();
      ctx.fill();

      // Visible side face with glowing side windows!
      const showLeft = wx > this.camX;
      const sFBot = showLeft ? fBL : fBR;
      const sBBot = showLeft ? bBL : bBR;
      const sFTop = showLeft ? fTL : fTR;
      const sBTop = showLeft ? bTL : bTR;

      ctx.fillStyle = darkColor;
      ctx.beginPath();
      ctx.moveTo(sFBot.x, sFBot.y);
      ctx.lineTo(sBBot.x, sBBot.y);
      ctx.lineTo(sBTop.x, sBTop.y);
      ctx.lineTo(sFTop.x, sFTop.y);
      ctx.closePath();
      ctx.fill();

      // Side windows along train body (3 glowing panels)
      const sideX = showLeft ? wx - hw : wx + hw;
      for (let wIdx = 0; wIdx < 3; wIdx++) {
        const wz0 = zFront + (zBack - zFront) * (0.12 + wIdx * 0.28);
        const wz1 = zFront + (zBack - zFront) * (0.31 + wIdx * 0.28);
        const w0B = this.project(sideX, h * 0.48, wz0);
        const w1B = this.project(sideX, h * 0.48, wz1);
        const w0T = this.project(sideX, h * 0.82, wz0);
        const w1T = this.project(sideX, h * 0.82, wz1);
        if (w0B && w1B && w0T && w1T) {
          ctx.fillStyle = 'rgba(255, 245, 200, 0.48)';
          ctx.beginPath();
          ctx.moveTo(w0B.x, w0B.y);
          ctx.lineTo(w1B.x, w1B.y);
          ctx.lineTo(w1T.x, w1T.y);
          ctx.lineTo(w0T.x, w0T.y);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Roof top with gradient sheen
      const roofGrad = ctx.createLinearGradient(0, bTL.y, 0, fTL.y);
      roofGrad.addColorStop(0, shadeColor(mainColor, 10));
      roofGrad.addColorStop(1, roofColor);
      ctx.fillStyle = roofGrad;
      ctx.beginPath();
      ctx.moveTo(fTL.x, fTL.y);
      ctx.lineTo(fTR.x, fTR.y);
      ctx.lineTo(bTR.x, bTR.y);
      ctx.lineTo(bTL.x, bTL.y);
      ctx.closePath();
      ctx.fill();

      // Roof twin highlight rails & AC vent box
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, fTL.scale * 0.055);
      ctx.beginPath();
      ctx.moveTo(fTL.x + (fTR.x - fTL.x) * 0.22, fTL.y);
      ctx.lineTo(bTL.x + (bTR.x - bTL.x) * 0.22, bTL.y);
      ctx.moveTo(fTL.x + (fTR.x - fTL.x) * 0.78, fTL.y);
      ctx.lineTo(bTL.x + (bTR.x - bTL.x) * 0.78, bTL.y);
      ctx.stroke();

      // Front face or yellow ramp
      if (obs.type === 'ramp_train') {
        const rampStartZ = Math.max(this.camZ + 0.8, obs.z - 4.8);
        const rBL = this.project(wx - hw, 0, rampStartZ);
        const rBR = this.project(wx + hw, 0, rampStartZ);
        if (rBL && rBR) {
          const rGrad = ctx.createLinearGradient(0, fTL.y, 0, rBL.y);
          rGrad.addColorStop(0, '#ffe169');
          rGrad.addColorStop(1, '#ff9f1c');
          ctx.fillStyle = rGrad;
          ctx.beginPath();
          ctx.moveTo(rBL.x, rBL.y);
          ctx.lineTo(rBR.x, rBR.y);
          ctx.lineTo(fTR.x, fTR.y);
          ctx.lineTo(fTL.x, fTL.y);
          ctx.closePath();
          ctx.fill();

          // Glowing animated upward chevrons
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(2, rBL.scale * 0.11);
          const pulseShift = (time * 0.6) % 0.22;
          for (let t = 0.2 + pulseShift; t <= 0.84; t += 0.24) {
            const lx = rBL.x + (fTL.x - rBL.x) * t;
            const rx = rBR.x + (fTR.x - rBR.x) * t;
            const yy = rBL.y + (fTL.y - rBL.y) * t;
            const mx = (lx + rx) * 0.5;
            const span = (rx - lx) * 0.26;
            ctx.beginPath();
            ctx.moveTo(mx - span, yy + span * 0.42);
            ctx.lineTo(mx, yy - span * 0.42);
            ctx.lineTo(mx + span, yy + span * 0.42);
            ctx.stroke();
          }
        }
      } else if (obs.z > this.camZ + 0.8) {
        const fw = fBR.x - fBL.x;
        const fh = fBL.y - fTL.y;

        // Front body gradient
        const fGrad = ctx.createLinearGradient(fTL.x, fTL.y, fTL.x, fBL.y);
        fGrad.addColorStop(0, shadeColor(mainColor, 16));
        fGrad.addColorStop(0.65, mainColor);
        fGrad.addColorStop(1, darkColor);
        ctx.fillStyle = fGrad;
        ctx.fillRect(fTL.x, fTL.y, fw, fh);

        // Subtle crisp border
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = Math.max(1, fw * 0.025);
        ctx.strokeRect(fTL.x, fTL.y, fw, fh);

        // Top LED destination plate
        ctx.fillStyle = '#1e1b33';
        ctx.fillRect(fTL.x + fw * 0.24, fTL.y + fh * 0.04, fw * 0.52, fh * 0.09);
        ctx.fillStyle = obs.moving ? '#ffea00' : '#72efdd';
        ctx.fillRect(fTL.x + fw * 0.3, fTL.y + fh * 0.068, fw * 0.4, fh * 0.032);

        // Panoramic windshield with glossy diagonal reflections
        ctx.fillStyle = '#252342';
        ctx.fillRect(fTL.x + fw * 0.1, fTL.y + fh * 0.16, fw * 0.8, fh * 0.36);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.beginPath();
        ctx.moveTo(fTL.x + fw * 0.14, fTL.y + fh * 0.5);
        ctx.lineTo(fTL.x + fw * 0.34, fTL.y + fh * 0.18);
        ctx.lineTo(fTL.x + fw * 0.46, fTL.y + fh * 0.18);
        ctx.lineTo(fTL.x + fw * 0.26, fTL.y + fh * 0.5);
        ctx.closePath();
        ctx.fill();

        // White livery stripe & metallic bumper
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fTL.x, fTL.y + fh * 0.58, fw, fh * 0.09);
        ctx.fillStyle = '#39344d';
        ctx.fillRect(fTL.x + fw * 0.04, fTL.y + fh * 0.89, fw * 0.92, fh * 0.11);

        // Headlights + warm halo
        const lightColor = obs.moving
          ? (Math.sin(time * 18) > 0 ? '#fff59d' : '#ffea00')
          : '#fff9c4';
        const lr = Math.max(2.2, fw * 0.088);
        for (const lx of [fTL.x + fw * 0.22, fTL.x + fw * 0.78]) {
          const ly = fTL.y + fh * 0.77;
          const halo = ctx.createRadialGradient(lx, ly, lr * 0.2, lx, ly, lr * 2.4);
          halo.addColorStop(0, 'rgba(255, 245, 160, 0.8)');
          halo.addColorStop(1, 'rgba(255, 245, 160, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(lx, ly, lr * 2.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = lightColor;
          ctx.beginPath();
          ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Moving oncoming train volumetric headlight beam!
        if (obs.moving) {
          const beam = ctx.createLinearGradient(0, fTL.y + fh * 0.78, 0, fBL.y + fh * 0.45);
          beam.addColorStop(0, 'rgba(255, 245, 157, 0.38)');
          beam.addColorStop(1, 'rgba(255, 245, 157, 0)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(fBL.x + fw * 0.12, fTL.y + fh * 0.78);
          ctx.lineTo(fBR.x - fw * 0.12, fTL.y + fh * 0.78);
          ctx.lineTo(fBR.x + fw * 0.35, fBL.y + fh * 0.45);
          ctx.lineTo(fBL.x - fw * 0.35, fBL.y + fh * 0.45);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    drawLowBarrier(ctx, obs, wx) {
      const hw = 0.95;
      const h = C.BARRIER_HEIGHT;
      const pL = this.project(wx - hw, 0, obs.z);
      const pR = this.project(wx + hw, 0, obs.z);
      const tL = this.project(wx - hw, h, obs.z);
      if (!pL || !pR || !tL) return;

      const w = pR.x - pL.x;
      const totalH = pL.y - tL.y;

      // Ground shadow
      ctx.fillStyle = 'rgba(20, 14, 38, 0.25)';
      ctx.fillRect(pL.x + w * 0.05, pL.y - 2, w * 0.9, Math.max(3, totalH * 0.12));

      // Metal legs
      ctx.fillStyle = '#4a4361';
      ctx.fillRect(pL.x + w * 0.12, tL.y + totalH * 0.45, w * 0.11, totalH * 0.55);
      ctx.fillRect(pL.x + w * 0.77, tL.y + totalH * 0.45, w * 0.11, totalH * 0.55);

      // Reflective striped board
      const boardH = totalH * 0.52;
      ctx.fillStyle = '#ff4d88';
      ctx.fillRect(pL.x, tL.y, w, boardH);

      ctx.fillStyle = '#ffffff';
      const stripes = 4;
      const sw = w / (stripes * 2);
      for (let i = 0; i < stripes; i++) {
        ctx.fillRect(pL.x + (i * 2 + 0.5) * sw, tL.y, sw, boardH);
      }

      // Glossy top bar & amber beacon dots
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(pL.x, tL.y, w, Math.max(2.5, boardH * 0.2));
      ctx.strokeStyle = 'rgba(40, 20, 50, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(pL.x, tL.y, w, boardH);
    }

    drawHighArch(ctx, obs, wx, time) {
      const hw = 1.02;
      const bottomY = 1.25;
      const topY = 2.45;
      const bL = this.project(wx - hw, 0, obs.z);
      const bR = this.project(wx + hw, 0, obs.z);
      const mL = this.project(wx - hw, bottomY, obs.z);
      const tL = this.project(wx - hw, topY, obs.z);
      if (!bL || !bR || !mL || !tL) return;

      const w = bR.x - bL.x;
      const pillarW = Math.max(3.5, w * 0.11);
      const beamH = mL.y - tL.y;

      // Support pillars with metallic highlight
      ctx.fillStyle = '#443c5e';
      ctx.fillRect(bL.x, tL.y, pillarW, bL.y - tL.y);
      ctx.fillRect(bR.x - pillarW, tL.y, pillarW, bR.y - tL.y);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(bL.x + 1, tL.y, pillarW * 0.3, bL.y - tL.y);
      ctx.fillRect(bR.x - pillarW + 1, tL.y, pillarW * 0.3, bR.y - tL.y);

      // Overhead crossbar gradient
      const barGrad = ctx.createLinearGradient(0, tL.y, 0, mL.y);
      barGrad.addColorStop(0, '#9b72ff');
      barGrad.addColorStop(1, '#5e3fd1');
      ctx.fillStyle = barGrad;
      ctx.fillRect(bL.x - pillarW * 0.2, tL.y, w + pillarW * 0.4, beamH);

      // Warning trim
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(bL.x - pillarW * 0.2, mL.y - beamH * 0.22, w + pillarW * 0.4, beamH * 0.22);

      // Pulsing down-arrow sign (roll under!)
      const pulse = 0.65 + 0.35 * Math.sin(time * 10);
      ctx.strokeStyle = `rgba(255, 255, 255, ${pulse})`;
      ctx.lineWidth = Math.max(2, w * 0.045);
      const cx = (bL.x + bR.x) * 0.5;
      const cy = tL.y + beamH * 0.4;
      const aw = w * 0.13;
      ctx.beginPath();
      ctx.moveTo(cx - aw, cy - aw * 0.45);
      ctx.lineTo(cx, cy + aw * 0.45);
      ctx.lineTo(cx + aw, cy - aw * 0.45);
      ctx.stroke();
    }

    drawCoin(ctx, coin, time) {
      const bob = Math.sin(time * 5 + coin.phase) * 0.14;
      const p = this.project(coin.x, coin.y + bob, coin.z);
      const shadowP = this.project(coin.x, coin.y >= C.TRAIN_HEIGHT ? C.TRAIN_HEIGHT + 0.02 : 0.02, coin.z);
      if (!p) return;

      const r = Math.max(2.8, p.scale * (coin.isGem ? 0.44 : 0.34));

      // Ground/roof shadow
      if (shadowP && Math.abs(coin.y - (coin.y >= C.TRAIN_HEIGHT ? C.TRAIN_HEIGHT : 0)) < 3.0) {
        ctx.fillStyle = 'rgba(20, 15, 35, 0.22)';
        ctx.beginPath();
        ctx.ellipse(shadowP.x, shadowP.y, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (coin.isGem) {
        // High-value Purple Gem (worth 5 coins!)
        const glow = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r * 2.1);
        glow.addColorStop(0, 'rgba(224, 102, 255, 0.65)');
        glow.addColorStop(1, 'rgba(224, 102, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
        ctx.fill();

        const spin = 0.72 + 0.28 * Math.abs(Math.cos(time * 4 + coin.phase));
        const rx = r * spin;
        ctx.fillStyle = '#c77dff';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r * 1.18);
        ctx.lineTo(p.x + rx, p.y);
        ctx.lineTo(p.x, p.y + r * 1.18);
        ctx.lineTo(p.x - rx, p.y);
        ctx.closePath();
        ctx.fill();

        // Inner bright facet
        ctx.fillStyle = '#f3d9ff';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r * 0.65);
        ctx.lineTo(p.x + rx * 0.45, p.y - r * 0.05);
        ctx.lineTo(p.x, p.y + r * 0.3);
        ctx.lineTo(p.x - rx * 0.45, p.y - r * 0.05);
        ctx.closePath();
        ctx.fill();
        return;
      }

      // Metallic 3D spinning gold coin
      const spin = Math.abs(Math.cos(time * 4.5 + coin.phase));
      const rx = Math.max(r * 0.24, r * spin);

      // Coin rim depth
      ctx.fillStyle = '#d48200';
      ctx.beginPath();
      ctx.ellipse(p.x + r * 0.1, p.y, rx, r, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main gold face
      ctx.fillStyle = '#ffb703';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, r, 0, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright core
      ctx.fillStyle = '#ffe57f';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * 0.72, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glint dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x - rx * 0.22, p.y - r * 0.26, Math.max(1.1, r * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    drawPowerup(ctx, pu, time) {
      const bob = Math.sin(time * 4.5 + pu.phase) * 0.2;
      const p = this.project(pu.x, pu.y + bob, pu.z);
      if (!p) return;

      const r = Math.max(6, p.scale * 0.56);
      const colors = {
        magnet: '#ff4d6d',
        jetpack: '#ff9f1c',
        double: '#9b5de5',
        shield: '#00bbf9'
      };
      const icons = {
        magnet: '🧲',
        jetpack: '🚀',
        double: '2×',
        shield: '🫧'
      };
      const col = colors[pu.type] || '#ff5e92';

      const glow = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * 2.0);
      glow.addColorStop(0, col);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2, r * 0.18);
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = `900 ${Math.round(r * 1.05)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icons[pu.type] || '★', p.x, p.y + 1);
    }

    drawPlayer(ctx, game, time) {
      const pl = game.player;
      const char = SD.getCharById(game.save.selectedChar);
      const col = char.colors;

      if (pl.invincibleTime > 0 && Math.floor(time * 18) % 2 === 0) {
        return;
      }

      const groundY = pl.groundY;
      const base = this.project(pl.x, pl.y, 0);
      const shadowP = this.project(pl.x, groundY + 0.02, 0);
      if (!base) return;

      const s = base.scale;

      // Ground/roof shadow
      if (shadowP) {
        const heightAbove = Math.max(0, pl.y - groundY);
        const shadowScale = Math.max(0.35, 1 - heightAbove * 0.14);
        ctx.fillStyle = 'rgba(20, 14, 38, 0.34)';
        ctx.beginPath();
        ctx.ellipse(shadowP.x, shadowP.y, s * 0.48 * shadowScale, s * 0.16 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(base.x, base.y);
      ctx.rotate(pl.tilt * 0.24);

      const isRolling = pl.rollTime > 0;
      const isAir = pl.y > groundY + 0.08;
      const isJet = game.activePowerups.jetpack > 0;
      const runPhase = time * (11 + game.speed * 0.12);
      const bounce = isAir || isRolling ? 0 : Math.abs(Math.sin(runPhase)) * s * 0.1;

      // Rainbow jetpack flame
      if (isJet) {
        const flameColors = ['#ff5e92', '#ffd166', '#72efdd', '#a67cff'];
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = flameColors[i];
          const fx = (i - 1.5) * s * 0.14;
          const fh = s * (0.68 + Math.sin(time * 28 + i) * 0.22);
          ctx.beginPath();
          ctx.moveTo(fx - s * 0.07, -s * 0.55);
          ctx.lineTo(fx + s * 0.07, -s * 0.55);
          ctx.lineTo(fx, -s * 0.55 + fh);
          ctx.closePath();
          ctx.fill();
        }
      }

      const outlineColor = 'rgba(42, 24, 58, 0.42)';

      if (isRolling) {
        ctx.translate(0, -s * 0.48);
        ctx.rotate(time * 16);
        ctx.fillStyle = col.outfit;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(1.5, s * 0.04);
        ctx.stroke();
        ctx.fillStyle = col.accent;
        ctx.beginPath();
        ctx.arc(s * 0.14, -s * 0.14, s * 0.16, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(0, -bounce);

        const legSwing = isAir ? 0.35 : Math.sin(runPhase) * 0.55;
        ctx.lineCap = 'round';

        // Legs & cute sneakers
        ctx.strokeStyle = col.shoes;
        ctx.lineWidth = s * 0.18;
        ctx.beginPath();
        ctx.moveTo(-s * 0.16, -s * 0.52);
        ctx.lineTo(-s * 0.18, -s * (0.14 + Math.max(0, legSwing * 0.32)));
        ctx.moveTo(s * 0.16, -s * 0.52);
        ctx.lineTo(s * 0.18, -s * (0.14 + Math.max(0, -legSwing * 0.32)));
        ctx.stroke();

        // Arms
        ctx.strokeStyle = col.outfit;
        ctx.lineWidth = s * 0.15;
        ctx.beginPath();
        ctx.moveTo(-s * 0.32, -s * 0.96);
        ctx.lineTo(-s * 0.46, -s * (0.64 - legSwing * 0.25));
        ctx.moveTo(s * 0.32, -s * 0.96);
        ctx.lineTo(s * 0.46, -s * (0.64 + legSwing * 0.25));
        ctx.stroke();

        // Torso with crisp outline
        ctx.fillStyle = col.outfit;
        roundRect(ctx, -s * 0.34, -s * 1.12, s * 0.68, s * 0.64, s * 0.22);
        ctx.fill();
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(1.2, s * 0.032);
        ctx.stroke();

        // Collar & backpack
        ctx.fillStyle = col.accent;
        roundRect(ctx, -s * 0.28, -s * 1.12, s * 0.56, s * 0.16, s * 0.08);
        ctx.fill();
        roundRect(ctx, -s * 0.22, -s * 0.94, s * 0.44, s * 0.34, s * 0.12);
        ctx.fill();

        // Head
        const headY = -s * 1.44;
        const headR = s * 0.38;
        ctx.fillStyle = col.hair;
        ctx.beginPath();
        ctx.arc(0, headY, headR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = outlineColor;
        ctx.stroke();

        // Glossy hair highlight
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.ellipse(-headR * 0.25, headY - headR * 0.3, headR * 0.34, headR * 0.16, -0.4, 0, Math.PI * 2);
        ctx.fill();

        this.drawCharAccessory(ctx, col, headY, headR, runPhase, s);
      }

      ctx.restore();

      // Bubble Shield Dome
      if (game.shieldActive) {
        const domeY = base.y - s * (isRolling ? 0.5 : 0.9);
        const domeR = s * 0.96;
        const pulse = 1 + Math.sin(time * 8) * 0.04;
        const grad = ctx.createRadialGradient(base.x - domeR * 0.25, domeY - domeR * 0.25, domeR * 0.1, base.x, domeY, domeR * pulse);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
        grad.addColorStop(0.7, 'rgba(114, 239, 221, 0.22)');
        grad.addColorStop(1, 'rgba(130, 170, 255, 0.68)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(base.x, domeY, domeR * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Magnet aura ring
      if (game.activePowerups.magnet > 0) {
        const auraY = base.y - s * 0.9;
        ctx.strokeStyle = `rgba(255, 94, 146, ${0.4 + 0.3 * Math.sin(time * 10)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(base.x, auraY, s * (1.1 + (time * 1.4) % 0.45), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawCharAccessory(ctx, col, headY, headR, runPhase, s) {
      const sway = Math.sin(runPhase) * s * 0.08;
      if (col.earType === 'bow') {
        ctx.fillStyle = col.hair;
        ctx.beginPath();
        ctx.ellipse(sway, headY + headR * 0.55, headR * 0.34, headR * 0.52, sway * 0.02, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = col.earColor;
        ctx.beginPath();
        ctx.ellipse(-headR * 0.36, headY - headR * 0.65, headR * 0.34, headR * 0.2, -0.35, 0, Math.PI * 2);
        ctx.ellipse(headR * 0.36, headY - headR * 0.65, headR * 0.34, headR * 0.2, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff0f5';
        ctx.beginPath();
        ctx.arc(0, headY - headR * 0.65, headR * 0.14, 0, Math.PI * 2);
        ctx.fill();
      } else if (col.earType === 'cat') {
        ctx.fillStyle = col.earColor;
        ctx.beginPath();
        ctx.moveTo(-headR * 0.72, headY - headR * 0.45);
        ctx.lineTo(-headR * 0.48, headY - headR * 1.25);
        ctx.lineTo(-headR * 0.12, headY - headR * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(headR * 0.72, headY - headR * 0.45);
        ctx.lineTo(headR * 0.48, headY - headR * 1.25);
        ctx.lineTo(headR * 0.12, headY - headR * 0.8);
        ctx.closePath();
        ctx.fill();
      } else if (col.earType === 'bunny') {
        ctx.fillStyle = col.earColor;
        ctx.beginPath();
        ctx.ellipse(-headR * 0.38, headY - headR * 1.25, headR * 0.22, headR * 0.62, -0.15 + sway * 0.01, 0, Math.PI * 2);
        ctx.ellipse(headR * 0.38, headY - headR * 1.25, headR * 0.22, headR * 0.62, 0.15 - sway * 0.01, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffb3c6';
        ctx.beginPath();
        ctx.ellipse(-headR * 0.38, headY - headR * 1.25, headR * 0.1, headR * 0.38, -0.15, 0, Math.PI * 2);
        ctx.ellipse(headR * 0.38, headY - headR * 1.25, headR * 0.1, headR * 0.38, 0.15, 0, Math.PI * 2);
        ctx.fill();
      } else if (col.earType === 'bear') {
        ctx.fillStyle = col.earColor;
        ctx.beginPath();
        ctx.arc(-headR * 0.68, headY - headR * 0.68, headR * 0.32, 0, Math.PI * 2);
        ctx.arc(headR * 0.68, headY - headR * 0.68, headR * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffccd5';
        ctx.beginPath();
        ctx.arc(-headR * 0.68, headY - headR * 0.68, headR * 0.16, 0, Math.PI * 2);
        ctx.arc(headR * 0.68, headY - headR * 0.68, headR * 0.16, 0, Math.PI * 2);
        ctx.fill();
      } else if (col.earType === 'crown') {
        // Golden princess crown + flowing hair waves
        ctx.fillStyle = col.hair;
        ctx.beginPath();
        ctx.ellipse(sway * 0.8, headY + headR * 0.68, headR * 0.56, headR * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(-headR * 0.48, headY - headR * 0.72);
        ctx.lineTo(-headR * 0.42, headY - headR * 1.32);
        ctx.lineTo(-headR * 0.16, headY - headR * 0.96);
        ctx.lineTo(0, headY - headR * 1.45);
        ctx.lineTo(headR * 0.16, headY - headR * 0.96);
        ctx.lineTo(headR * 0.42, headY - headR * 1.32);
        ctx.lineTo(headR * 0.48, headY - headR * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff4d88';
        ctx.beginPath();
        ctx.arc(0, headY - headR * 0.92, headR * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawParticles(ctx, particles) {
      for (const pt of particles) {
        const p = this.project(pt.x, pt.y, pt.z);
        if (!p) continue;
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        const r = Math.max(1.5, pt.size * (p.scale / 45));
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    drawFloatingTexts(ctx, texts) {
      for (const ft of texts) {
        const p = this.project(ft.x, ft.y, ft.z);
        if (!p) continue;
        const alpha = Math.max(0, ft.life / ft.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(30, 20, 50, 0.7)';
        ctx.lineWidth = 4;
        ctx.strokeText(ft.text, p.x, p.y);
        ctx.fillStyle = ft.color || '#ffe169';
        ctx.fillText(ft.text, p.x, p.y);
        ctx.restore();
      }
    }

    drawAmbientMotes(ctx, theme) {
      ctx.fillStyle = theme.particleColor;
      for (const m of this.ambientMotes) {
        const x = m.x * this.width;
        const y = m.y * this.height;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(m.rot);
        ctx.globalAlpha = theme.particleType === 'snow' ? 0.8 : 0.65;
        if (theme.particleType === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, m.size, m.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.particleType === 'snow') {
          ctx.beginPath();
          ctx.arc(0, 0, m.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, m.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    drawSpeedLines(ctx, game) {
      if (game.state !== 'playing') return;
      const ratio = (game.speed - 36) / (C.MAX_SPEED - 36);
      if (ratio <= 0 && game.activePowerups.jetpack <= 0) return;

      const alpha = Math.min(0.28, Math.max(ratio * 0.25, game.activePowerups.jetpack > 0 ? 0.24 : 0));
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2 + game.time * 0.4;
        const r1 = Math.min(this.width, this.height) * 0.36;
        const r2 = Math.max(this.width, this.height) * 0.72;
        ctx.beginPath();
        ctx.moveTo(this.width * 0.5 + Math.cos(angle) * r1, this.height * 0.5 + Math.sin(angle) * r1);
        ctx.lineTo(this.width * 0.5 + Math.cos(angle) * r2, this.height * 0.5 + Math.sin(angle) * r2);
        ctx.stroke();
      }
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function shadeColor(hex, percent) {
    const num = parseInt(hex.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = Math.min(255, Math.max(0, (num >> 16) + amt));
    const G = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + amt));
    const B = Math.min(255, Math.max(0, (num & 0x0000ff) + amt));
    return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
  }

  SD.Renderer = Renderer;
})(window.SweetDash);

window.SweetDash = window.SweetDash || {};

(function (SD) {
  const C = SD.CONST;

  class GameEngine {
    constructor(canvas, callbacks) {
      this.renderer = new SD.Renderer(canvas);
      this.callbacks = callbacks || {};
      this.save = SD.loadSave();

      this.state = 'home'; // home | playing | paused | gameover
      this.time = 0;
      this.rafId = null;
      this.lastFrame = 0;

      this.resetRunState();
    }

    getStartThemeIndex() {
      const idx = SD.THEMES.findIndex((t) => t.id === this.save.selectedTheme);
      return idx >= 0 ? idx : 0;
    }

    getCurrentTheme() {
      if (this.state === 'home') {
        return SD.getThemeById(this.save.selectedTheme);
      }
      const startIdx = this.getStartThemeIndex();
      return SD.THEMES[(startIdx + this.zoneStep) % SD.THEMES.length];
    }

    getBaseMultiplier() {
      const multLv = this.save.upgrades.multiplier || 1;
      const char = SD.getCharById(this.save.selectedChar);
      const theme = this.getCurrentTheme();
      let base = 1 + (multLv - 1) * 0.5;
      if (char.perk && char.perk.scoreBonus) base *= (1 + char.perk.scoreBonus);
      if (theme.zoneRule === 'ice') base *= 1.25;
      return base;
    }

    getTotalMultiplier() {
      return this.getBaseMultiplier() * (this.activePowerups.double > 0 ? 2 : 1);
    }

    resetRunState() {
      this.speed = C.BASE_SPEED;
      this.distance = 0;
      this.score = 0;
      this.runCoins = 0;
      this.shakeTime = 0;
      this.waveCount = 0;
      this.zoneStep = 0;
      this.zoneFlash = 0;
      this.zonesEnteredThisRun = 0;

      const up = this.save.upgrades || {};
      const char = SD.getCharById(this.save.selectedChar);

      this.shieldsLeft = 1 + (up.shields || 1);
      this.shieldActive = !!(char.perk && char.perk.startShield);
      this.shieldTimer = this.shieldActive ? 9 : 0;

      this.activePowerups = {
        magnet: 0,
        jetpack: 0,
        double: 0
      };
      this.powerupMax = {
        magnet: 7 + (up.magnet || 1) * 1.8,
        jetpack: 4.5 + (up.jetpack || 1) * 1.1,
        double: 10
      };

      this.player = {
        lane: 0,
        x: 0,
        y: 0,
        vy: 0,
        groundY: 0,
        tilt: 0,
        rollTime: 0,
        invincibleTime: 0,
        jumpBuffer: 0,
        rollBuffer: 0
      };

      this.obstacles = [];
      this.coins = [];
      this.powerups = [];
      this.particles = [];
      this.floatingTexts = [];
      this.jetCoinTimer = 0;
    }

    startLoop() {
      this.renderer.resize();
      this.lastFrame = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
        this.lastFrame = now;
        this.update(dt);
        this.renderer.render(this);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    startRun() {
      this.resetRunState();
      this.state = 'playing';
      SD.sound.init();
      SD.sound.startBgm();
      this.spawnInitialCoins();
      // Keep a short, crisp ~2.1s warm-up before the first obstacle arrives
      this.spawnWave(58);
      if (this.callbacks.onStateChange) this.callbacks.onStateChange('playing');
      if (this.callbacks.onHudUpdate) this.callbacks.onHudUpdate(this);
    }

    pause() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      if (this.callbacks.onStateChange) this.callbacks.onStateChange('paused');
    }

    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.lastFrame = performance.now();
      if (this.callbacks.onStateChange) this.callbacks.onStateChange('playing');
    }

    goHome() {
      this.resetRunState();
      this.state = 'home';
      if (this.callbacks.onStateChange) this.callbacks.onStateChange('home');
    }

    spawnInitialCoins() {
      for (let i = 0; i < 6; i++) {
        this.coins.push({
          x: 0,
          y: 0.75,
          z: 14 + i * 2.8,
          phase: i * 0.4,
          isGem: false,
          collected: false
        });
      }
    }

    // ==================== PLAYER CONTROLS ====================
    moveLane(dir) {
      if (this.state !== 'playing') return;
      const next = Math.max(-1, Math.min(1, this.player.lane + dir));
      if (next !== this.player.lane) {
        this.player.lane = next;
        this.player.tilt = dir;
        SD.sound.playLane();
      }
    }

    jump() {
      if (this.state !== 'playing') return;
      if (this.activePowerups.jetpack > 0) return;
      this.player.jumpBuffer = 0.16;
      this.tryExecuteJump();
    }

    tryExecuteJump() {
      const pl = this.player;
      if (pl.jumpBuffer > 0 && pl.y <= pl.groundY + 0.08) {
        const bootsLv = this.save.upgrades.boots || 1;
        const char = SD.getCharById(this.save.selectedChar);
        const jumpScale = 1 + (bootsLv - 1) * 0.04 + ((char.perk && char.perk.jumpBonus) || 0);
        pl.vy = C.JUMP_VEL * jumpScale;
        pl.rollTime = 0;
        pl.jumpBuffer = 0;
        SD.sound.playJump();
        this.emitBurst(pl.x, pl.y + 0.1, 0, '#ffffff', 7);
      }
    }

    roll() {
      if (this.state !== 'playing') return;
      if (this.activePowerups.jetpack > 0) return;
      const pl = this.player;
      if (pl.y > pl.groundY + 0.15) {
        pl.vy = C.FAST_DROP_VEL;
        pl.rollBuffer = 0.35;
        SD.sound.playRoll();
      } else {
        pl.rollTime = C.ROLL_DURATION;
        SD.sound.playRoll();
        this.emitBurst(pl.x, pl.y + 0.2, 0, '#ffd6e8', 6);
      }
    }

    activateShield(free = false) {
      if (this.state !== 'playing') return false;
      if (this.shieldActive) return false;
      if (!free) {
        if (this.shieldsLeft <= 0) {
          if (this.callbacks.onToast) this.callbacks.onToast('泡泡护盾用完啦，路上可以捡到哦 🫧');
          return false;
        }
        this.shieldsLeft--;
      }
      this.shieldActive = true;
      this.shieldTimer = 11;
      SD.sound.playShieldOn();
      this.emitBurst(this.player.x, this.player.y + 0.9, 0, '#72efdd', 16);
      this.addFloatingText(this.player.x, this.player.y + 2.1, '泡泡护盾开启!', '#72efdd');
      if (this.callbacks.onHudUpdate) this.callbacks.onHudUpdate(this);
      return true;
    }

    // ==================== UPDATE LOOP ====================
    update(dt) {
      this.time += dt;
      if (this.zoneFlash > 0) this.zoneFlash = Math.max(0, this.zoneFlash - dt * 1.6);

      if (this.state === 'home') {
        this.distance += 11 * dt;
        this.player.x = Math.sin(this.time * 0.7) * 0.35;
        this.player.y = 0;
        this.renderer.updateCamera(this, dt);
        return;
      }

      if (this.state !== 'playing') {
        this.updateParticles(dt);
        return;
      }

      const theme = this.getCurrentTheme();
      const zoneSpeedBonus = theme.zoneRule === 'rooftop' ? 1.06 : theme.zoneRule === 'express' ? 1.08 : 1;
      const jetBoost = this.activePowerups.jetpack > 0 ? 1.45 : 1;

      this.speed = Math.min(C.MAX_SPEED, this.speed + C.SPEED_ACCEL * dt);
      const effectiveSpeed = this.speed * zoneSpeedBonus * jetBoost;
      const dz = effectiveSpeed * dt;

      this.distance += dz;
      const mult = this.getTotalMultiplier();
      this.score += dz * 2.2 * mult;

      // Check Temple-Run style dynamic zone switch every ZONE_LENGTH (300m)!
      const nextStep = Math.floor(this.distance / C.ZONE_LENGTH);
      if (nextStep > this.zoneStep) {
        this.zoneStep = nextStep;
        this.zonesEnteredThisRun++;
        this.zoneFlash = 1.0;
        this.player.invincibleTime = Math.max(this.player.invincibleTime, 1.0);
        const newTheme = this.getCurrentTheme();
        SD.sound.playPowerup();
        this.emitBurst(this.player.x, this.player.y + 1.2, 0, newTheme.particleColor, 20);
        if (this.callbacks.onZoneChange) {
          this.callbacks.onZoneChange(newTheme, this.zoneStep);
        }
      }

      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      this.updatePowerups(dt);
      this.updatePlayer(dt);
      this.updateWorldEntities(dt, dz);
      this.spawnWavesIfNeeded();
      this.updateParticles(dt);
      this.renderer.updateCamera(this, dt);

      if (this.callbacks.onHudUpdate) {
        this.callbacks.onHudUpdate(this);
      }
    }

    updatePowerups(dt) {
      if (this.shieldActive) {
        this.shieldTimer -= dt;
        if (this.shieldTimer <= 0) {
          this.shieldActive = false;
        }
      }

      for (const key of ['magnet', 'jetpack', 'double']) {
        if (this.activePowerups[key] > 0) {
          this.activePowerups[key] -= dt;
          if (this.activePowerups[key] <= 0) {
            this.activePowerups[key] = 0;
            if (key === 'jetpack') {
              this.player.invincibleTime = Math.max(this.player.invincibleTime, 1.8);
            }
          }
        }
      }

      if (this.activePowerups.jetpack > 0.6) {
        this.jetCoinTimer -= dt;
        if (this.jetCoinTimer <= 0) {
          this.jetCoinTimer = 0.14;
          const lane = Math.max(-1, Math.min(1, Math.floor(Math.sin(this.time * 1.8) * 1.45)));
          this.coins.push({
            x: lane * C.LANE_WIDTH,
            y: C.JETPACK_HEIGHT + 0.5,
            z: 48,
            phase: this.time * 4,
            isGem: Math.random() < this.getGemProbability(),
            collected: false
          });
        }
      }
    }

    getGemProbability() {
      const gemLv = this.save.upgrades.gemChance || 1;
      const char = SD.getCharById(this.save.selectedChar);
      const theme = this.getCurrentTheme();
      let prob = 0.04 + (gemLv - 1) * 0.035 + ((char.perk && char.perk.gemBonus) || 0);
      if (theme.zoneRule === 'express') prob *= 2;
      return Math.min(0.45, prob);
    }

    updatePlayer(dt) {
      const pl = this.player;
      const bootsLv = this.save.upgrades.boots || 1;
      const theme = this.getCurrentTheme();
      // Ice zone + boots upgrade make lane switching super responsive
      const laneAgility = (16 + (bootsLv - 1) * 1.6) * (theme.zoneRule === 'ice' ? 1.35 : 1);

      const targetX = pl.lane * C.LANE_WIDTH;
      const diff = targetX - pl.x;
      pl.x += diff * Math.min(1, dt * laneAgility);
      pl.tilt += (diff * 0.45 - pl.tilt) * Math.min(1, dt * 12);

      if (pl.invincibleTime > 0) pl.invincibleTime = Math.max(0, pl.invincibleTime - dt);
      if (pl.rollTime > 0) pl.rollTime = Math.max(0, pl.rollTime - dt);
      if (pl.jumpBuffer > 0) pl.jumpBuffer = Math.max(0, pl.jumpBuffer - dt);
      if (pl.rollBuffer > 0) pl.rollBuffer = Math.max(0, pl.rollBuffer - dt);

      // Determine ground height (0 or train roof / ramp)
      let supportY = 0;
      for (const obs of this.obstacles) {
        if (obs.type !== 'train' && obs.type !== 'ramp_train') continue;
        const obsX = obs.lane * C.LANE_WIDTH;
        if (Math.abs(pl.x - obsX) > 1.15) continue;

        if (obs.type === 'ramp_train' && obs.z > 0 && obs.z <= 4.9) {
          const t = Math.max(0, Math.min(1, (4.8 - obs.z) / 4.8));
          const rampY = t * C.TRAIN_HEIGHT;
          if (pl.y >= rampY - 0.85) {
            supportY = Math.max(supportY, rampY);
          }
        }
        if (obs.z <= 0.7 && obs.z + obs.length >= -0.7) {
          if (pl.y >= C.TRAIN_HEIGHT - 0.6) {
            supportY = Math.max(supportY, C.TRAIN_HEIGHT);
          }
        }
      }
      pl.groundY = supportY;

      if (this.activePowerups.jetpack > 0) {
        pl.y += (C.JETPACK_HEIGHT - pl.y) * Math.min(1, dt * 6);
        pl.vy = 0;
        pl.rollTime = 0;
        if (Math.random() < 0.6) {
          const colors = ['#ff5e92', '#ffd166', '#72efdd', '#a67cff'];
          this.particles.push({
            x: pl.x + (Math.random() - 0.5) * 0.4,
            y: pl.y + 0.2,
            z: -0.2,
            vx: (Math.random() - 0.5) * 1.5,
            vy: -1.5,
            vz: -10,
            color: colors[Math.floor(Math.random() * colors.length)],
            size: 5,
            life: 0.45,
            maxLife: 0.45
          });
        }
      } else {
        pl.vy -= C.GRAVITY * dt;
        pl.y += pl.vy * dt;

        if (pl.y <= pl.groundY) {
          const wasFastDropping = pl.vy < -20;
          pl.y = pl.groundY;
          pl.vy = 0;
          if (pl.rollBuffer > 0 || wasFastDropping) {
            pl.rollTime = C.ROLL_DURATION;
            pl.rollBuffer = 0;
            this.emitBurst(pl.x, pl.y + 0.15, 0, '#ffe3ee', 8);
          }
          this.tryExecuteJump();
        }
      }
    }

    updateWorldEntities(dt, dz) {
      const pl = this.player;
      const magnetActive = this.activePowerups.magnet > 0;
      const char = SD.getCharById(this.save.selectedChar);
      const magnetRange = 26 * (1 + ((char.perk && char.perk.magnetRangeBonus) || 0));

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const obs = this.obstacles[i];
        const extraMove = obs.moving ? 15 * dt : 0;
        obs.z -= dz + extraMove;

        if (obs.z + obs.length < -12) {
          this.obstacles.splice(i, 1);
          continue;
        }

        if (pl.invincibleTime <= 0 && this.activePowerups.jetpack <= 0) {
          if (this.checkObstacleHit(obs)) {
            this.handleHit(obs);
          }
        }
      }

      for (let i = this.coins.length - 1; i >= 0; i--) {
        const coin = this.coins[i];
        coin.z -= dz;

        if (coin.collected || coin.z < -8) {
          this.coins.splice(i, 1);
          continue;
        }

        if (magnetActive && coin.z < magnetRange && coin.z > -2) {
          const pull = Math.min(1, dt * 15);
          coin.x += (pl.x - coin.x) * pull;
          coin.y += (pl.y + 0.9 - coin.y) * pull;
          coin.z += (0 - coin.z) * pull * 0.7;
        }

        const dx = Math.abs(coin.x - pl.x);
        const dy = Math.abs(coin.y - (pl.y + 0.85));
        const dzDist = Math.abs(coin.z);
        if (dx < 1.05 && dy < 1.25 && dzDist < 1.35) {
          coin.collected = true;
          const mult = this.getTotalMultiplier();
          if (coin.isGem) {
            this.runCoins += 5;
            this.score += 65 * mult;
            SD.sound.playPowerup();
            this.emitBurst(coin.x, coin.y, 0, '#e0aaff', 12);
            this.addFloatingText(coin.x, coin.y + 0.6, '💎 +5', '#e0aaff');
          } else {
            this.runCoins += 1;
            this.score += 15 * mult;
            SD.sound.playCoin();
            this.emitBurst(coin.x, coin.y, 0, '#ffe169', 6);
          }
        }
      }

      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const pu = this.powerups[i];
        pu.z -= dz;
        if (pu.collected || pu.z < -8) {
          this.powerups.splice(i, 1);
          continue;
        }

        const dx = Math.abs(pu.x - pl.x);
        const dy = Math.abs(pu.y - (pl.y + 0.9));
        if (dx < 1.2 && dy < 1.4 && Math.abs(pu.z) < 1.5) {
          pu.collected = true;
          this.applyPowerup(pu.type);
        }
      }
    }

    checkObstacleHit(obs) {
      const pl = this.player;
      const obsX = obs.lane * C.LANE_WIDTH;
      if (Math.abs(pl.x - obsX) > 0.92) return false;

      if (obs.type === 'barrier') {
        if (obs.z > 0.55 || obs.z < -0.55) return false;
        return pl.y < C.BARRIER_HEIGHT - 0.22;
      }

      if (obs.type === 'arch') {
        if (obs.z > 0.55 || obs.z < -0.55) return false;
        if (pl.rollTime > 0) return false;
        if (pl.y >= 2.25) return false;
        return true;
      }

      if (obs.type === 'train' || obs.type === 'ramp_train') {
        if (obs.type === 'ramp_train' && obs.z > 0.15) return false;
        if (obs.z > 0.55 || obs.z + obs.length < -0.45) return false;
        if (pl.y >= C.TRAIN_HEIGHT - 0.58) return false;
        return true;
      }

      return false;
    }

    handleHit(obs) {
      if (this.shieldActive) {
        this.shieldActive = false;
        this.shieldTimer = 0;
        this.player.invincibleTime = 1.6;
        this.shakeTime = 0.28;
        SD.sound.playShieldBreak();
        this.emitBurst(this.player.x, this.player.y + 1, 0, '#72efdd', 22);
        this.addFloatingText(this.player.x, this.player.y + 2.2, '护盾挡住啦！', '#72efdd');
        const idx = this.obstacles.indexOf(obs);
        if (idx !== -1) this.obstacles.splice(idx, 1);
        return;
      }

      this.state = 'gameover';
      this.shakeTime = 0.4;
      SD.sound.playCrash();
      this.emitBurst(this.player.x, this.player.y + 1, 0, '#ff5e92', 26);

      const finalScore = Math.floor(this.score);
      const finalDist = Math.floor(this.distance);
      const isNewRecord = finalScore > this.save.bestScore;
      if (isNewRecord) {
        this.save.bestScore = finalScore;
        setTimeout(() => SD.sound.playRecord(), 260);
      }

      this.save.coins += this.runCoins;
      this.save.deathCount = (this.save.deathCount || 0) + 1;
      this.save.stats.totalDistance = (this.save.stats.totalDistance || 0) + finalDist;
      this.save.stats.totalCoins = (this.save.stats.totalCoins || 0) + this.runCoins;
      this.save.stats.totalZones = (this.save.stats.totalZones || 0) + this.zonesEnteredThisRun;
      SD.saveData(this.save);

      if (this.callbacks.onGameOver) {
        this.callbacks.onGameOver({
          score: finalScore,
          bestScore: this.save.bestScore,
          coins: this.runCoins,
          distance: finalDist,
          isNewRecord,
          deathCount: this.save.deathCount,
          zoneName: this.getCurrentTheme().name
        });
      }
    }

    applyPowerup(type) {
      SD.sound.playPowerup();
      this.emitBurst(this.player.x, this.player.y + 1, 0, '#ffe169', 16);

      if (type === 'shield') {
        if (!this.shieldActive) {
          this.activateShield(true);
        } else {
          this.shieldTimer = 11;
          this.addFloatingText(this.player.x, this.player.y + 2.1, '护盾续时!', '#72efdd');
        }
        return;
      }

      const labels = {
        magnet: '🧲 磁铁吸金币!',
        jetpack: '🚀 彩虹飞天!',
        double: '⭐ 双倍得分!'
      };
      this.activePowerups[type] = this.powerupMax[type];
      this.addFloatingText(this.player.x, this.player.y + 2.2, labels[type] || '道具生效!', '#ffe169');
    }

    // ==================== ZONE-AWARE WAVE GENERATOR ====================
    spawnWavesIfNeeded() {
      let guard = 0;
      while (guard++ < 4) {
        let maxZ = 0;
        for (const obs of this.obstacles) {
          if (obs.z + obs.length > maxZ) maxZ = obs.z + obs.length;
        }
        if (maxZ >= C.SPAWN_Z - 26) break;
        const spawnZ = maxZ > 0 ? maxZ + 22 : 58;
        this.spawnWave(spawnZ);
      }
    }

    spawnWave(baseZ) {
      this.waveCount++;
      const theme = this.getCurrentTheme();
      const rule = theme.zoneRule || 'balanced';
      const pickColor = () => theme.trainColors[Math.floor(Math.random() * theme.trainColors.length)];
      const lanes = [-1, 0, 1];
      const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);
      const [l0, l1, l2] = shuffle(lanes);

      const roll = Math.random();

      // Zone-specific pattern weights!
      const rooftopCutoff = rule === 'rooftop' ? 0.46 : 0.22;
      const expressCutoff = rule === 'express' ? 0.78 : 0.84;

      if (roll < rooftopCutoff) {
        // Pattern A: Ramp train + rooftop coin trail (signature of Sunset Rooftop zone!)
        const trainLen = rule === 'rooftop' ? 21 : 18;
        this.obstacles.push({
          type: 'ramp_train',
          lane: l0,
          z: baseZ + 5,
          length: trainLen,
          color: pickColor(),
          moving: false
        });
        this.addCoinLine(l0, baseZ + 6, 7, 2.7, C.TRAIN_HEIGHT + 0.8);

        this.obstacles.push({
          type: 'train',
          lane: l1,
          z: baseZ + 2,
          length: 14,
          color: pickColor(),
          moving: false
        });
        this.addCoinLine(l2, baseZ, 5, 2.8, 0.75);

        if (Math.random() < 0.38) {
          this.spawnPowerup(l0, C.TRAIN_HEIGHT + 0.95, baseZ + 20);
        }
      } else if (roll < 0.56 && rule === 'ice') {
        // Ice Zone Signature: Agile barrier + arch rhythmic slalom!
        this.obstacles.push({ type: 'barrier', lane: l0, z: baseZ, length: 1.2 });
        this.obstacles.push({ type: 'arch', lane: l1, z: baseZ + 6, length: 1.2 });
        this.obstacles.push({ type: 'barrier', lane: l2, z: baseZ + 12, length: 1.2 });
        this.obstacles.push({ type: 'arch', lane: l0, z: baseZ + 18, length: 1.2 });
        this.addJumpCoinArc(l0, baseZ);
        this.addCoinLine(l1, baseZ + 3, 4, 2.5, 0.58);
      } else if (roll < 0.52) {
        // Pattern B: Low barrier with jump-arc coins + high arch + train
        this.obstacles.push({ type: 'barrier', lane: l0, z: baseZ, length: 1.2 });
        this.addJumpCoinArc(l0, baseZ);

        this.obstacles.push({ type: 'arch', lane: l1, z: baseZ, length: 1.2 });
        this.addCoinLine(l1, baseZ - 4, 4, 2.6, 0.58);

        this.obstacles.push({
          type: 'train',
          lane: l2,
          z: baseZ + 2,
          length: 14,
          color: pickColor(),
          moving: false
        });
      } else if (roll < 0.68 && rule !== 'express') {
        // Pattern C: Two trains leaving 1 clear lane
        this.obstacles.push({
          type: 'train',
          lane: l0,
          z: baseZ,
          length: 16,
          color: pickColor(),
          moving: false
        });
        this.obstacles.push({
          type: 'train',
          lane: l1,
          z: baseZ + 4,
          length: 14,
          color: pickColor(),
          moving: false
        });
        if (Math.random() < 0.45) {
          this.obstacles.push({ type: 'barrier', lane: l2, z: baseZ + 9, length: 1.2 });
          this.addJumpCoinArc(l2, baseZ + 9);
        } else {
          this.addCoinLine(l2, baseZ, 6, 2.8, 0.75);
        }
      } else if ((roll < expressCutoff && this.distance > 140) || rule === 'express') {
        // Pattern D: Moving oncoming Express Train!
        this.obstacles.push({
          type: 'train',
          lane: l0,
          z: baseZ + 14,
          length: 15,
          color: pickColor(),
          moving: true
        });
        this.obstacles.push({ type: 'arch', lane: l1, z: baseZ + 4, length: 1.2 });
        this.addCoinLine(l2, baseZ, 6, 2.7, 0.75);
      } else {
        // Pattern E: Triple-lane mix + diagonal coin ribbon
        this.obstacles.push({ type: 'barrier', lane: l0, z: baseZ, length: 1.2 });
        this.obstacles.push({ type: 'arch', lane: l1, z: baseZ + 9, length: 1.2 });
        this.obstacles.push({ type: 'barrier', lane: l2, z: baseZ + 16, length: 1.2 });

        for (let i = 0; i < 6; i++) {
          const laneInterp = -1 + (i / 5) * 2;
          this.safeAddCoin(laneInterp * C.LANE_WIDTH, 0.75, baseZ + i * 2.8, i * 0.45);
        }
      }

      if (this.waveCount % 5 === 0) {
        this.spawnPowerup(l2, 0.95, baseZ + 16);
      }
    }

    safeAddCoin(x, y, z, phase) {
      let safeY = y;
      for (const obs of this.obstacles) {
        const obsX = obs.lane * C.LANE_WIDTH;
        if (Math.abs(x - obsX) > 1.25) continue;

        if (obs.type === 'train' || obs.type === 'ramp_train') {
          const zStart = obs.type === 'ramp_train' ? obs.z - 5.2 : obs.z - 1.5;
          const zEnd = obs.z + obs.length + 1.5;
          if (z >= zStart && z <= zEnd) {
            if (safeY < C.TRAIN_HEIGHT + 0.55) {
              if (obs.type === 'ramp_train' && z < obs.z) {
                const t = Math.max(0, Math.min(1, (z - (obs.z - 4.8)) / 4.8));
                safeY = Math.max(safeY, t * C.TRAIN_HEIGHT + 0.85);
              } else if (safeY >= C.TRAIN_HEIGHT - 0.3) {
                safeY = C.TRAIN_HEIGHT + 0.85;
              } else {
                return;
              }
            }
          }
        } else if (obs.type === 'barrier') {
          if (Math.abs(z - obs.z) < 2.2 && safeY < C.BARRIER_HEIGHT + 0.65) {
            safeY = C.BARRIER_HEIGHT + 1.15;
          }
        } else if (obs.type === 'arch') {
          if (Math.abs(z - obs.z) < 2.0 && safeY > 0.7 && safeY < 2.75) {
            safeY = 0.58;
          }
        }
      }

      this.coins.push({
        x,
        y: safeY,
        z,
        phase,
        isGem: Math.random() < this.getGemProbability(),
        collected: false
      });
    }

    addCoinLine(lane, startZ, count, spacing, y) {
      for (let i = 0; i < count; i++) {
        this.safeAddCoin(lane * C.LANE_WIDTH, y, startZ + i * spacing, i * 0.35);
      }
    }

    addJumpCoinArc(lane, centerZ) {
      for (let i = -2; i <= 2; i++) {
        const arc = 1 - (i * i) / 5.5;
        this.safeAddCoin(
          lane * C.LANE_WIDTH,
          0.75 + arc * 1.95,
          centerZ + i * 2.3,
          i * 0.4
        );
      }
    }

    spawnPowerup(lane, y, z) {
      const types = ['magnet', 'jetpack', 'double', 'shield'];
      const type = types[Math.floor(Math.random() * types.length)];
      this.powerups.push({
        type,
        x: lane * C.LANE_WIDTH,
        y,
        z,
        phase: Math.random() * Math.PI * 2,
        collected: false
      });
    }

    // ==================== FX ====================
    emitBurst(x, y, z, color, count) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x,
          y,
          z,
          vx: (Math.random() - 0.5) * 7,
          vy: Math.random() * 6 + 1,
          vz: (Math.random() - 0.5) * 4,
          color,
          size: 3 + Math.random() * 4,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7
        });
      }
    }

    addFloatingText(x, y, text, color) {
      this.floatingTexts.push({
        x,
        y,
        z: 0,
        text,
        color,
        life: 1.0,
        maxLife: 1.0
      });
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
        pt.vy -= 14 * dt;
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.life -= dt;
        if (ft.life <= 0) {
          this.floatingTexts.splice(i, 1);
          continue;
        }
        ft.y += 1.8 * dt;
      }
    }
  }

  SD.GameEngine = GameEngine;
})(window.SweetDash);

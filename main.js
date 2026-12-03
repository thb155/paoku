(function (SD) {
  const $ = (id) => document.getElementById(id);

  const canvas = $('game-canvas');
  const hud = $('hud');
  const hudCoins = $('hud-coins');
  const hudScore = $('hud-score');
  const hudBest = $('hud-best');
  const hudMult = $('hud-multiplier');
  const powerupBar = $('powerup-bar');
  const shieldBtn = $('btn-shield');
  const shieldCount = $('shield-count');
  const toastEl = $('toast');
  const hudZoneName = $('hud-zone-name');
  const hudZoneFill = $('hud-zone-fill');
  const zoneBanner = $('zone-banner');
  const zoneBannerTitle = $('zone-banner-title');
  const zoneBannerTip = $('zone-banner-tip');
  let zoneBannerTimer = null;

  const screenHome = $('screen-home');
  const screenPause = $('screen-pause');
  const screenOver = $('screen-gameover');
  const screenShop = $('screen-shop');
  const screenHelp = $('screen-help');
  const screenSheepAd = $('screen-sheep-ad');
  const screenDebt = $('screen-debt');

  let currentShopTab = 'characters';
  let shopReturnScreen = 'home';
  let toastTimer = null;

  const sheepAd = new SD.SheepAdGame(
    $('sheep-board'),
    $('sheep-tray'),
    $('sheep-status'),
    {
      onWin() {
        game.save.coins += 20;
        game.save.stats.sheepWins = (game.save.stats.sheepWins || 0) + 1;
        SD.saveData(game.save);
        screenSheepAd.classList.add('hidden');
        screenOver.classList.remove('hidden');
        showToast('🎉 羊了个羊通关！白嫖免广告 +20 金币！');
      }
    }
  );

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2000);
  }

  const game = new SD.GameEngine(canvas, {
    onStateChange(state) {
      hud.classList.toggle('hidden', state !== 'playing');
      screenHome.classList.toggle('hidden', state !== 'home');
      screenPause.classList.toggle('hidden', state !== 'paused');
      screenOver.classList.toggle('hidden', state !== 'gameover');
      if (state === 'home') refreshHomeUI();
    },
    onHudUpdate(g) {
      hudCoins.textContent = g.runCoins;
      hudScore.textContent = String(Math.floor(g.score)).padStart(6, '0');
      hudBest.textContent = Math.max(g.save.bestScore, Math.floor(g.score));

      const multVal = g.getTotalMultiplier();
      const boosted = g.activePowerups.double > 0;
      hudMult.textContent = '×' + (Number.isInteger(multVal) ? multVal : multVal.toFixed(1));
      hudMult.classList.toggle('boosted', boosted);

      // Update Zone pill & progress toward next 300m zone
      const curTheme = g.getCurrentTheme();
      hudZoneName.textContent = `${curTheme.emoji} ${curTheme.name}`;
      const zonePct = ((g.distance % SD.CONST.ZONE_LENGTH) / SD.CONST.ZONE_LENGTH) * 100;
      hudZoneFill.style.width = `${Math.min(100, zonePct)}%`;

      shieldCount.textContent = g.shieldsLeft;
      shieldBtn.classList.toggle('disabled', g.shieldsLeft <= 0 || g.shieldActive);

      renderPowerupBars(g);
    },
    onZoneChange(newTheme) {
      zoneBannerTitle.textContent = `✨ 进入新区域：${newTheme.emoji} ${newTheme.name}`;
      zoneBannerTip.textContent = newTheme.zoneTip || '新场景玩法开启！';
      zoneBanner.classList.remove('hidden');
      clearTimeout(zoneBannerTimer);
      zoneBannerTimer = setTimeout(() => {
        zoneBanner.classList.add('hidden');
      }, 2600);
    },
    onGameOver(stats) {
      hud.classList.add('hidden');

      $('over-score').textContent = stats.score;
      $('over-best').textContent = stats.bestScore;
      $('over-coins').textContent = '+' + stats.coins;
      $('over-dist').textContent = stats.distance + 'm';
      $('new-record-banner').classList.toggle('hidden', !stats.isNewRecord);
      $('gameover-title').textContent = stats.isNewRecord ? '破纪录啦！🎉' : '本轮跑酷完成！';
      $('gameover-quote').textContent =
        SD.OVER_QUOTES[Math.floor(Math.random() * SD.OVER_QUOTES.length)];

      // Prank feature: every 2 deaths, pop up a playable mini Sheep-a-Sheep fake ad!
      if (stats.deathCount > 0 && stats.deathCount % 2 === 0) {
        screenOver.classList.add('hidden');
        screenSheepAd.classList.remove('hidden');
        sheepAd.start();
        showToast('😈 已经挂了 2 回啦，先看个“假广告”吧～');
      } else {
        screenOver.classList.remove('hidden');
      }
    },
    onToast: showToast
  });

  function renderPowerupBars(g) {
    const items = [];
    if (g.shieldActive) {
      items.push({ icon: '🫧', pct: (g.shieldTimer / 11) * 100, color: '#72efdd' });
    }
    if (g.activePowerups.magnet > 0) {
      items.push({ icon: '🧲', pct: (g.activePowerups.magnet / g.powerupMax.magnet) * 100, color: '#ff5e92' });
    }
    if (g.activePowerups.jetpack > 0) {
      items.push({ icon: '🚀', pct: (g.activePowerups.jetpack / g.powerupMax.jetpack) * 100, color: '#ffd166' });
    }
    if (g.activePowerups.double > 0) {
      items.push({ icon: '⭐', pct: (g.activePowerups.double / g.powerupMax.double) * 100, color: '#a67cff' });
    }

    if (items.length === 0) {
      if (powerupBar.childElementCount > 0) powerupBar.innerHTML = '';
      return;
    }

    powerupBar.innerHTML = items
      .map(
        (it) => `
      <div class="powerup-pill">
        <span>${it.icon}</span>
        <div class="powerup-progress">
          <div class="powerup-fill" style="width:${Math.max(0, Math.min(100, it.pct))}%;background:${it.color}"></div>
        </div>
      </div>`
      )
      .join('');
  }

  function refreshHomeUI() {
    const save = game.save;
    $('home-wallet').textContent = save.coins;
    $('home-best').textContent = save.bestScore;
    $('home-char-name').textContent = SD.getCharById(save.selectedChar).name;
    $('home-greeting').textContent =
      SD.GREETINGS[Math.floor(Math.random() * SD.GREETINGS.length)];

    const debt = save.debtYuan || 0;
    $('home-debt').textContent = debt;
    $('btn-debt-pill').classList.toggle('hidden', debt <= 0);
    $('quest-dot').classList.toggle('hidden', !hasClaimableQuest(save));

    SD.sound.setConfig(save.sfxEnabled, save.bgmEnabled);
    $('btn-bgm').classList.toggle('muted', !save.bgmEnabled);
    $('btn-sfx').classList.toggle('muted', !save.sfxEnabled);
  }

  function getQuestProgress(save, q) {
    if (q.stat === 'bestScore') return save.bestScore || 0;
    return (save.stats && save.stats[q.stat]) || 0;
  }

  function hasClaimableQuest(save) {
    return SD.QUESTS.some((q) => {
      if (save.claimedQuests.includes(q.id)) return false;
      return getQuestProgress(save, q) >= q.target;
    });
  }

  // ==================== SHOP UI ====================
  function openShop(from) {
    shopReturnScreen = from;
    screenHome.classList.add('hidden');
    screenOver.classList.add('hidden');
    screenShop.classList.remove('hidden');
    renderShop();
  }

  function closeShop() {
    screenShop.classList.add('hidden');
    if (shopReturnScreen === 'gameover') {
      screenOver.classList.remove('hidden');
    } else {
      screenHome.classList.remove('hidden');
      refreshHomeUI();
    }
  }

  function renderShop() {
    const save = game.save;
    $('shop-wallet').textContent = save.coins;
    const list = $('shop-list');
    list.innerHTML = '';

    if (currentShopTab === 'characters') {
      for (const ch of SD.CHARACTERS) {
        const unlocked = save.unlockedChars.includes(ch.id);
        const equipped = save.selectedChar === ch.id;
        const item = document.createElement('div');
        item.className = 'shop-item' + (equipped ? ' equipped' : '');
        item.innerHTML = `
          <div class="shop-avatar" style="background:${ch.colors.outfit}22">${ch.emoji}</div>
          <div class="shop-info">
            <div class="shop-name">${ch.name}</div>
            <div class="shop-desc">${ch.desc}</div>
            <div class="shop-perk">${ch.perkText || ''}</div>
          </div>
        `;
        const btn = document.createElement('button');
        if (equipped) {
          btn.className = 'shop-action-btn equipped';
          btn.textContent = '使用中';
        } else if (unlocked) {
          btn.className = 'shop-action-btn equip';
          btn.textContent = '换上';
          btn.onclick = () => {
            SD.sound.playClick();
            save.selectedChar = ch.id;
            SD.saveData(save);
            renderShop();
            showToast(`已切换为 ${ch.name} ${ch.emoji}`);
          };
        } else {
          btn.className = 'shop-action-btn buy';
          btn.textContent = `🪙 ${ch.price}`;
          btn.disabled = save.coins < ch.price;
          btn.onclick = () => {
            if (save.coins < ch.price) return;
            save.coins -= ch.price;
            save.unlockedChars.push(ch.id);
            save.selectedChar = ch.id;
            SD.saveData(save);
            SD.sound.playPowerup();
            renderShop();
            showToast(`解锁成功！欢迎 ${ch.name} ${ch.emoji}`);
          };
        }
        item.appendChild(btn);
        list.appendChild(item);
      }
    } else if (currentShopTab === 'themes') {
      for (const th of SD.THEMES) {
        const unlocked = save.unlockedThemes.includes(th.id);
        const equipped = save.selectedTheme === th.id;
        const item = document.createElement('div');
        item.className = 'shop-item' + (equipped ? ' equipped' : '');
        item.innerHTML = `
          <div class="shop-avatar" style="background:linear-gradient(135deg,${th.skyTop},${th.skyBottom})">${th.emoji}</div>
          <div class="shop-info">
            <div class="shop-name">${th.name}</div>
            <div class="shop-desc">${th.desc}</div>
          </div>
        `;
        const btn = document.createElement('button');
        if (equipped) {
          btn.className = 'shop-action-btn equipped';
          btn.textContent = '使用中';
        } else if (unlocked) {
          btn.className = 'shop-action-btn equip';
          btn.textContent = '切换';
          btn.onclick = () => {
            SD.sound.playClick();
            save.selectedTheme = th.id;
            SD.saveData(save);
            renderShop();
            showToast(`场景已切换为 ${th.name} ${th.emoji}`);
          };
        } else {
          btn.className = 'shop-action-btn buy';
          btn.textContent = `🪙 ${th.price}`;
          btn.disabled = save.coins < th.price;
          btn.onclick = () => {
            if (save.coins < th.price) return;
            save.coins -= th.price;
            save.unlockedThemes.push(th.id);
            save.selectedTheme = th.id;
            SD.saveData(save);
            SD.sound.playPowerup();
            renderShop();
            showToast(`解锁新场景：${th.name} ${th.emoji}`);
          };
        }
        item.appendChild(btn);
        list.appendChild(item);
      }
    } else if (currentShopTab === 'upgrades') {
      for (const up of SD.UPGRADES) {
        const lv = save.upgrades[up.id] || 1;
        const isMax = lv >= up.maxLevel;
        const cost = Math.round(up.basePrice * Math.pow(1.45, lv - 1));
        const item = document.createElement('div');
        item.className = 'shop-item';
        item.innerHTML = `
          <div class="shop-avatar" style="background:#ffe3ee">${up.emoji}</div>
          <div class="shop-info">
            <div class="shop-name">${up.name} <small>Lv.${lv}/${up.maxLevel}</small></div>
            <div class="shop-desc">${up.desc}</div>
            <div class="shop-perk">${up.effectText ? up.effectText(lv) : ''}</div>
          </div>
        `;
        const btn = document.createElement('button');
        if (isMax) {
          btn.className = 'shop-action-btn equipped';
          btn.textContent = '已满级';
        } else {
          btn.className = 'shop-action-btn buy';
          btn.textContent = `🪙 ${cost}`;
          btn.disabled = save.coins < cost;
          btn.onclick = () => {
            if (save.coins < cost) return;
            save.coins -= cost;
            save.upgrades[up.id] = lv + 1;
            SD.saveData(save);
            SD.sound.playPowerup();
            renderShop();
            showToast(`${up.name} 升到 Lv.${lv + 1} 啦！`);
          };
        }
        item.appendChild(btn);
        list.appendChild(item);
      }
    } else if (currentShopTab === 'quests') {
      for (const q of SD.QUESTS) {
        const claimed = save.claimedQuests.includes(q.id);
        const cur = Math.min(q.target, getQuestProgress(save, q));
        const pct = Math.min(100, (cur / q.target) * 100);
        const ready = !claimed && cur >= q.target;

        const item = document.createElement('div');
        item.className = 'shop-item' + (ready ? ' equipped' : '');
        item.innerHTML = `
          <div class="shop-avatar" style="background:#fff3cc">🏆</div>
          <div class="shop-info">
            <div class="shop-name">${q.title} <small>(${cur}/${q.target})</small></div>
            <div class="shop-desc">${q.desc}</div>
            <div class="quest-bar"><div class="quest-bar-fill" style="width:${pct}%"></div></div>
          </div>
        `;
        const btn = document.createElement('button');
        if (claimed) {
          btn.className = 'shop-action-btn equipped';
          btn.textContent = '已领取';
        } else if (ready) {
          btn.className = 'shop-action-btn buy';
          btn.textContent = `领 🪙${q.reward}`;
          btn.onclick = () => {
            save.claimedQuests.push(q.id);
            save.coins += q.reward;
            SD.saveData(save);
            SD.sound.playRecord();
            renderShop();
            showToast(`🎉 领取任务奖励 +${q.reward} 金币！`);
          };
        } else {
          btn.className = 'shop-action-btn equip';
          btn.textContent = `🪙 ${q.reward}`;
          btn.disabled = true;
        }
        item.appendChild(btn);
        list.appendChild(item);
      }
    }
  }

  // ==================== BUTTON EVENTS ====================
  $('btn-start').onclick = () => { SD.sound.playClick(); game.startRun(); };
  $('btn-retry').onclick = () => { SD.sound.playClick(); game.startRun(); };
  $('btn-pause').onclick = () => { SD.sound.playClick(); game.pause(); };
  $('btn-resume').onclick = () => { SD.sound.playClick(); game.resume(); };
  $('btn-restart-pause').onclick = () => { SD.sound.playClick(); game.startRun(); };
  $('btn-home-pause').onclick = () => { SD.sound.playClick(); game.goHome(); };
  $('btn-over-home').onclick = () => { SD.sound.playClick(); game.goHome(); };
  $('btn-open-shop').onclick = () => { SD.sound.playClick(); openShop('home'); };
  $('btn-over-shop').onclick = () => { SD.sound.playClick(); openShop('gameover'); };
  $('btn-close-shop').onclick = () => { SD.sound.playClick(); closeShop(); };

  $('btn-open-help').onclick = () => {
    SD.sound.playClick();
    screenHelp.classList.remove('hidden');
  };
  $('btn-close-help').onclick = () => {
    SD.sound.playClick();
    screenHelp.classList.add('hidden');
  };
  $('btn-help-ok').onclick = () => {
    SD.sound.playClick();
    screenHelp.classList.add('hidden');
  };

  // Fake Ad & Debt IOU Handlers
  function handleSkipAdWithDebt() {
    SD.sound.playClick();
    game.save.debtYuan = (game.save.debtYuan || 0) + 5;
    SD.saveData(game.save);
    screenSheepAd.classList.add('hidden');
    screenOver.classList.remove('hidden');
    showToast(`💸 已记账！累计欠男朋友 ¥${game.save.debtYuan}（绝不真收钱～）`);
  }

  $('btn-skip-ad').onclick = handleSkipAdWithDebt;
  $('btn-skip-ad-bottom').onclick = handleSkipAdWithDebt;
  $('btn-sheep-retry').onclick = () => {
    SD.sound.playClick();
    sheepAd.start();
  };

  $('btn-debt-pill').onclick = () => {
    SD.sound.playClick();
    $('debt-modal-amount').textContent = game.save.debtYuan || 0;
    screenDebt.classList.remove('hidden');
  };
  $('btn-close-debt').onclick = () => {
    SD.sound.playClick();
    screenDebt.classList.add('hidden');
  };
  $('btn-keep-debt').onclick = () => {
    SD.sound.playClick();
    screenDebt.classList.add('hidden');
  };
  $('btn-clear-debt').onclick = () => {
    SD.sound.playRecord();
    game.save.debtYuan = 0;
    SD.saveData(game.save);
    screenDebt.classList.add('hidden');
    refreshHomeUI();
    showToast('💕 收到抱抱啦！欠款已全部清零～');
  };

  shieldBtn.onclick = (e) => {
    e.stopPropagation();
    game.activateShield(false);
  };

  $('btn-bgm').onclick = () => {
    game.save.bgmEnabled = !game.save.bgmEnabled;
    SD.saveData(game.save);
    SD.sound.setConfig(game.save.sfxEnabled, game.save.bgmEnabled);
    if (game.save.bgmEnabled) SD.sound.startBgm();
    $('btn-bgm').classList.toggle('muted', !game.save.bgmEnabled);
    showToast(game.save.bgmEnabled ? '背景音乐已开启 🎵' : '背景音乐已静音');
  };

  $('btn-sfx').onclick = () => {
    game.save.sfxEnabled = !game.save.sfxEnabled;
    SD.saveData(game.save);
    SD.sound.setConfig(game.save.sfxEnabled, game.save.bgmEnabled);
    if (game.save.sfxEnabled) SD.sound.playClick();
    $('btn-sfx').classList.toggle('muted', !game.save.sfxEnabled);
    showToast(game.save.sfxEnabled ? '游戏音效已开启 🔊' : '游戏音效已关闭');
  };

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => {
      SD.sound.playClick();
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentShopTab = btn.dataset.tab;
      renderShop();
    };
  });

  // ==================== KEYBOARD CONTROLS ====================
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (game.state === 'playing') {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') game.moveLane(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') game.moveLane(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') game.jump();
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') game.roll();
      else if (e.key === 'e' || e.key === 'E' || e.key === 'Shift') game.activateShield(false);
      else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') game.pause();
    } else if (game.state === 'paused') {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P' || e.key === ' ') game.resume();
    } else if (game.state === 'gameover') {
      if ((e.key === 'Enter' || e.key === ' ') && screenSheepAd.classList.contains('hidden')) {
        game.startRun();
      }
    }
  });

  // ==================== iOS / MOBILE TOUCH SWIPE & CHAINING ====================
  let touchStartX = 0;
  let touchStartY = 0;
  let anySwipeInTouch = false;
  let lastSwipeTime = 0;
  let lastSwipeAxis = '';
  let lastTapTime = 0;

  canvas.addEventListener('touchstart', (e) => {
    if (game.state !== 'playing') return;
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    anySwipeInTouch = false;
    lastSwipeAxis = '';
  }, { passive: true });

  canvas.addEventListener('touchmove', (e) => {
    if (game.state !== 'playing') return;
    // Prevent iOS Safari rubber-band scrolling & URL bar bounce mid-run
    e.preventDefault();

    const t = e.touches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    const threshold = 22;

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      const now = performance.now();
      const axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      // Allow immediate combo chaining on perpendicular axis (e.g. swipe right -> swipe up)
      const cooldown = axis === lastSwipeAxis ? 170 : 65;
      if (anySwipeInTouch && now - lastSwipeTime < cooldown) return;

      anySwipeInTouch = true;
      lastSwipeTime = now;
      lastSwipeAxis = axis;
      touchStartX = t.clientX;
      touchStartY = t.clientY;

      if (axis === 'x') {
        game.moveLane(dx > 0 ? 1 : -1);
      } else {
        if (dy < 0) game.jump();
        else game.roll();
      }
    }
  }, { passive: false });

  canvas.addEventListener('touchend', () => {
    if (game.state !== 'playing') return;
    if (!anySwipeInTouch) {
      const now = performance.now();
      if (now - lastTapTime < 280) {
        game.activateShield(false);
        lastTapTime = 0;
      } else {
        lastTapTime = now;
      }
    }
  }, { passive: true });

  // Block iOS Safari pinch-to-zoom gestures
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });

  // Pause automatically if user switches phone app / browser tab
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing') {
      game.pause();
    }
  });

  window.addEventListener('resize', () => {
    game.renderer.resize();
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      game.renderer.resize();
    });
  }

  // Boot!
  refreshHomeUI();
  game.startLoop();
})(window.SweetDash);

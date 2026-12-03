window.SweetDash = window.SweetDash || {};

(function (SD) {
  const TILE_TYPES = ['🍓', '🐱', '🌸', '🎀', '⭐', '🫧'];
  const TILE_SIZE = 50;
  const MAX_SLOTS = 7;

  // 18 tiles total (6 types x 3), arranged in 3 cute overlapping layers
  // Coordinates are in a 260 x 210 board space
  const LAYER_SLOTS = [
    // Layer 0 (bottom 3x3 = 9 tiles)
    { layer: 0, x: 40, y: 20 },  { layer: 0, x: 105, y: 20 },  { layer: 0, x: 170, y: 20 },
    { layer: 0, x: 40, y: 80 },  { layer: 0, x: 105, y: 80 },  { layer: 0, x: 170, y: 80 },
    { layer: 0, x: 40, y: 140 }, { layer: 0, x: 105, y: 140 }, { layer: 0, x: 170, y: 140 },
    // Layer 1 (middle 3x2 = 6 tiles, shifted so bottom layer peeks out)
    { layer: 1, x: 72, y: 48 },  { layer: 1, x: 138, y: 48 },
    { layer: 1, x: 72, y: 108 }, { layer: 1, x: 138, y: 108 },
    { layer: 1, x: 105, y: 14 }, { layer: 1, x: 105, y: 146 },
    // Layer 2 (top 3 tiles)
    { layer: 2, x: 64, y: 78 },  { layer: 2, x: 105, y: 78 },  { layer: 2, x: 146, y: 78 }
  ];

  class SheepAdGame {
    constructor(boardEl, trayEl, statusEl, callbacks) {
      this.boardEl = boardEl;
      this.trayEl = trayEl;
      this.statusEl = statusEl;
      this.callbacks = callbacks || {};
      this.tiles = [];
      this.tray = [];
      this.locked = false;
    }

    start() {
      this.locked = false;
      this.tray = [];

      // Create 3 of each of the 6 icons = 18 tiles, shuffled
      const pool = [];
      for (const icon of TILE_TYPES) {
        pool.push(icon, icon, icon);
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      this.tiles = LAYER_SLOTS.map((slot, idx) => ({
        id: idx,
        icon: pool[idx],
        layer: slot.layer,
        x: slot.x,
        y: slot.y,
        removed: false
      }));

      this.statusEl.textContent = '凑齐 3 个相同图案即可消除，过关免欠款还送 20 金币！';
      this.render();
    }

    isCovered(tile) {
      for (const other of this.tiles) {
        if (other.removed || other.layer <= tile.layer) continue;
        if (Math.abs(other.x - tile.x) < TILE_SIZE * 0.82 && Math.abs(other.y - tile.y) < TILE_SIZE * 0.82) {
          return true;
        }
      }
      return false;
    }

    pickTile(tile) {
      if (this.locked || tile.removed || this.isCovered(tile)) return;
      if (this.tray.length >= MAX_SLOTS) return;

      tile.removed = true;
      SD.sound.playClick();

      // Insert next to matching icon in tray for satisfying visual grouping
      const matchIdx = this.tray.findIndex((t) => t.icon === tile.icon);
      if (matchIdx !== -1) {
        this.tray.splice(matchIdx, 0, tile);
      } else {
        this.tray.push(tile);
      }

      // Check for 3-of-a-kind match
      const counts = {};
      for (const t of this.tray) {
        counts[t.icon] = (counts[t.icon] || 0) + 1;
      }

      let matchedIcon = null;
      for (const icon in counts) {
        if (counts[icon] >= 3) {
          matchedIcon = icon;
          break;
        }
      }

      if (matchedIcon) {
        let removedCount = 0;
        this.tray = this.tray.filter((t) => {
          if (t.icon === matchedIcon && removedCount < 3) {
            removedCount++;
            return false;
          }
          return true;
        });
        SD.sound.playPowerup();
      }

      this.render();

      // Win check
      const remaining = this.tiles.filter((t) => !t.removed).length;
      if (remaining === 0 && this.tray.length === 0) {
        this.locked = true;
        this.statusEl.textContent = '🎉 太聪明啦！羊了个羊通关成功，+20 金币！';
        SD.sound.playRecord();
        setTimeout(() => {
          if (this.callbacks.onWin) this.callbacks.onWin();
        }, 750);
        return;
      }

      // Full tray check
      if (this.tray.length >= MAX_SLOTS) {
        this.locked = true;
        this.statusEl.textContent = '槽位满啦 😅 点下方「重摆本局」或直接跳过（记账 ¥5）！';
        SD.sound.playCrash();
      }
    }

    render() {
      this.boardEl.innerHTML = '';
      for (const tile of this.tiles) {
        if (tile.removed) continue;
        const covered = this.isCovered(tile);
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'sheep-tile' + (covered ? ' covered' : '');
        el.style.left = tile.x + 'px';
        el.style.top = tile.y + 'px';
        el.style.zIndex = String(tile.layer * 10 + 1);
        el.textContent = tile.icon;
        if (!covered) {
          el.onclick = () => this.pickTile(tile);
        }
        this.boardEl.appendChild(el);
      }

      this.trayEl.innerHTML = '';
      for (let i = 0; i < MAX_SLOTS; i++) {
        const slot = document.createElement('div');
        slot.className = 'sheep-slot' + (this.tray[i] ? ' filled' : '');
        slot.textContent = this.tray[i] ? this.tray[i].icon : '';
        this.trayEl.appendChild(slot);
      }
    }
  }

  SD.SheepAdGame = SheepAdGame;
})(window.SweetDash);

(function () {
  const { Input } = window.Catendog;
  const MAX_DELTA = 0.1;
  const COLS = 11;
  const ROWS = 20;
  const BASE_CELL_SIZE = 32;
  const BORDER_WIDTH = 4;
  const MIN_UI_SCALE = 0.7;
  const HUD_DESIGN_HEIGHT = 154;
  const HUD_HEIGHT_FACTOR = HUD_DESIGN_HEIGHT / BASE_CELL_SIZE;
  const MIN_MARGIN = 10;
  const MAX_MARGIN = 40;
  const MARGIN_FACTOR = 0.05;
  const PORTRAIT_GAP_FACTOR = 0.35;

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.input = new Input(canvas);
      this.elapsed = 0;
      this.score = 0;
      this.level = 1;

      this.cols = COLS;
      this.rows = ROWS;
      this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

      this.dpr = 1;
      this.width = 0;
      this.height = 0;
      this.cellSize = BASE_CELL_SIZE;
      this.borderWidth = BORDER_WIDTH;
      this.uiScale = 1;
      this.fieldX = 0;
      this.fieldY = 0;
      this.fieldWidth = COLS * BASE_CELL_SIZE;
      this.fieldHeight = ROWS * BASE_CELL_SIZE;
      this.statsX = 0;
      this.statsY = 0;

      this.frame = this.frame.bind(this);
      this.handleResize = this.handleResize.bind(this);
    }

    start() {
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleResize);
      this.resize();
      this.lastTime = performance.now();
      this.update(0);
      this.render();
      requestAnimationFrame(this.frame);
    }

    destroy() {
      window.removeEventListener('resize', this.handleResize);
      window.removeEventListener('orientationchange', this.handleResize);
      this.input.destroy();
    }

    handleResize() {
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      this.width = Math.max(1, rect.width);
      this.height = Math.max(1, rect.height);
      this.dpr = dpr;
      this.canvas.width = Math.max(1, Math.round(this.width * dpr));
      this.canvas.height = Math.max(1, Math.round(this.height * dpr));
      this.computeLayout();
    }

    computeLayout() {
      const margin = Math.min(
        MAX_MARGIN,
        Math.max(MIN_MARGIN, Math.round(Math.min(this.width, this.height) * MARGIN_FACTOR)),
      );
      const gap = Math.max(8, Math.round(margin * PORTRAIT_GAP_FACTOR));
      const portrait = this.height >= this.width;

      let cellSize;
      if (portrait) {
        const byWidth = (this.width - margin * 2) / COLS;
        let byHeight = (this.height - margin * 2 - gap) / (ROWS + HUD_HEIGHT_FACTOR);
        if (byHeight / BASE_CELL_SIZE < MIN_UI_SCALE) {
          byHeight = (
            this.height - margin * 2 - gap - HUD_DESIGN_HEIGHT * MIN_UI_SCALE
          ) / ROWS;
        }
        cellSize = Math.floor(Math.min(byWidth, byHeight));
      } else {
        const byHeight = (this.height - margin * 2) / ROWS;
        const byWidth = (this.width - margin * 2) / COLS;
        cellSize = Math.floor(Math.min(byHeight, byWidth));
      }

      cellSize = Math.max(8, cellSize);
      this.cellSize = cellSize;
      this.fieldWidth = COLS * cellSize;
      this.fieldHeight = ROWS * cellSize;
      this.borderWidth = Math.max(3, Math.round(BORDER_WIDTH * (cellSize / BASE_CELL_SIZE)));
      this.uiScale = Math.max(cellSize / BASE_CELL_SIZE, MIN_UI_SCALE);
      this.fieldX = Math.round((this.width - this.fieldWidth) / 2);
      this.statsX = this.width - margin;

      if (portrait) {
        const hudHeight = HUD_DESIGN_HEIGHT * this.uiScale;
        const totalHeight = hudHeight + gap + this.fieldHeight;
        const startY = Math.max(margin, Math.round((this.height - totalHeight) / 2));
        this.statsY = startY;
        this.fieldY = Math.round(startY + hudHeight + gap);
      } else {
        this.statsY = margin;
        this.fieldY = Math.round((this.height - this.fieldHeight) / 2);
      }
    }

    frame(now) {
      const delta = Math.min((now - this.lastTime) / 1000, MAX_DELTA);
      this.lastTime = now;
      this.update(delta);
      this.render();
      this.input.endFrame();
      requestAnimationFrame(this.frame);
    }

    update(delta) {
      this.elapsed += delta;
    }

    render() {
      const {
        ctx,
        width,
        height,
        fieldX,
        fieldY,
        fieldWidth,
        fieldHeight,
        borderWidth,
        cellSize,
        board,
      } = this;
      const { colors } = window.Catendog;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      ctx.fillStyle = colors.background;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = colors.field;
      ctx.fillRect(fieldX, fieldY, fieldWidth, fieldHeight);

      for (let row = 0; row < board.length; row += 1) {
        for (let col = 0; col < board[row].length; col += 1) {
          const color = board[row][col];
          if (color === null) {
            continue;
          }
          ctx.fillStyle = color;
          ctx.fillRect(
            fieldX + col * cellSize,
            fieldY + row * cellSize,
            cellSize,
            cellSize,
          );
        }
      }

      ctx.fillStyle = colors.border;
      ctx.fillRect(fieldX - borderWidth, fieldY, borderWidth, fieldHeight + borderWidth);
      ctx.fillRect(fieldX + fieldWidth, fieldY, borderWidth, fieldHeight + borderWidth);
      ctx.fillRect(
        fieldX - borderWidth,
        fieldY + fieldHeight,
        fieldWidth + borderWidth * 2,
        borderWidth,
      );

      this.renderStats();
    }

    renderStats() {
      const { ctx, statsX, statsY, uiScale } = this;
      const { colors } = window.Catendog;
      const fontFamily = 'system-ui, sans-serif';
      const labelSize = 18 * uiScale;
      const scoreSize = 48 * uiScale;
      const levelSize = 32 * uiScale;

      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';

      ctx.font = `600 ${labelSize}px ${fontFamily}`;
      ctx.fillStyle = colors.textMuted;
      ctx.fillText('ОЧКИ', statsX, statsY);

      ctx.font = `700 ${scoreSize}px ${fontFamily}`;
      ctx.fillStyle = colors.score;
      ctx.fillText(String(this.score), statsX, statsY + 22 * uiScale);

      ctx.font = `600 ${labelSize}px ${fontFamily}`;
      ctx.fillStyle = colors.textMuted;
      ctx.fillText('УРОВЕНЬ', statsX, statsY + 100 * uiScale);

      ctx.font = `700 ${levelSize}px ${fontFamily}`;
      ctx.fillStyle = colors.level;
      ctx.fillText(String(this.level), statsX, statsY + 122 * uiScale);
    }
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.Game = Game;
})();

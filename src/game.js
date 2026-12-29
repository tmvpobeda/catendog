(function () {
  const { Input } = window.Catendog;
  const STATUSES = {
    PENDING: 'pending',
    PLAYING: 'playing',
    PAUSED: 'paused',
    FINISHED: 'finished',
  };
  const MAX_DELTA = 0.1;
  const HARD_DROP_LOCKOUT_SECONDS = 0.25;
  const HARD_DROP_SCORE = 1;
  const UNDER_PIN_SCORE = 10;
  const MONOCHROME_ROW_SCORE = 11;
  const MAX_LEVEL = 10;
  const FIGURES_PER_LEVEL = 10;
  const COLOR_CHANGE_INTERVAL = 4;
  const ACTIVE_CELL_ALPHA = 0.55;
  const HORIZONTAL_ANIM_SPEED = 18;
  const ROTATION_ANIM_DURATION = 0.07;
  const DROP_ANIM_MIN_DURATION = 0.05;
  const DROP_ANIM_MAX_DURATION = 0.12;
  const GESTURE_STEP_FACTOR = 0.7;
  const GESTURE_SWIPE_FACTOR = 1.2;
  const GESTURE_MIN_SWIPE_DISTANCE = 28;
  const CLEAR_SHRINK_DURATION = 0.14;
  const CLEAR_CLOUD_DURATION = 0.12;
  const CLEAR_FALL_DURATION = 0.12;
  const CLEAR_FALL_STAGGER = 0.006;
  const CLEAR_MIN_SCALE = 0.1;
  const FIELD_SHIFT_INTERVAL = 4;
  const FIELD_SHIFT_ANIM_DURATION = 0.22;
  const COLS = 11;
  const ROWS = 20;
  const BASE_CELL_SIZE = 32;
  const BORDER_WIDTH = 4;
  const MIN_UI_SCALE = 0.7;
  const HUD_DESIGN_HEIGHT = 288;
  const HUD_HEIGHT_FACTOR = HUD_DESIGN_HEIGHT / BASE_CELL_SIZE;
  const MIN_MARGIN = 10;
  const MAX_MARGIN = 40;
  const MARGIN_FACTOR = 0.05;
  const PORTRAIT_GAP_FACTOR = 0.35;

  function easeOutCubic(progress) {
    const clamped = Math.min(1, Math.max(0, progress));
    return 1 - (1 - clamped) ** 3;
  }

  function lerp(from, to, progress) {
    return from + (to - from) * progress;
  }

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.input = new Input(canvas);
      this.elapsed = 0;
      this.score = 0;
      this.level = 1;
      this.figuresInLevel = 0;
      this.totalFigures = 0;
      this.totalClearedRows = 0;
      this.status = STATUSES.PENDING;
      this.figure = null;
      this.figureAge = 0;
      this.tickAccumulator = 0;
      this.locksSinceColorChange = 0;
      this.colorChangedRow = null;
      this.colorChangedRowScore = 0;
      this.colorAlgorithm = 'uniform';
      this.renderCol = 0;
      this.rotationAnimation = null;
      this.dropAnimation = null;
      this.clearAnimation = null;
      this.fieldShiftAnimation = null;
      this.pointerGesture = null;

      this.startButton = document.getElementById('start-button');
      this.pauseButton = document.getElementById('pause-button');
      this.resumeButton = document.getElementById('resume-button');
      this.rulesButton = document.getElementById('rules-button');
      this.blurOverlay = document.getElementById('field-blur');
      this.rulesPanel = document.getElementById('rules-panel');
      this.rulesOpen = false;
      this.statusBeforeRules = null;

      this.cols = COLS;
      this.rows = ROWS;
      this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      this.hiddenRows = [];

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
      this.handleStartClick = () => this.startGame();
      this.handlePauseClick = () => this.pauseGame();
      this.handleResumeClick = () => this.resumeGame();
      this.handleRulesClick = () => this.toggleRules();

      this.startButton.addEventListener('click', this.handleStartClick);
      this.pauseButton.addEventListener('click', this.handlePauseClick);
      this.resumeButton.addEventListener('click', this.handleResumeClick);
      this.rulesButton.addEventListener('click', this.handleRulesClick);
      this.updateControls();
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
      this.startButton.removeEventListener('click', this.handleStartClick);
      this.pauseButton.removeEventListener('click', this.handlePauseClick);
      this.resumeButton.removeEventListener('click', this.handleResumeClick);
      this.rulesButton.removeEventListener('click', this.handleRulesClick);
      this.input.destroy();
    }

    toggleRules() {
      const opening = !this.rulesOpen;
      this.rulesOpen = opening;
      if (opening) {
        this.statusBeforeRules = this.status;
        if (this.status === STATUSES.PLAYING) {
          this.setStatus(STATUSES.PAUSED);
        }
        this.rulesPanel.scrollTop = 0;
        this.rulesPanel.focus({ preventScroll: true });
      } else {
        const shouldResume = (
          this.statusBeforeRules === STATUSES.PLAYING
          && this.status === STATUSES.PAUSED
        );
        this.statusBeforeRules = null;
        if (shouldResume) {
          this.setStatus(STATUSES.PLAYING);
        }
      }
      this.updateControls();
    }

    startGame() {
      if (this.status === STATUSES.PENDING || this.status === STATUSES.FINISHED) {
        this.resetGame();
        this.setStatus(STATUSES.PLAYING);
        this.spawnFigure();
      }
    }

    resetGame() {
      this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      this.hiddenRows = [];
      this.score = 0;
      this.level = 1;
      this.figuresInLevel = 0;
      this.totalFigures = 0;
      this.totalClearedRows = 0;
      this.elapsed = 0;
      this.tickAccumulator = 0;
      this.figure = null;
      this.figureAge = 0;
      this.locksSinceColorChange = 0;
      this.colorChangedRow = null;
      this.colorChangedRowScore = 0;
      this.renderCol = 0;
      this.rotationAnimation = null;
      this.dropAnimation = null;
      this.clearAnimation = null;
      this.fieldShiftAnimation = null;
      this.pointerGesture = null;
    }

    pauseGame() {
      if (this.status === STATUSES.PLAYING) {
        this.setStatus(STATUSES.PAUSED);
      }
    }

    resumeGame() {
      if (this.status === STATUSES.PAUSED) {
        this.setStatus(STATUSES.PLAYING);
      }
    }

    finishGame() {
      if (this.status === STATUSES.PLAYING || this.status === STATUSES.PAUSED) {
        this.setStatus(STATUSES.FINISHED);
      }
    }

    setStatus(status) {
      if (!Object.values(STATUSES).includes(status)) {
        throw new Error(`Unknown game status: ${status}`);
      }
      this.status = status;
      this.updateControls();
    }

    updateControls() {
      const showGameControls = !this.rulesOpen;
      this.startButton.hidden = (
        !showGameControls
        || (this.status !== STATUSES.PENDING && this.status !== STATUSES.FINISHED)
      );
      this.pauseButton.hidden = !showGameControls || this.status !== STATUSES.PLAYING;
      this.resumeButton.hidden = !showGameControls || this.status !== STATUSES.PAUSED;
      this.blurOverlay.hidden = this.status !== STATUSES.PAUSED;
      this.rulesPanel.hidden = !this.rulesOpen;
      this.rulesButton.textContent = this.rulesOpen ? 'Закрыть правила' : 'Правила';
    }

    updateBlurOverlay() {
      const border = this.borderWidth;
      this.blurOverlay.style.left = `${this.fieldX - border}px`;
      this.blurOverlay.style.top = `${this.fieldY}px`;
      this.blurOverlay.style.width = `${this.fieldWidth + border * 2}px`;
      this.blurOverlay.style.height = `${this.fieldHeight + border}px`;
      const blurRadius = Math.max(4, Math.round(this.cellSize * 0.35));
      this.blurOverlay.style.setProperty('--field-blur-radius', `${blurRadius}px`);
    }

    updateRulesPanelStyle() {
      const { rulesPanel, fieldX, fieldY, fieldWidth, fieldHeight, cellSize } = this;
      rulesPanel.style.left = `${fieldX}px`;
      rulesPanel.style.top = `${fieldY}px`;
      rulesPanel.style.width = `${fieldWidth}px`;
      rulesPanel.style.height = `${fieldHeight}px`;
      const fontSize = Math.max(14, Math.min(24, Math.round(cellSize * 0.6)));
      rulesPanel.style.setProperty('--rules-font-size', `${fontSize}px`);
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

      this.updateBlurOverlay();
      this.updateRulesPanelStyle();
    }

    frame(now) {
      const delta = Math.min((now - this.lastTime) / 1000, MAX_DELTA);
      this.lastTime = now;
      this.update(delta);
      this.render();
      this.input.endFrame();
      requestAnimationFrame(this.frame);
    }

    spawnFigure() {
      const figure = window.Catendog.createFigure({
        colorAlgorithm: this.colorAlgorithm,
      });
      const minX = Math.min(...figure.cells.map((cell) => cell.x));
      const maxX = Math.max(...figure.cells.map((cell) => cell.x));
      const minY = Math.min(...figure.cells.map((cell) => cell.y));
      figure.col = Math.floor((COLS - (maxX - minX + 1)) / 2) - minX;
      figure.row = -minY;

      if (!this.canPlaceFigure(figure, figure.col, figure.row)) {
        this.figure = null;
        this.finishGame();
        return false;
      }

      this.figure = figure;
      this.figureAge = 0;
      this.tickAccumulator = 0;
      this.renderCol = figure.col;
      this.rotationAnimation = null;
      this.dropAnimation = null;
      this.pointerGesture = null;
      return true;
    }

    canPlaceFigure(figure, col, row) {
      for (const cell of figure.cells) {
        const boardCol = col + cell.x;
        const boardRow = row + cell.y;
        if (boardCol < 0 || boardCol >= COLS || boardRow < 0 || boardRow >= ROWS) {
          return false;
        }
        if (this.board[boardRow][boardCol] !== null) {
          return false;
        }
      }
      return true;
    }

    moveFigure(dx, dy) {
      if (!this.figure) {
        return false;
      }
      const col = this.figure.col + dx;
      const row = this.figure.row + dy;
      if (!this.canPlaceFigure(this.figure, col, row)) {
        return false;
      }
      this.figure.col = col;
      this.figure.row = row;
      return true;
    }

    rotateFigure() {
      if (!this.figure) {
        return false;
      }
      const currentVisualCells = this.getVisualCells();
      const rotatedCells = this.figure.cells.map((cell) => ({
        x: -cell.y,
        y: cell.x,
        color: cell.color,
      }));
      const candidate = { ...this.figure, cells: rotatedCells };
      const offsets = [
        [0, 0],
        [-1, 0],
        [1, 0],
        [-2, 0],
        [2, 0],
        [0, -1],
        [0, 1],
        [0, -2],
        [0, 2],
      ];

      for (const [offsetX, offsetY] of offsets) {
        const col = this.figure.col + offsetX;
        const row = this.figure.row + offsetY;
        if (this.canPlaceFigure(candidate, col, row)) {
          this.figure.cells = rotatedCells;
          this.figure.col = col;
          this.figure.row = row;
          this.rotationAnimation = {
            fromCells: currentVisualCells,
            elapsed: 0,
            duration: ROTATION_ANIM_DURATION,
          };
          return true;
        }
      }
      return false;
    }

    hardDrop() {
      if (!this.figure || this.figureAge < HARD_DROP_LOCKOUT_SECONDS) {
        return;
      }
      if (!this.canPlaceFigure(this.figure, this.figure.col, this.figure.row + 1)) {
        this.lockFigure();
        return;
      }
      const fromRow = this.getVisualRow();
      let dropped = false;
      while (this.canPlaceFigure(this.figure, this.figure.col, this.figure.row + 1)) {
        this.figure.row += 1;
        dropped = true;
      }
      if (dropped) {
        this.addScore(HARD_DROP_SCORE);
        const distance = this.figure.row - fromRow;
        const interval = 1 / window.Catendog.tickRates[this.level];
        const remaining = Math.max(0.01, interval - this.tickAccumulator);
        const duration = Math.min(
          remaining,
          Math.max(DROP_ANIM_MIN_DURATION, Math.min(DROP_ANIM_MAX_DURATION, distance * 0.01)),
        );
        this.dropAnimation = {
          fromRow,
          elapsed: 0,
          duration,
        };
      }
    }

    handleInput() {
      if (this.input.wasPressed('ArrowLeft')) {
        this.moveFigure(-1, 0);
      }
      if (this.input.wasPressed('ArrowRight')) {
        this.moveFigure(1, 0);
      }
      if (this.input.wasPressed('ArrowUp')) {
        this.rotateFigure();
      }
      if (this.input.wasPressed('ArrowDown')) {
        this.hardDrop();
      }
      this.handleGestures();
    }

    handleGestures() {
      if (!this.figure) {
        this.pointerGesture = null;
        return;
      }
      const pointer = this.input.pointer;
      if (pointer.justPressed) {
        this.pointerGesture = {
          startX: pointer.x,
          startY: pointer.y,
          anchorX: pointer.x,
          verticalUsed: false,
        };
      }

      const gesture = this.pointerGesture;
      if (!gesture) {
        return;
      }

      const stepDistance = Math.max(
        this.cellSize * GESTURE_STEP_FACTOR,
        14,
      );
      const swipeDistance = Math.max(
        this.cellSize * GESTURE_SWIPE_FACTOR,
        GESTURE_MIN_SWIPE_DISTANCE,
      );

      if (pointer.down || pointer.justReleased) {
        const totalDx = pointer.x - gesture.startX;
        const totalDy = pointer.y - gesture.startY;

        if (
          !gesture.verticalUsed
          && Math.abs(totalDy) >= swipeDistance
          && Math.abs(totalDy) > Math.abs(totalDx)
        ) {
          gesture.verticalUsed = true;
          if (totalDy < 0) {
            this.rotateFigure();
          } else {
            this.hardDrop();
          }
        } else if (!gesture.verticalUsed) {
          let offsetX = pointer.x - gesture.anchorX;
          while (Math.abs(offsetX) >= stepDistance) {
            const direction = Math.sign(offsetX);
            this.moveFigure(direction, 0);
            gesture.anchorX += direction * stepDistance;
            offsetX = pointer.x - gesture.anchorX;
          }
        }
      }

      if (pointer.justReleased) {
        this.pointerGesture = null;
      }
    }

    processTick() {
      if (!this.figure) {
        this.spawnFigure();
        return;
      }
      if (this.canPlaceFigure(this.figure, this.figure.col, this.figure.row + 1)) {
        this.figure.row += 1;
      } else {
        this.lockFigure();
      }
    }

    lockFigure() {
      const { figure } = this;
      if (!figure) {
        return;
      }
      this.processColorChangeBeforeLock();
      if (this.isUnderPinned(figure)) {
        this.addScore(UNDER_PIN_SCORE);
      }
      for (const cell of figure.cells) {
        this.board[figure.row + cell.y][figure.col + cell.x] = cell.color;
      }
      this.figure = null;
      this.resolveLockedFigure();
      this.registerFixedFigure();
      if (this.status === STATUSES.PLAYING && !this.clearAnimation) {
        this.afterFigureResolved();
      }
    }

    registerFixedFigure() {
      this.figuresInLevel += 1;
      this.totalFigures += 1;
      if (this.figuresInLevel < this.getLevelFigureGoal()) {
        return;
      }
      if (this.level < MAX_LEVEL) {
        this.level += 1;
      }
      this.figuresInLevel = 0;
    }

    getLevelFigureGoal() {
      return this.level * FIGURES_PER_LEVEL;
    }

    addScore(points) {
      this.score += points * this.level;
    }

    isUnderPinned(figure) {
      for (const cell of figure.cells) {
        const row = figure.row + cell.y - 1;
        const col = figure.col + cell.x;
        if (row >= 0 && this.board[row][col] !== null) {
          return true;
        }
      }
      return false;
    }

    processColorChangeBeforeLock() {
      this.colorChangedRow = null;
      this.colorChangedRowScore = 0;
      this.locksSinceColorChange += 1;
      if (this.locksSinceColorChange < COLOR_CHANGE_INTERVAL) {
        return;
      }
      this.locksSinceColorChange = 0;
      this.tryChangeRowColor();
    }

    tryChangeRowColor() {
      const fullRows = [];
      for (let row = ROWS - 1; row >= 0; row -= 1) {
        const cells = this.board[row];
        if (cells.every((cell) => cell !== null)) {
          fullRows.push(row);
        }
      }
      if (fullRows.length === 0) {
        return false;
      }

      const rowIndex = fullRows[Math.floor(Math.random() * fullRows.length)];
      const { COLOR_TYPES } = window.Catendog;
      const row = this.board[rowIndex];
      const redCount = row.filter((cell) => cell === COLOR_TYPES.RED).length;
      const yellowCount = row.length - redCount;
      const minority = redCount < yellowCount ? COLOR_TYPES.RED : COLOR_TYPES.YELLOW;
      const majority = minority === COLOR_TYPES.RED ? COLOR_TYPES.YELLOW : COLOR_TYPES.RED;
      for (let col = 0; col < COLS; col += 1) {
        if (row[col] === minority) {
          row[col] = majority;
        }
      }
      this.colorChangedRow = row;
      this.colorChangedRowScore = Math.max(redCount, yellowCount);
      return true;
    }

    getVisualCells() {
      if (!this.figure) {
        return [];
      }
      if (!this.rotationAnimation) {
        return this.figure.cells;
      }
      const progress = easeOutCubic(
        this.rotationAnimation.elapsed / this.rotationAnimation.duration,
      );
      return this.figure.cells.map((cell, index) => {
        const from = this.rotationAnimation.fromCells[index];
        return {
          x: lerp(from.x, cell.x, progress),
          y: lerp(from.y, cell.y, progress),
          color: cell.color,
        };
      });
    }

    getVisualRow() {
      if (!this.figure) {
        return 0;
      }
      if (this.dropAnimation) {
        const progress = easeOutCubic(
          this.dropAnimation.elapsed / this.dropAnimation.duration,
        );
        return lerp(this.dropAnimation.fromRow, this.figure.row, progress);
      }
      const interval = 1 / window.Catendog.tickRates[this.level];
      const canFall = this.canPlaceFigure(
        this.figure,
        this.figure.col,
        this.figure.row + 1,
      );
      const progress = canFall ? Math.min(1, this.tickAccumulator / interval) : 0;
      return this.figure.row + progress;
    }

    updateAnimations(delta) {
      if (!this.figure) {
        this.rotationAnimation = null;
        this.dropAnimation = null;
        return;
      }

      const columnStep = HORIZONTAL_ANIM_SPEED * delta;
      if (this.renderCol < this.figure.col) {
        this.renderCol = Math.min(this.figure.col, this.renderCol + columnStep);
      } else if (this.renderCol > this.figure.col) {
        this.renderCol = Math.max(this.figure.col, this.renderCol - columnStep);
      }

      if (this.rotationAnimation) {
        this.rotationAnimation.elapsed += delta;
        if (this.rotationAnimation.elapsed >= this.rotationAnimation.duration) {
          this.rotationAnimation = null;
        }
      }
      if (this.dropAnimation) {
        this.dropAnimation.elapsed += delta;
        if (this.dropAnimation.elapsed >= this.dropAnimation.duration) {
          this.dropAnimation = null;
        }
      }
    }

    resolveLockedFigure() {
      const clearedRows = [];
      let rawScore = 0;
      for (let row = 0; row < ROWS; row += 1) {
        const rowCells = this.board[row];
        const firstCell = rowCells[0];
        const isFullMonochrome = (
          firstCell !== null && rowCells.every((cell) => cell === firstCell)
        );
        if (!isFullMonochrome) {
          continue;
        }
        clearedRows.push(row);
        if (rowCells === this.colorChangedRow) {
          rawScore += this.colorChangedRowScore;
        } else {
          rawScore += MONOCHROME_ROW_SCORE;
        }
      }

      this.colorChangedRow = null;
      this.colorChangedRowScore = 0;
      if (rawScore > 0) {
        this.addScore(rawScore * clearedRows.length);
      }
      if (clearedRows.length > 0) {
        this.startClearAnimation(clearedRows);
      }
    }

    startClearAnimation(clearedRows) {
      const fallDelay = (ROWS - 1) * CLEAR_FALL_STAGGER;
      this.clearAnimation = {
        rows: clearedRows,
        rowSet: new Set(clearedRows),
        elapsed: 0,
        totalDuration: (
          CLEAR_SHRINK_DURATION
          + CLEAR_CLOUD_DURATION
          + fallDelay
          + CLEAR_FALL_DURATION
        ),
      };
    }

    updateClearAnimation(delta) {
      this.clearAnimation.elapsed += delta;
      if (this.clearAnimation.elapsed < this.clearAnimation.totalDuration) {
        return;
      }
      const { rowSet } = this.clearAnimation;
      const remainingRows = this.board.filter((_, row) => !rowSet.has(row));
      while (remainingRows.length < ROWS) {
        remainingRows.unshift(Array(COLS).fill(null));
      }
      this.board = remainingRows;
      this.totalClearedRows += rowSet.size;
      this.clearAnimation = null;
      if (this.status === STATUSES.PLAYING) {
        this.afterFigureResolved();
      }
    }

    afterFigureResolved() {
      if (this.status !== STATUSES.PLAYING) {
        return;
      }
      if (this.totalFigures % FIELD_SHIFT_INTERVAL === 0) {
        const direction = this.getFieldShiftDirection();
        if (direction !== 0) {
          this.fieldShiftAnimation = {
            direction,
            elapsed: 0,
            duration: FIELD_SHIFT_ANIM_DURATION,
          };
          return;
        }
      }
      this.spawnFigure();
    }

    getTopNonEmptyRow() {
      for (let row = 0; row < ROWS; row += 1) {
        if (this.board[row].some((cell) => cell !== null)) {
          return row;
        }
      }
      return null;
    }

    hasBottomBorder() {
      if (this.hiddenRows.length > 0) {
        return false;
      }
      if (this.fieldShiftAnimation && this.fieldShiftAnimation.direction > 0) {
        return false;
      }
      return true;
    }

    getFieldShiftDirection() {
      const topRow = this.getTopNonEmptyRow();
      if (topRow === null) {
        return 0;
      }
      if (topRow <= ROWS / 2) {
        return 1;
      }
      if (topRow >= (ROWS * 3) / 4 && this.hiddenRows.length > 0) {
        return -1;
      }
      return 0;
    }

    updateFieldShiftAnimation(delta) {
      this.fieldShiftAnimation.elapsed += delta;
      if (this.fieldShiftAnimation.elapsed < this.fieldShiftAnimation.duration) {
        return;
      }
      const { direction } = this.fieldShiftAnimation;
      if (direction > 0) {
        this.hiddenRows.unshift(this.board[ROWS - 1]);
        this.board = [
          Array(COLS).fill(null),
          ...this.board.slice(0, ROWS - 1),
        ];
      } else {
        const broughtUp = this.hiddenRows.shift();
        this.board = [
          ...this.board.slice(1),
          broughtUp || Array(COLS).fill(null),
        ];
      }
      this.fieldShiftAnimation = null;
      if (this.status === STATUSES.PLAYING) {
        this.spawnFigure();
      }
    }

    getFieldShiftOffset() {
      if (!this.fieldShiftAnimation) {
        return 0;
      }
      const progress = easeOutCubic(
        this.fieldShiftAnimation.elapsed / this.fieldShiftAnimation.duration,
      );
      return this.fieldShiftAnimation.direction * progress;
    }

    update(delta) {
      if (this.status !== STATUSES.PLAYING) {
        return;
      }
      if (this.clearAnimation) {
        this.updateClearAnimation(delta);
        return;
      }
      if (this.fieldShiftAnimation) {
        this.updateFieldShiftAnimation(delta);
        return;
      }
      this.elapsed += delta;
      this.tickAccumulator += delta;
      if (this.figure) {
        this.figureAge += delta;
      }
      this.handleInput();

      const frequency = window.Catendog.tickRates[this.level];
      const tickInterval = 1 / frequency;
      while (this.tickAccumulator >= tickInterval && this.status === STATUSES.PLAYING) {
        this.tickAccumulator -= tickInterval;
        this.processTick();
      }
      this.updateAnimations(delta);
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
        board,
      } = this;
      const { colors } = window.Catendog;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      ctx.fillStyle = colors.background;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = colors.field;
      ctx.fillRect(fieldX, fieldY, fieldWidth, fieldHeight);

      ctx.strokeStyle = colors.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let col = 1; col < COLS; col += 1) {
        const x = fieldX + col * this.cellSize + 0.5;
        ctx.moveTo(x, fieldY);
        ctx.lineTo(x, fieldY + fieldHeight);
      }
      for (let row = 1; row < ROWS; row += 1) {
        const y = fieldY + row * this.cellSize + 0.5;
        ctx.moveTo(fieldX, y);
        ctx.lineTo(fieldX + fieldWidth, y);
      }
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(fieldX, fieldY, fieldWidth, fieldHeight);
      ctx.clip();

      const fieldShiftOffset = this.getFieldShiftOffset();
      for (let row = 0; row < board.length; row += 1) {
        if (this.clearAnimation && this.clearAnimation.rowSet.has(row)) {
          this.renderClearingRow(row);
          continue;
        }
        const fallOffset = this.getRowFallOffset(row) + fieldShiftOffset;
        for (let col = 0; col < board[row].length; col += 1) {
          const type = board[row][col];
          if (type === null) {
            continue;
          }
          this.drawCell(col, row + fallOffset, type, true);
        }
      }

      if (
        this.fieldShiftAnimation
        && this.fieldShiftAnimation.direction < 0
        && this.hiddenRows.length > 0
      ) {
        const hiddenRow = this.hiddenRows[0];
        const hiddenOffset = ROWS + fieldShiftOffset;
        for (let col = 0; col < COLS; col += 1) {
          const type = hiddenRow[col];
          if (type !== null) {
            this.drawCell(col, hiddenOffset, type, true);
          }
        }
      }

      if (this.figure) {
        const cells = this.getVisualCells();
        const figureCol = this.renderCol;
        const figureRow = this.getVisualRow();
        for (const cell of cells) {
          this.drawCell(figureCol + cell.x, figureRow + cell.y, cell.color);
        }
      }

      ctx.restore();

      const bottomBorderVisible = this.hasBottomBorder();
      const wallHeight = fieldHeight + (bottomBorderVisible ? borderWidth : 0);
      ctx.fillStyle = colors.border;
      ctx.fillRect(fieldX - borderWidth, fieldY, borderWidth, wallHeight);
      ctx.fillRect(fieldX + fieldWidth, fieldY, borderWidth, wallHeight);
      if (bottomBorderVisible) {
        ctx.fillRect(
          fieldX - borderWidth,
          fieldY + fieldHeight,
          fieldWidth + borderWidth * 2,
          borderWidth,
        );
      }

      this.renderRowNumbers();
      this.renderStats();
    }

    renderRowNumbers() {
      const { ctx, width, fieldX, fieldY, fieldHeight, fieldWidth, borderWidth } = this;
      const { colors } = window.Catendog;
      const fontSize = Math.max(10, Math.min(20, Math.round(this.cellSize * 0.45)));
      const gap = Math.max(4, Math.round(this.cellSize * 0.16));
      const leftX = fieldX - borderWidth - gap;
      const rightX = fieldX + fieldWidth + borderWidth + gap;
      const hiddenCount = this.hiddenRows.length;
      const labels = [];

      if (this.fieldShiftAnimation) {
        const offset = this.getFieldShiftOffset();
        for (let row = 0; row < ROWS; row += 1) {
          labels.push({ row: row + offset, value: hiddenCount + ROWS - row });
        }
        if (this.fieldShiftAnimation.direction > 0) {
          labels.push({ row: -1 + offset, value: hiddenCount + ROWS + 1 });
        } else {
          labels.push({ row: ROWS + offset, value: hiddenCount });
        }
      } else if (this.clearAnimation) {
        for (let row = 0; row < ROWS; row += 1) {
          if (this.clearAnimation.rowSet.has(row)) {
            continue;
          }
          const shift = this.clearAnimation.rows.filter((clearedRow) => clearedRow > row).length;
          labels.push({
            row: row + this.getRowFallOffset(row),
            value: hiddenCount + ROWS - (row + shift),
          });
        }
      } else {
        for (let row = 0; row < ROWS; row += 1) {
          labels.push({ row, value: hiddenCount + ROWS - row });
        }
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, fieldY, width, fieldHeight);
      ctx.clip();
      ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
      ctx.fillStyle = colors.rowNumber;
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'right';
      for (const label of labels) {
        const y = fieldY + (label.row + 0.5) * this.cellSize;
        ctx.fillText(String(label.value), leftX, y);
      }
      ctx.textAlign = 'left';
      for (const label of labels) {
        const y = fieldY + (label.row + 0.5) * this.cellSize;
        ctx.fillText(String(label.value), rightX, y);
      }
      ctx.restore();
    }

    getRowFallOffset(row) {
      const animation = this.clearAnimation;
      if (!animation) {
        return 0;
      }
      const shift = animation.rows.filter((clearedRow) => clearedRow > row).length;
      if (shift === 0) {
        return 0;
      }
      const delay = (ROWS - 1 - row) * CLEAR_FALL_STAGGER;
      const fallElapsed = (
        animation.elapsed - CLEAR_SHRINK_DURATION - CLEAR_CLOUD_DURATION - delay
      );
      if (fallElapsed <= 0) {
        return 0;
      }
      return shift * easeOutCubic(fallElapsed / CLEAR_FALL_DURATION);
    }

    renderClearingRow(row) {
      const { ctx, fieldX, board } = this;
      const animation = this.clearAnimation;
      const rowCells = board[row];
      const rowCenterY = this.fieldY + (row + 0.5) * this.cellSize;

      if (animation.elapsed < CLEAR_SHRINK_DURATION) {
        const shrinkProgress = easeOutCubic(
          animation.elapsed / CLEAR_SHRINK_DURATION,
        );
        const scale = lerp(1, CLEAR_MIN_SCALE, shrinkProgress);
        for (let col = 0; col < COLS; col += 1) {
          const type = rowCells[col];
          if (type === null) {
            continue;
          }
          this.drawCell(col, row, type, true, scale);
        }
        return;
      }

      const cloudElapsed = animation.elapsed - CLEAR_SHRINK_DURATION;
      if (cloudElapsed < CLEAR_CLOUD_DURATION) {
        const cloudProgress = cloudElapsed / CLEAR_CLOUD_DURATION;
        const cloudX = lerp(
          fieldX - this.cellSize,
          fieldX + this.fieldWidth + this.cellSize,
          cloudProgress,
        );
        for (let col = 0; col < COLS; col += 1) {
          const type = rowCells[col];
          if (type === null) {
            continue;
          }
          const cellCenterX = fieldX + (col + 0.5) * this.cellSize;
          if (cellCenterX > cloudX) {
            this.drawCell(col, row, type, true, CLEAR_MIN_SCALE);
          }
        }
        this.drawCloud(cloudX, rowCenterY);
      }
    }

    drawCloud(x, y) {
      const { ctx } = this;
      const { colors } = window.Catendog;
      const size = this.cellSize;
      const puffs = [
        [0, 0, 0.52],
        [-0.45, 0.12, 0.36],
        [0.45, 0.1, 0.38],
        [-0.85, 0.2, 0.26],
        [0.85, 0.22, 0.28],
        [-0.2, -0.28, 0.3],
        [0.22, -0.25, 0.28],
      ];

      ctx.fillStyle = colors.clearCloud;
      ctx.beginPath();
      for (const [offsetX, offsetY, radius] of puffs) {
        const puffX = x + offsetX * size;
        const puffY = y + offsetY * size;
        const puffRadius = radius * size;
        ctx.moveTo(puffX + puffRadius, puffY);
        ctx.arc(puffX, puffY, puffRadius, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    drawCell(col, row, type, locked = false, scale = 1) {
      const { ctx, fieldX, fieldY, cellSize } = this;
      const { colors, cellImages, COLOR_TYPES } = window.Catendog;
      const isRed = type === COLOR_TYPES.RED;
      const image = isRed ? cellImages.red : cellImages.yellow;
      const size = cellSize * scale;
      const x = fieldX + (col + 0.5) * cellSize - size / 2;
      const y = fieldY + (row + 0.5) * cellSize - size / 2;

      if (size <= 0) {
        return;
      }

      ctx.save();
      if (!locked) {
        ctx.globalAlpha = ACTIVE_CELL_ALPHA;
      }
      if (image.complete && image.naturalWidth > 0) {
        ctx.drawImage(image, x, y, size, size);
      } else {
        ctx.fillStyle = isRed ? colors.cellRed : colors.cellYellow;
        ctx.fillRect(x, y, size, size);
      }
      ctx.restore();
    }

    renderStats() {
      const { ctx, statsX, statsY, uiScale } = this;
      const { colors } = window.Catendog;
      const fontFamily = 'system-ui, sans-serif';
      const labelSize = 18 * uiScale;
      const scoreSize = 48 * uiScale;
      const valueSize = 32 * uiScale;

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
      ctx.fillText('ФИГУРЫ', statsX, statsY + 90 * uiScale);

      ctx.font = `700 ${valueSize}px ${fontFamily}`;
      ctx.fillStyle = colors.figures;
      ctx.fillText(String(this.totalFigures), statsX, statsY + 112 * uiScale);

      ctx.font = `600 ${labelSize}px ${fontFamily}`;
      ctx.fillStyle = colors.textMuted;
      ctx.fillText('РЯДЫ', statsX, statsY + 162 * uiScale);

      ctx.font = `700 ${valueSize}px ${fontFamily}`;
      ctx.fillStyle = colors.clearedRows;
      ctx.fillText(String(this.totalClearedRows), statsX, statsY + 184 * uiScale);

      ctx.font = `600 ${labelSize}px ${fontFamily}`;
      ctx.fillStyle = colors.textMuted;
      ctx.fillText('УРОВЕНЬ', statsX, statsY + 234 * uiScale);

      ctx.font = `700 ${valueSize}px ${fontFamily}`;
      ctx.fillStyle = colors.level;
      ctx.fillText(String(this.level), statsX, statsY + 256 * uiScale);
    }
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.Status = STATUSES;
  window.Catendog.Game = Game;
})();

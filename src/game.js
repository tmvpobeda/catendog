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
  const MOVE_REPEAT_DELAY = 0.25;
  const MOVE_REPEAT_INTERVAL = 0.03;
  const CLEAR_SHRINK_DURATION = 0.14;
  const CLEAR_CLOUD_DURATION = 0.12;
  const CLEAR_FALL_DURATION = 0.12;
  const CLEAR_FALL_STAGGER = 0.006;
  const CLEAR_MIN_SCALE = 0.1;
  const FIELD_SHIFT_INTERVAL = 4;
  const FIELD_SHIFT_ANIM_DURATION = 0.22;
  const SANTA_SPAWN_CHANCE = 1 / 20;
  const SANTA_RANGE_VERTICAL = 3;
  const SANTA_RANGE_HORIZONTAL = 8;
  const SANTA_MAX_DISTANCE = Math.hypot(
    SANTA_RANGE_VERTICAL,
    SANTA_RANGE_HORIZONTAL,
  );
  const SANTA_WAVE_DELAY = 0.03;
  const SANTA_CELL_DURATION = 0.28;
  const SANTA_EFFECT_TAIL = 0.14;
  const MAX_DPR = 2;
  const COLS = 11;
  const ROWS = 20;
  const BASE_CELL_SIZE = 32;
  const BORDER_WIDTH = 4;
  const MIN_UI_SCALE = 0.7;
  const FIELD_VERTICAL_MARGIN_FACTOR = 0.02;
  const MIN_FIELD_VERTICAL_MARGIN = 4;
  const FIELD_SIDE_GUTTER_FACTOR = 0.075;
  const MIN_FIELD_SIDE_GUTTER = 20;

  function easeOutCubic(progress) {
    const clamped = Math.min(1, Math.max(0, progress));
    return 1 - (1 - clamped) ** 3;
  }

  function lerp(from, to, progress) {
    return from + (to - from) * progress;
  }

  function easeOutBack(progress) {
    const clamped = Math.min(1, Math.max(0, progress));
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (clamped - 1) ** 3 + c1 * (clamped - 1) ** 2;
  }

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.shell = canvas.closest('.game-shell');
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
      this.santaAnimation = null;
      this.pointerGesture = null;
      this.moveRepeatDirection = 0;
      this.moveRepeatTimer = 0;

      this.startButton = document.getElementById('start-button');
      this.pauseButton = document.getElementById('pause-button');
      this.resumeButton = document.getElementById('resume-button');
      this.rulesButton = document.getElementById('rules-button');
      this.blurOverlay = document.getElementById('field-blur');
      this.rulesPanel = document.getElementById('rules-panel');
      this.scoreValue = document.getElementById('stat-score');
      this.levelValue = document.getElementById('stat-level');
      this.rowsValue = document.getElementById('stat-rows');
      this.figuresValue = document.getElementById('stat-figures');
      this.controlsElement = this.rulesButton.parentElement;
      this.animationSlot = document.querySelector('.animation-slot');
      this.headerImages = {};
      for (const image of document.querySelectorAll('.animation-slot .triangle-image')) {
        const type = image.dataset.cellType;
        if (type) {
          this.headerImages[type] = image;
        }
      }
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

      this.loopRunning = false;
      this.animationFrameId = null;
      this.renderRequestId = null;
      this.inFrame = false;

      this.redSprite = null;
      this.yellowSprite = null;
      this.santaSprite = null;
      this.spritePixelSize = 0;
      this.backgroundLayer = null;
      this.backgroundLayerKey = '';
      this.rowNumberLayers = null;
      this.baseSceneLayer = null;
      this.baseSceneDirty = true;
      this.lastFigureBounds = null;
      this.cellImages = window.Catendog.cellImages || {};
      this.handleCellImageLoad = () => {
        this.invalidateSprites();
        this.invalidateBaseScene();
        this.requestRender();
      };
      for (const image of Object.values(this.cellImages)) {
        image.addEventListener('load', this.handleCellImageLoad);
      }

      this.frame = this.frame.bind(this);
      this.handleResize = this.handleResize.bind(this);
      this.handleStartClick = () => this.startGame();
      this.handlePauseClick = () => this.pauseGame();
      this.handleResumeClick = () => this.resumeGame();
      this.handleRulesClick = () => this.toggleRules();
      this.handleVisibilityChange = () => {
        if (document.hidden) {
          this.pauseGame();
        }
      };
      this.handleWindowBlur = () => this.pauseGame();
      this.handlePageHide = () => this.pauseGame();
      this.handleShortcutKeyDown = (event) => {
        if (event.repeat || this.rulesOpen) {
          return;
        }
        if (event.code === 'Escape') {
          if (this.status === STATUSES.PLAYING) {
            event.preventDefault();
            this.pauseGame();
          }
          return;
        }
        if (event.code === 'Space') {
          if (
            this.status === STATUSES.PENDING
            || this.status === STATUSES.FINISHED
          ) {
            event.preventDefault();
            this.startGame();
          } else if (this.status === STATUSES.PAUSED) {
            event.preventDefault();
            this.resumeGame();
          }
        }
      };

      this.startButton.addEventListener('click', this.handleStartClick);
      this.pauseButton.addEventListener('click', this.handlePauseClick);
      this.resumeButton.addEventListener('click', this.handleResumeClick);
      this.rulesButton.addEventListener('click', this.handleRulesClick);
      this.updateStatsDom();
      this.updateControls();
    }

    start() {
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleResize);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('blur', this.handleWindowBlur);
      window.addEventListener('pagehide', this.handlePageHide);
      window.addEventListener('keydown', this.handleShortcutKeyDown);
      this.resize();
      this.render();
      if (this.status === STATUSES.PLAYING) {
        this.startLoop();
      }
    }

    startLoop() {
      if (this.loopRunning) {
        return;
      }
      if (this.renderRequestId !== null) {
        cancelAnimationFrame(this.renderRequestId);
        this.renderRequestId = null;
      }
      this.input.reset();
      this.loopRunning = true;
      this.lastTime = performance.now();
      this.animationFrameId = requestAnimationFrame(this.frame);
    }

    stopLoop() {
      this.loopRunning = false;
      if (this.animationFrameId !== null) {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
      this.input.reset();
    }

    requestRender() {
      if (this.loopRunning || this.inFrame || this.renderRequestId !== null) {
        return;
      }
      this.renderRequestId = requestAnimationFrame(() => {
        this.renderRequestId = null;
        if (!this.loopRunning) {
          this.render();
        }
      });
    }

    destroy() {
      this.stopLoop();
      if (this.renderRequestId !== null) {
        cancelAnimationFrame(this.renderRequestId);
        this.renderRequestId = null;
      }
      window.removeEventListener('resize', this.handleResize);
      window.removeEventListener('orientationchange', this.handleResize);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('blur', this.handleWindowBlur);
      window.removeEventListener('pagehide', this.handlePageHide);
      window.removeEventListener('keydown', this.handleShortcutKeyDown);
      this.startButton.removeEventListener('click', this.handleStartClick);
      this.pauseButton.removeEventListener('click', this.handlePauseClick);
      this.resumeButton.removeEventListener('click', this.handleResumeClick);
      this.rulesButton.removeEventListener('click', this.handleRulesClick);
      for (const image of Object.values(this.cellImages)) {
        image.removeEventListener('load', this.handleCellImageLoad);
      }
      this.input.destroy();
    }

    invalidateSprites() {
      this.redSprite = null;
      this.yellowSprite = null;
      this.santaSprite = null;
      this.spritePixelSize = 0;
    }

    invalidateBaseScene() {
      this.baseSceneDirty = true;
      this.baseSceneLayer = null;
      this.lastFigureBounds = null;
      this.updateStatsDom();
    }

    updateStatsDom() {
      if (this.scoreValue) {
        this.scoreValue.textContent = String(this.score);
      }
      if (this.levelValue) {
        this.levelValue.textContent = String(this.level);
      }
      if (this.rowsValue) {
        this.rowsValue.textContent = String(this.totalClearedRows);
      }
      if (this.figuresValue) {
        this.figuresValue.textContent = String(this.totalFigures);
      }
    }

    updateControlsWidth() {
      if (!this.controlsElement) {
        return;
      }
      const buttonStyle = getComputedStyle(this.rulesButton);
      this.ctx.font = (
        `${buttonStyle.fontStyle} ${buttonStyle.fontWeight} `
        + `${buttonStyle.fontSize} ${buttonStyle.fontFamily}`
      );
      const labels = [
        'Начать игру',
        'Пауза',
        'Продолжить игру',
        'Правила',
        'Закрыть правила',
      ];
      let maxTextWidth = 0;
      for (const label of labels) {
        const width = this.ctx.measureText(label).width;
        if (width > maxTextWidth) {
          maxTextWidth = width;
        }
      }
      const horizontalExtras = (
        parseFloat(buttonStyle.paddingLeft)
        + parseFloat(buttonStyle.paddingRight)
        + parseFloat(buttonStyle.borderLeftWidth)
        + parseFloat(buttonStyle.borderRightWidth)
      );
      this.controlsElement.style.width = `${Math.ceil(maxTextWidth + horizontalExtras)}px`;
    }

    ensureSprites() {
      const pixelSize = Math.max(1, Math.round(this.cellSize * this.dpr));
      if (
        this.redSprite
        && this.yellowSprite
        && this.santaSprite
        && this.spritePixelSize === pixelSize
      ) {
        return;
      }
      const { COLOR_TYPES } = window.Catendog;
      const redImage = this.cellImages[COLOR_TYPES.RED];
      const yellowImage = this.cellImages[COLOR_TYPES.YELLOW];
      const santaImage = this.cellImages[COLOR_TYPES.SANTA];
      if (
        !redImage
        || !yellowImage
        || !santaImage
        || !redImage.complete
        || redImage.naturalWidth <= 0
        || !yellowImage.complete
        || yellowImage.naturalWidth <= 0
        || !santaImage.complete
        || santaImage.naturalWidth <= 0
      ) {
        return;
      }
      const makeSprite = (image) => {
        const sprite = document.createElement('canvas');
        sprite.width = pixelSize;
        sprite.height = pixelSize;
        sprite.getContext('2d').drawImage(image, 0, 0, pixelSize, pixelSize);
        return sprite;
      };
      this.redSprite = makeSprite(redImage);
      this.yellowSprite = makeSprite(yellowImage);
      this.santaSprite = makeSprite(santaImage);
      this.spritePixelSize = pixelSize;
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
      this.santaAnimation = null;
      this.pointerGesture = null;
      this.moveRepeatDirection = 0;
      this.moveRepeatTimer = 0;
      this.invalidateBaseScene();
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
      if (status === STATUSES.PLAYING) {
        this.startLoop();
      } else {
        this.stopLoop();
        this.requestRender();
      }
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
      this.requestRender();
    }

    resize() {
      if (this.shell) {
        const shellRect = this.shell.getBoundingClientRect();
        this.shell.style.setProperty(
          '--app-width',
          `${Math.max(1, shellRect.width)}px`,
        );
      }
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      this.width = Math.max(1, rect.width);
      this.height = Math.max(1, rect.height);
      this.dpr = dpr;
      this.canvas.width = Math.max(1, Math.round(this.width * dpr));
      this.canvas.height = Math.max(1, Math.round(this.height * dpr));
      this.updateControlsWidth();
      this.computeLayout();
    }

    computeLayout() {
      const verticalMargin = Math.max(
        MIN_FIELD_VERTICAL_MARGIN,
        Math.round(this.height * FIELD_VERTICAL_MARGIN_FACTOR),
      );
      const sideGutter = Math.max(
        MIN_FIELD_SIDE_GUTTER,
        Math.round(this.width * FIELD_SIDE_GUTTER_FACTOR),
      );
      const byWidth = (this.width - sideGutter * 2) / COLS;
      const byHeight = (this.height - verticalMargin * 2) / ROWS;
      let cellSize = Math.floor(Math.min(byWidth, byHeight));
      cellSize = Math.max(8, cellSize);
      this.cellSize = cellSize;
      this.fieldWidth = COLS * cellSize;
      this.fieldHeight = ROWS * cellSize;
      this.borderWidth = Math.max(3, Math.round(BORDER_WIDTH * (cellSize / BASE_CELL_SIZE)));
      this.uiScale = Math.max(cellSize / BASE_CELL_SIZE, MIN_UI_SCALE);
      this.fieldX = Math.round((this.width - this.fieldWidth) / 2);
      this.fieldY = Math.round((this.height - this.fieldHeight) / 2);

      this.updateBlurOverlay();
      this.updateRulesPanelStyle();
      this.invalidateSprites();
      this.invalidateBaseScene();
    }

    frame(now) {
      if (!this.loopRunning) {
        return;
      }
      this.animationFrameId = null;
      this.inFrame = true;
      const delta = Math.min((now - this.lastTime) / 1000, MAX_DELTA);
      this.lastTime = now;
      this.update(delta);
      this.render();
      this.input.endFrame();
      this.inFrame = false;
      if (this.loopRunning && this.status === STATUSES.PLAYING) {
        this.animationFrameId = requestAnimationFrame(this.frame);
      } else {
        this.loopRunning = false;
      }
    }

    spawnFigure() {
      const figure = Math.random() < SANTA_SPAWN_CHANCE
        ? window.Catendog.createSantaFigure()
        : window.Catendog.createFigure({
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
      this.lastFigureBounds = null;
      this.triggerHeaderBounce(figure.cells[0].color);
      return true;
    }

    triggerHeaderBounce(cellType) {
      const target = this.headerImages[cellType];
      if (!target) {
        return;
      }
      for (const image of Object.values(this.headerImages)) {
        image.classList.remove('is-bouncing');
      }
      void target.offsetWidth;
      target.classList.add('is-bouncing');
    }

    triggerHeaderSpin() {
      if (!this.animationSlot) {
        return;
      }
      this.animationSlot.classList.remove('is-spinning');
      void this.animationSlot.offsetWidth;
      this.animationSlot.classList.add('is-spinning');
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
        const interval = 1 / window.Catendog.getTickRate(this.level);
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

    handleInput(delta) {
      this.updateHorizontalRepeat(delta);
      if (this.input.wasPressed('ArrowUp')) {
        this.rotateFigure();
      }
      if (this.input.wasPressed('ArrowDown')) {
        this.hardDrop();
      }
      this.handleGestures();
    }

    updateHorizontalRepeat(delta) {
      const leftDown = this.input.isDown('ArrowLeft');
      const rightDown = this.input.isDown('ArrowRight');
      const leftPressed = this.input.wasPressed('ArrowLeft');
      const rightPressed = this.input.wasPressed('ArrowRight');
      const pressLeft = leftPressed && !rightDown;
      const pressRight = rightPressed && !leftDown;

      if (pressLeft || pressRight) {
        const direction = pressLeft ? -1 : 1;
        this.moveFigure(direction, 0);
        this.moveRepeatDirection = direction;
        this.moveRepeatTimer = MOVE_REPEAT_DELAY;
        return;
      }

      const heldDirection = (
        leftDown && !rightDown ? -1 : (rightDown && !leftDown ? 1 : 0)
      );
      if (heldDirection === 0) {
        this.moveRepeatDirection = 0;
        this.moveRepeatTimer = 0;
        return;
      }
      if (this.moveRepeatDirection !== heldDirection) {
        this.moveRepeatDirection = heldDirection;
        this.moveRepeatTimer = MOVE_REPEAT_DELAY;
        return;
      }

      this.moveRepeatTimer -= delta;
      while (this.moveRepeatTimer <= 0) {
        this.moveFigure(heldDirection, 0);
        this.moveRepeatTimer += MOVE_REPEAT_INTERVAL;
      }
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
      const placedCells = figure.cells.map((cell) => ({
        row: figure.row + cell.y,
        col: figure.col + cell.x,
        color: cell.color,
      }));
      for (const cell of placedCells) {
        this.board[cell.row][cell.col] = cell.color;
      }
      this.figure = null;
      const santaTriggers = this.findSantaTriggers(placedCells);
      if (santaTriggers.length > 0 && this.startSantaAnimation(santaTriggers)) {
        this.invalidateBaseScene();
        return;
      }
      this.resolveLockedFigure();
      this.registerFixedFigure();
      this.invalidateBaseScene();
      if (this.status === STATUSES.PLAYING && !this.clearAnimation) {
        this.afterFigureResolved();
      }
    }

    findSantaTriggers(placedCells) {
      const { COLOR_TYPES } = window.Catendog;
      const triggers = [];
      for (const cell of placedCells) {
        if (cell.color === COLOR_TYPES.SANTA) {
          continue;
        }
        const santaRow = cell.row + 1;
        if (santaRow >= ROWS) {
          continue;
        }
        if (this.board[santaRow][cell.col] === COLOR_TYPES.SANTA) {
          triggers.push({ row: santaRow, col: cell.col, color: cell.color });
        }
      }
      return triggers;
    }

    startSantaAnimation(triggers) {
      const { COLOR_TYPES } = window.Catendog;
      const conversions = [];
      const conversionByKey = new Map();
      const origins = [];
      const originSeen = new Set();
      const queue = [];
      let maxDelay = 0;

      const addOrigin = (row, col, color, delay) => {
        const key = `${row}:${col}`;
        if (originSeen.has(key)) {
          return;
        }
        originSeen.add(key);
        const origin = { row, col, color, delay };
        origins.push(origin);
        queue.push(origin);
      };

      for (const trigger of triggers) {
        addOrigin(trigger.row, trigger.col, trigger.color, 0);
      }

      for (let index = 0; index < queue.length; index += 1) {
        const origin = queue[index];
        for (let dr = -SANTA_RANGE_VERTICAL; dr <= SANTA_RANGE_VERTICAL; dr += 1) {
          for (let dc = -SANTA_RANGE_HORIZONTAL; dc <= SANTA_RANGE_HORIZONTAL; dc += 1) {
            const row = origin.row + dr;
            const col = origin.col + dc;
            if (row < 0 || row >= ROWS || col < 0 || col >= COLS) {
              continue;
            }
            const type = this.board[row][col];
            if (
              type !== COLOR_TYPES.RED
              && type !== COLOR_TYPES.YELLOW
              && type !== COLOR_TYPES.SANTA
            ) {
              continue;
            }
            const distance = Math.hypot(dr, dc);
            const delay = origin.delay + distance * SANTA_WAVE_DELAY;
            if (type === COLOR_TYPES.SANTA) {
              addOrigin(row, col, origin.color, delay);
            }
            if (type === origin.color) {
              continue;
            }
            const key = `${row}:${col}`;
            if (conversionByKey.has(key)) {
              continue;
            }
            const conversion = {
              row,
              col,
              from: type,
              to: origin.color,
              delay,
              sparkles: Array.from({ length: 3 }, (_, sparkleIndex) => ({
                angle: Math.random() * Math.PI * 2,
                reach: 0.45 + Math.random() * 0.55,
                size: 0.06 + Math.random() * 0.07,
                shape: sparkleIndex % 2,
              })),
            };
            conversions.push(conversion);
            conversionByKey.set(key, conversion);
            if (delay > maxDelay) {
              maxDelay = delay;
            }
          }
        }
      }
      if (conversions.length === 0) {
        return false;
      }
      let duration = maxDelay + SANTA_CELL_DURATION + SANTA_EFFECT_TAIL;
      const originEffectDuration = (
        SANTA_MAX_DISTANCE * SANTA_WAVE_DELAY
        + SANTA_CELL_DURATION
        + SANTA_EFFECT_TAIL
      );
      for (const origin of origins) {
        const originEnd = origin.delay + originEffectDuration;
        if (originEnd > duration) {
          duration = originEnd;
        }
      }
      this.santaAnimation = {
        conversions,
        conversionByKey,
        origins,
        elapsed: 0,
        duration,
      };
      return true;
    }

    updateSantaAnimation(delta) {
      this.santaAnimation.elapsed += delta;
      if (this.santaAnimation.elapsed < this.santaAnimation.duration) {
        return;
      }
      const { conversions } = this.santaAnimation;
      for (const conversion of conversions) {
        this.board[conversion.row][conversion.col] = conversion.to;
      }
      this.santaAnimation = null;
      this.invalidateBaseScene();
      this.resolveLockedFigure();
      this.registerFixedFigure();
      this.invalidateBaseScene();
      if (this.status === STATUSES.PLAYING && !this.clearAnimation) {
        this.afterFigureResolved();
      }
    }

    registerFixedFigure() {
      this.figuresInLevel += 1;
      this.totalFigures += 1;
      this.invalidateBaseScene();
      if (this.figuresInLevel < this.getLevelFigureGoal()) {
        return;
      }
      this.level += 1;
      this.figuresInLevel = 0;
    }

    getLevelFigureGoal() {
      return this.level * FIGURES_PER_LEVEL;
    }

    addScore(points) {
      this.score += points * this.level;
      this.invalidateBaseScene();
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
      const { COLOR_TYPES } = window.Catendog;
      const fullRows = [];
      for (let row = ROWS - 1; row >= 0; row -= 1) {
        const cells = this.board[row];
        if (
          cells.every((cell) => cell !== null && cell !== COLOR_TYPES.SANTA)
        ) {
          fullRows.push(row);
        }
      }
      if (fullRows.length === 0) {
        return false;
      }

      const rowIndex = fullRows[Math.floor(Math.random() * fullRows.length)];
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
      this.invalidateBaseScene();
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
      const interval = 1 / window.Catendog.getTickRate(this.level);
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
      const { COLOR_TYPES } = window.Catendog;
      const clearedRows = [];
      let rawScore = 0;
      for (let row = 0; row < ROWS; row += 1) {
        const rowCells = this.board[row];
        const firstCell = rowCells[0];
        const isFullMonochrome = (
          firstCell !== null
          && firstCell !== COLOR_TYPES.SANTA
          && rowCells.every((cell) => cell === firstCell)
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
      this.triggerHeaderSpin();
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
      this.invalidateBaseScene();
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
      this.invalidateBaseScene();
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
      if (this.santaAnimation) {
        this.updateSantaAnimation(delta);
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
      this.handleInput(delta);

      const frequency = window.Catendog.getTickRate(this.level);
      const tickInterval = 1 / frequency;
      while (this.tickAccumulator >= tickInterval && this.status === STATUSES.PLAYING) {
        this.tickAccumulator -= tickInterval;
        this.processTick();
      }
      this.updateAnimations(delta);
    }

    render() {
      if (this.clearAnimation || this.fieldShiftAnimation || this.santaAnimation) {
        this.renderDynamicScene();
        this.lastFigureBounds = null;
        return;
      }

      this.ensureBaseScene();
      const currentBounds = this.figure ? this.getFigureBounds() : null;
      if (this.figure && currentBounds && this.lastFigureBounds) {
        this.restoreBaseRegion(
          this.unionBounds(this.lastFigureBounds, currentBounds),
        );
        this.lastFigureBounds = currentBounds;
        return;
      }

      this.drawBaseScene();
      if (this.figure) {
        this.drawActiveFigure(this.ctx);
        this.lastFigureBounds = currentBounds;
      } else {
        this.lastFigureBounds = null;
      }
    }

    renderDynamicScene() {
      const {
        ctx,
        fieldX,
        fieldY,
        fieldWidth,
        fieldHeight,
        board,
      } = this;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ensureBackgroundLayer();
      ctx.drawImage(this.backgroundLayer, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.ensureSprites();

      ctx.save();
      ctx.beginPath();
      ctx.rect(fieldX, fieldY, fieldWidth, fieldHeight);
      ctx.clip();

      const santaAnimation = this.santaAnimation;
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
          if (santaAnimation) {
            const conversion = santaAnimation.conversionByKey.get(`${row}:${col}`);
            if (conversion) {
              this.renderSantaConversionCell(
                ctx,
                conversion,
                santaAnimation.elapsed,
              );
              continue;
            }
          }
          this.drawCellTo(ctx, col, row + fallOffset, type, true);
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
            this.drawCellTo(ctx, col, hiddenOffset, type, true);
          }
        }
      }

      if (santaAnimation) {
        this.renderSantaEffect(ctx, santaAnimation);
      }

      this.drawActiveFigure(ctx);
      ctx.restore();

      this.drawFieldBorder(ctx);
      this.renderRowNumbers();
    }

    ensureBaseScene() {
      if (!this.baseSceneDirty && this.baseSceneLayer) {
        return;
      }
      this.ensureBackgroundLayer();
      this.ensureSprites();
      this.ensureRowNumberLayers();

      const layer = document.createElement('canvas');
      layer.width = Math.max(1, Math.round(this.width * this.dpr));
      layer.height = Math.max(1, Math.round(this.height * this.dpr));
      const layerCtx = layer.getContext('2d');

      layerCtx.setTransform(1, 0, 0, 1, 0, 0);
      layerCtx.drawImage(this.backgroundLayer, 0, 0);
      layerCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
          const type = this.board[row][col];
          if (type !== null) {
            this.drawCellTo(layerCtx, col, row, type, true);
          }
        }
      }

      this.drawFieldBorder(layerCtx);

      const rowLayers = this.rowNumberLayers;
      if (rowLayers.left) {
        layerCtx.drawImage(
          rowLayers.left.canvas,
          rowLayers.left.x,
          rowLayers.left.y,
          rowLayers.left.width,
          rowLayers.left.height,
        );
      }
      if (rowLayers.right) {
        layerCtx.drawImage(
          rowLayers.right.canvas,
          rowLayers.right.x,
          rowLayers.right.y,
          rowLayers.right.width,
          rowLayers.right.height,
        );
      }

      this.baseSceneLayer = layer;
      this.baseSceneDirty = false;
      this.lastFigureBounds = null;
    }

    drawBaseScene() {
      const { ctx } = this;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.baseSceneLayer, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    drawActiveFigure(ctx) {
      if (!this.figure) {
        return;
      }
      const cells = this.getVisualCells();
      const figureCol = this.renderCol;
      const figureRow = this.getVisualRow();
      for (const cell of cells) {
        this.drawCellTo(ctx, figureCol + cell.x, figureRow + cell.y, cell.color);
      }
    }

    drawFieldBorder(ctx) {
      const {
        fieldX,
        fieldY,
        fieldWidth,
        fieldHeight,
        borderWidth,
        cellSize,
        width,
        height,
      } = this;
      const { colors } = window.Catendog;
      const bottomVisible = this.hasBottomBorder();
      const rightX = fieldX + fieldWidth;
      const bottomY = fieldY + fieldHeight;
      const gap = Math.max(4, Math.round(cellSize * 0.16));
      const fontSize = Math.max(10, Math.min(20, Math.round(cellSize * 0.45)));
      const desiredWall = borderWidth + gap + fontSize * 1.8 + 3;
      const availableSide = Math.max(
        borderWidth,
        Math.min(fieldX - 2, width - rightX - 2),
      );
      const wallWidth = Math.min(desiredWall, availableSide);
      const bottomSpace = Math.max(borderWidth, height - bottomY);
      const bottomThickness = bottomVisible
        ? Math.min(bottomSpace, Math.max(borderWidth * 2, wallWidth * 0.45))
        : 0;
      const bottomOuter = bottomY + bottomThickness;
      const amp = Math.max(
        0.8,
        Math.min(wallWidth * 0.07, cellSize * 0.08),
      );
      const phaseScale = 1 / Math.max(1, cellSize);

      const edgeWave = (y, offset) => {
        const phase = (y - fieldY) * phaseScale;
        return (
          Math.sin(phase * 1.15 + offset) * amp
          + Math.sin(phase * 2.35 + offset * 1.7) * amp * 0.35
        );
      };
      const leftOuterX = (y) => fieldX - wallWidth + edgeWave(y, 0.6);
      const rightOuterX = (y) => rightX + wallWidth + edgeWave(y, 2.4);
      const cornerRadius = bottomVisible
        ? Math.min(bottomThickness, wallWidth * 0.35)
        : 0;
      const sideEndY = bottomVisible ? bottomOuter - cornerRadius : bottomY;
      const samples = Math.max(
        12,
        Math.ceil((sideEndY - fieldY) / Math.max(8, cellSize * 0.5)),
      );

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftOuterX(fieldY), fieldY);
      for (let index = 1; index <= samples; index += 1) {
        const y = fieldY + (sideEndY - fieldY) * (index / samples);
        ctx.lineTo(leftOuterX(y), y);
      }
      if (bottomVisible) {
        const leftCornerX = leftOuterX(sideEndY);
        ctx.quadraticCurveTo(
          leftCornerX,
          bottomOuter,
          leftCornerX + cornerRadius,
          bottomOuter,
        );
        const rightCornerX = rightOuterX(sideEndY);
        ctx.lineTo(rightCornerX - cornerRadius, bottomOuter);
        ctx.quadraticCurveTo(
          rightCornerX,
          bottomOuter,
          rightCornerX,
          bottomOuter - cornerRadius,
        );
      } else {
        ctx.lineTo(rightOuterX(bottomY), bottomY);
      }
      for (let index = samples; index >= 0; index -= 1) {
        const y = fieldY + (sideEndY - fieldY) * (index / samples);
        ctx.lineTo(rightOuterX(y), y);
      }
      ctx.closePath();
      ctx.moveTo(fieldX, fieldY);
      ctx.lineTo(fieldX, bottomY);
      ctx.lineTo(rightX, bottomY);
      ctx.lineTo(rightX, fieldY);
      ctx.closePath();
      ctx.clip('evenodd');

      ctx.fillStyle = colors.border;
      ctx.fillRect(0, fieldY, width, bottomOuter - fieldY);

      const leftGradient = ctx.createLinearGradient(
        fieldX - wallWidth,
        0,
        fieldX,
        0,
      );
      leftGradient.addColorStop(0, colors.bagShadow);
      leftGradient.addColorStop(0.2, colors.border);
      leftGradient.addColorStop(0.62, colors.bagHighlight);
      leftGradient.addColorStop(0.88, colors.border);
      leftGradient.addColorStop(1, colors.bagShadow);
      ctx.fillStyle = leftGradient;
      ctx.fillRect(0, fieldY, fieldX, bottomOuter - fieldY);

      const rightGradient = ctx.createLinearGradient(
        rightX,
        0,
        rightX + wallWidth,
        0,
      );
      rightGradient.addColorStop(0, colors.bagShadow);
      rightGradient.addColorStop(0.12, colors.border);
      rightGradient.addColorStop(0.38, colors.bagHighlight);
      rightGradient.addColorStop(0.8, colors.border);
      rightGradient.addColorStop(1, colors.bagShadow);
      ctx.fillStyle = rightGradient;
      ctx.fillRect(rightX, fieldY, wallWidth, bottomOuter - fieldY);

      if (bottomVisible) {
        const bottomGradient = ctx.createLinearGradient(
          0,
          bottomY,
          0,
          bottomOuter,
        );
        bottomGradient.addColorStop(0, colors.bagShadow);
        bottomGradient.addColorStop(0.14, colors.border);
        bottomGradient.addColorStop(0.45, colors.bagHighlight);
        bottomGradient.addColorStop(1, colors.bagShadow);
        ctx.fillStyle = bottomGradient;
        ctx.fillRect(0, bottomY, width, bottomThickness);
      }

      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, cellSize * 0.045);
      const foldCount = 5;
      for (let index = 0; index < foldCount; index += 1) {
        const t = (index + 0.5) / foldCount;
        const foldY = fieldY + fieldHeight * t;
        const bend = Math.sin(index * 1.9 + 0.4) * cellSize * 0.12;

        const leftInner = fieldX - wallWidth * 0.15;
        const leftOuter = fieldX - wallWidth * 0.82 + edgeWave(foldY, 0.6);
        ctx.strokeStyle = colors.bagShadow;
        ctx.globalAlpha = 0.32;
        ctx.beginPath();
        ctx.moveTo(leftInner, foldY + bend);
        ctx.quadraticCurveTo(
          (leftInner + leftOuter) / 2,
          foldY - bend * 0.8,
          leftOuter,
          foldY + bend * 0.4,
        );
        ctx.stroke();

        const rightInner = rightX + wallWidth * 0.15;
        const rightOuter = rightX + wallWidth * 0.82 + edgeWave(foldY, 2.4);
        ctx.beginPath();
        ctx.moveTo(rightInner, foldY - bend);
        ctx.quadraticCurveTo(
          (rightInner + rightOuter) / 2,
          foldY + bend * 0.8,
          rightOuter,
          foldY - bend * 0.4,
        );
        ctx.stroke();
      }

      if (bottomVisible) {
        ctx.strokeStyle = colors.bagShadow;
        ctx.globalAlpha = 0.3;
        const bottomFolds = 4;
        for (let index = 0; index < bottomFolds; index += 1) {
          const t = (index + 0.5) / bottomFolds;
          const foldX = fieldX + fieldWidth * t;
          const bend = Math.sin(index * 2.1 + 0.7) * cellSize * 0.1;
          ctx.beginPath();
          ctx.moveTo(foldX + bend, bottomY + bottomThickness * 0.15);
          ctx.quadraticCurveTo(
            foldX - bend,
            bottomY + bottomThickness * 0.55,
            foldX + bend * 0.4,
            bottomY + bottomThickness * 0.88,
          );
          ctx.stroke();
        }
      }
      ctx.restore();

      this.drawBagRope(ctx, {
        fieldX,
        fieldY,
        fieldWidth,
        leftTopX: leftOuterX(fieldY),
        rightTopX: rightOuterX(fieldY),
        cellSize,
      });
    }

    drawBagRope(ctx, geometry) {
      const {
        fieldX,
        fieldY,
        fieldWidth,
        leftTopX,
        rightTopX,
        cellSize,
      } = geometry;
      const { colors } = window.Catendog;
      const ropeWidth = Math.max(2, cellSize * 0.13);
      const ropeY = Math.max(
        ropeWidth / 2 + 0.8,
        fieldY - ropeWidth * 0.4,
      );
      const left = leftTopX;
      const right = rightTopX;
      const midX = fieldX + fieldWidth / 2;
      const sag = ropeWidth * 0.35;
      const controlY = ropeY + sag;

      const pointAt = (t) => {
        const mt = 1 - t;
        return {
          x: mt * mt * left + 2 * mt * t * midX + t * t * right,
          y: mt * mt * ropeY + 2 * mt * t * controlY + t * t * ropeY,
          dx: 2 * mt * (midX - left) + 2 * t * (right - midX),
          dy: 2 * mt * (controlY - ropeY) + 2 * t * (ropeY - controlY),
        };
      };

      const traceRope = () => {
        ctx.beginPath();
        ctx.moveTo(left, ropeY);
        ctx.quadraticCurveTo(midX, controlY, right, ropeY);
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = colors.bagRopeShadow;
      ctx.lineWidth = ropeWidth * 1.22;
      traceRope();
      ctx.stroke();

      const ropeGradient = ctx.createLinearGradient(
        0,
        ropeY - ropeWidth * 0.6,
        0,
        ropeY + ropeWidth * 0.6 + sag,
      );
      ropeGradient.addColorStop(0, colors.bagRopeHighlight);
      ropeGradient.addColorStop(0.45, colors.bagRope);
      ropeGradient.addColorStop(1, colors.bagRopeShadow);
      ctx.strokeStyle = ropeGradient;
      ctx.lineWidth = ropeWidth;
      traceRope();
      ctx.stroke();

      const twistCount = Math.max(
        10,
        Math.floor((right - left) / (ropeWidth * 1.6)),
      );
      ctx.strokeStyle = colors.bagRopeShadow;
      ctx.lineWidth = Math.max(0.8, ropeWidth * 0.22);
      ctx.globalAlpha = 0.72;
      for (let index = 1; index < twistCount; index += 1) {
        const point = pointAt(index / twistCount);
        const tangentLength = Math.hypot(point.dx, point.dy) || 1;
        const tangentX = point.dx / tangentLength;
        const tangentY = point.dy / tangentLength;
        const normalX = -tangentY;
        const normalY = tangentX;
        const tilt = 0.45;
        const twistX = normalX * Math.cos(tilt) + tangentX * Math.sin(tilt);
        const twistY = normalY * Math.cos(tilt) + tangentY * Math.sin(tilt);
        const half = ropeWidth * 0.42;
        ctx.beginPath();
        ctx.moveTo(point.x - twistX * half, point.y - twistY * half);
        ctx.lineTo(point.x + twistX * half, point.y + twistY * half);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      const knotPoint = pointAt(0.22);
      const knotX = knotPoint.x;
      const knotY = knotPoint.y;
      const strokeLoop = (side) => {
        const traceLoop = () => {
          ctx.beginPath();
          ctx.moveTo(knotX, knotY);
          ctx.bezierCurveTo(
            knotX + side * cellSize * 0.3,
            knotY - cellSize * 0.26,
            knotX + side * cellSize * 0.72,
            knotY - cellSize * 0.22,
            knotX + side * cellSize * 0.62,
            knotY - cellSize * 0.02,
          );
          ctx.bezierCurveTo(
            knotX + side * cellSize * 0.72,
            knotY + cellSize * 0.18,
            knotX + side * cellSize * 0.3,
            knotY + cellSize * 0.16,
            knotX,
            knotY,
          );
        };
        ctx.strokeStyle = colors.bagRopeShadow;
        ctx.lineWidth = ropeWidth * 0.9 + 0.7;
        traceLoop();
        ctx.stroke();
        ctx.strokeStyle = colors.bagRope;
        ctx.lineWidth = ropeWidth * 0.9;
        traceLoop();
        ctx.stroke();
      };
      strokeLoop(-1);
      strokeLoop(1);

      for (const side of [-1, 1]) {
        const traceTail = () => {
          ctx.beginPath();
          ctx.moveTo(knotX, knotY);
          ctx.bezierCurveTo(
            knotX + side * cellSize * 0.18,
            knotY + cellSize * 0.12,
            knotX + side * cellSize * 0.32,
            knotY + cellSize * 0.16,
            knotX + side * cellSize * 0.5,
            knotY + cellSize * 0.08,
          );
        };
        ctx.strokeStyle = colors.bagRopeShadow;
        ctx.lineWidth = ropeWidth * 0.75 + 0.6;
        traceTail();
        ctx.stroke();
        ctx.strokeStyle = colors.bagRope;
        ctx.lineWidth = ropeWidth * 0.75;
        traceTail();
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(knotX, knotY, ropeWidth * 0.82, 0, Math.PI * 2);
      ctx.fillStyle = colors.bagRopeShadow;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(knotX, knotY, ropeWidth * 0.58, 0, Math.PI * 2);
      ctx.fillStyle = colors.bagRope;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(
        knotX - ropeWidth * 0.18,
        knotY - ropeWidth * 0.2,
        ropeWidth * 0.22,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = colors.bagRopeHighlight;
      ctx.fill();
      ctx.restore();
    }

    getFigureBounds() {
      if (!this.figure) {
        return null;
      }
      const cells = this.getVisualCells();
      if (cells.length === 0) {
        return null;
      }
      const figureCol = this.renderCol;
      const figureRow = this.getVisualRow();
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const cell of cells) {
        const col = figureCol + cell.x;
        const row = figureRow + cell.y;
        if (col < minX) minX = col;
        if (col > maxX) maxX = col;
        if (row < minY) minY = row;
        if (row > maxY) maxY = row;
      }
      const padding = 2;
      return {
        x: this.fieldX + minX * this.cellSize - padding,
        y: this.fieldY + minY * this.cellSize - padding,
        width: (maxX - minX + 1) * this.cellSize + padding * 2,
        height: (maxY - minY + 1) * this.cellSize + padding * 2,
      };
    }

    unionBounds(a, b) {
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const right = Math.max(a.x + a.width, b.x + b.width);
      const bottom = Math.max(a.y + a.height, b.y + b.height);
      return {
        x,
        y,
        width: right - x,
        height: bottom - y,
      };
    }

    restoreBaseRegion(rect) {
      const { ctx, dpr } = this;
      const x0 = Math.max(0, Math.floor(rect.x * dpr));
      const y0 = Math.max(0, Math.floor(rect.y * dpr));
      const x1 = Math.min(this.canvas.width, Math.ceil((rect.x + rect.width) * dpr));
      const y1 = Math.min(this.canvas.height, Math.ceil((rect.y + rect.height) * dpr));
      const width = x1 - x0;
      const height = y1 - y0;
      if (width <= 0 || height <= 0) {
        return;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(
        this.baseSceneLayer,
        x0,
        y0,
        width,
        height,
        x0,
        y0,
        width,
        height,
      );
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 / dpr, y0 / dpr, width / dpr, height / dpr);
      ctx.clip();
      this.drawActiveFigure(ctx);
      ctx.restore();
    }

    ensureBackgroundLayer() {
      const { colors } = window.Catendog;
      const key = [
        this.width,
        this.height,
        this.dpr,
        this.cellSize,
        this.fieldX,
        this.fieldY,
        this.fieldWidth,
        this.fieldHeight,
        colors.background,
        colors.field,
        colors.grid,
      ].join('|');
      if (this.backgroundLayer && this.backgroundLayerKey === key) {
        return;
      }

      const layer = document.createElement('canvas');
      layer.width = Math.max(1, Math.round(this.width * this.dpr));
      layer.height = Math.max(1, Math.round(this.height * this.dpr));
      const layerCtx = layer.getContext('2d');
      layerCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      layerCtx.fillStyle = colors.background;
      layerCtx.fillRect(0, 0, this.width, this.height);

      layerCtx.fillStyle = colors.field;
      layerCtx.fillRect(
        this.fieldX,
        this.fieldY,
        this.fieldWidth,
        this.fieldHeight,
      );

      layerCtx.strokeStyle = colors.grid;
      layerCtx.lineWidth = 1;
      layerCtx.beginPath();
      for (let col = 1; col < COLS; col += 1) {
        const x = this.fieldX + col * this.cellSize + 0.5;
        layerCtx.moveTo(x, this.fieldY);
        layerCtx.lineTo(x, this.fieldY + this.fieldHeight);
      }
      for (let row = 1; row < ROWS; row += 1) {
        const y = this.fieldY + row * this.cellSize + 0.5;
        layerCtx.moveTo(this.fieldX, y);
        layerCtx.lineTo(this.fieldX + this.fieldWidth, y);
      }
      layerCtx.stroke();

      this.backgroundLayer = layer;
      this.backgroundLayerKey = key;
    }

    ensureRowNumberLayers() {
      const {
        width,
        fieldX,
        fieldY,
        fieldHeight,
        fieldWidth,
        borderWidth,
        cellSize,
        dpr,
      } = this;
      const { colors } = window.Catendog;
      const hiddenCount = this.hiddenRows.length;
      const fontSize = Math.max(10, Math.min(20, Math.round(cellSize * 0.45)));
      const key = [
        hiddenCount,
        width,
        fieldX,
        fieldY,
        fieldHeight,
        fieldWidth,
        borderWidth,
        cellSize,
        dpr,
        fontSize,
        colors.rowNumber,
      ].join('|');
      if (this.rowNumberLayers && this.rowNumberLayers.key === key) {
        return;
      }

      const gap = Math.max(4, Math.round(cellSize * 0.16));
      const leftX = fieldX - borderWidth - gap;
      const rightX = fieldX + fieldWidth + borderWidth + gap;
      const regionTop = fieldY;
      const regionHeight = fieldHeight;

      const makeLayer = (regionX, regionWidth, align, textX) => {
        if (regionWidth <= 0) {
          return null;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(regionWidth * dpr));
        canvas.height = Math.max(1, Math.round(regionHeight * dpr));
        const layerCtx = canvas.getContext('2d');
        layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        layerCtx.font = `600 ${fontSize}px system-ui, sans-serif`;
        layerCtx.fillStyle = colors.rowNumber;
        layerCtx.textBaseline = 'middle';
        layerCtx.textAlign = align;
        for (let row = 0; row < ROWS; row += 1) {
          const y = fieldY + (row + 0.5) * cellSize - regionTop;
          layerCtx.fillText(
            String(hiddenCount + ROWS - row),
            textX - regionX,
            y,
          );
        }
        return {
          canvas,
          x: regionX,
          y: regionTop,
          width: regionWidth,
          height: regionHeight,
        };
      };

      const leftRegionWidth = Math.max(0, Math.floor(fieldX - borderWidth));
      const rightRegionX = Math.ceil(fieldX + fieldWidth + borderWidth);
      const rightRegionWidth = Math.max(0, Math.floor(width - rightRegionX));
      this.rowNumberLayers = {
        key,
        left: makeLayer(0, leftRegionWidth, 'right', leftX),
        right: makeLayer(rightRegionX, rightRegionWidth, 'left', rightX),
      };
    }

    renderRowNumbers() {
      const { ctx, width, fieldX, fieldY, fieldHeight, fieldWidth, borderWidth } = this;
      const { colors } = window.Catendog;
      const fontSize = Math.max(10, Math.min(20, Math.round(this.cellSize * 0.45)));
      const gap = Math.max(4, Math.round(this.cellSize * 0.16));
      const leftX = fieldX - borderWidth - gap;
      const rightX = fieldX + fieldWidth + borderWidth + gap;
      const hiddenCount = this.hiddenRows.length;

      if (!this.clearAnimation && !this.fieldShiftAnimation) {
        this.ensureRowNumberLayers();
        const { left, right } = this.rowNumberLayers;
        if (left) {
          ctx.drawImage(left.canvas, left.x, left.y, left.width, left.height);
        }
        if (right) {
          ctx.drawImage(right.canvas, right.x, right.y, right.width, right.height);
        }
        return;
      }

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

    renderSantaConversionCell(ctx, conversion, elapsed) {
      const { fieldX, fieldY, cellSize } = this;
      const { colors } = window.Catendog;
      const local = Math.min(
        1,
        Math.max(0, (elapsed - conversion.delay) / SANTA_CELL_DURATION),
      );
      if (local <= 0) {
        this.drawCellTo(ctx, conversion.col, conversion.row, conversion.from, true);
        return;
      }
      if (local >= 1) {
        this.drawCellTo(ctx, conversion.col, conversion.row, conversion.to, true);
        return;
      }

      const eased = easeOutCubic(local);
      const centerX = fieldX + (conversion.col + 0.5) * cellSize;
      const centerY = fieldY + (conversion.row + 0.5) * cellSize;

      ctx.save();
      ctx.globalAlpha = (1 - eased) * 0.6;
      ctx.fillStyle = colors.santaMagic;
      ctx.beginPath();
      ctx.arc(centerX, centerY, cellSize * (0.2 + eased * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      this.drawCellTo(
        ctx,
        conversion.col,
        conversion.row,
        conversion.from,
        true,
        1 - eased * 0.55,
        1 - eased,
      );
      this.drawCellTo(
        ctx,
        conversion.col,
        conversion.row,
        conversion.to,
        true,
        0.45 + easeOutBack(eased) * 0.55,
        eased,
      );

      for (const sparkle of conversion.sparkles) {
        const distance = cellSize * (0.1 + sparkle.reach * eased);
        const x = centerX + Math.cos(sparkle.angle) * distance;
        const y = centerY + Math.sin(sparkle.angle) * distance;
        const radius = cellSize * sparkle.size * (1 - eased * 0.45);
        const alpha = Math.max(0, (1 - local) * 1.4);
        this.drawSparkle(ctx, x, y, radius, sparkle.shape, alpha);
      }
    }

    renderSantaEffect(ctx, animation) {
      const { fieldX, fieldY, cellSize } = this;
      const { colors } = window.Catendog;
      const waveDuration = SANTA_MAX_DISTANCE * SANTA_WAVE_DELAY;
      const originDuration = (
        waveDuration + SANTA_CELL_DURATION + SANTA_EFFECT_TAIL
      );
      for (const origin of animation.origins) {
        const localElapsed = animation.elapsed - origin.delay;
        if (localElapsed < 0) {
          continue;
        }
        const ringProgress = easeOutCubic(
          Math.min(1, localElapsed / waveDuration),
        );
        const fade = Math.max(0, 1 - localElapsed / originDuration);
        const centerX = fieldX + (origin.col + 0.5) * cellSize;
        const centerY = fieldY + (origin.row + 0.5) * cellSize;

        ctx.save();
        ctx.globalAlpha = fade * 0.55;
        ctx.fillStyle = colors.santaMagic;
        ctx.beginPath();
        ctx.arc(centerX, centerY, cellSize * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const ringRadius = cellSize * (0.45 + ringProgress * SANTA_MAX_DISTANCE);
        ctx.save();
        ctx.globalAlpha = fade * 0.75;
        ctx.strokeStyle = colors.santaMagic;
        ctx.lineWidth = Math.max(1.5, cellSize * 0.07);
        ctx.beginPath();
        ctx.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawSparkle(ctx, x, y, radius, shape, alpha) {
      if (radius <= 0 || alpha <= 0) {
        return;
      }
      const { colors } = window.Catendog;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = colors.santaSparkle;
      ctx.fillStyle = colors.santaSparkle;
      ctx.lineCap = 'round';
      if (shape === 0) {
        ctx.lineWidth = Math.max(1, radius * 0.32);
        ctx.beginPath();
        for (let index = 0; index < 6; index += 1) {
          const angle = (Math.PI / 3) * index;
          ctx.moveTo(x, y);
          ctx.lineTo(
            x + Math.cos(angle) * radius,
            y + Math.sin(angle) * radius,
          );
        }
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawCell(col, row, type, locked = false, scale = 1) {
      this.drawCellTo(this.ctx, col, row, type, locked, scale);
    }

    drawCellTo(ctx, col, row, type, locked = false, scale = 1, alpha = 1) {
      const { fieldX, fieldY, cellSize } = this;
      const { colors, cellImages, COLOR_TYPES } = window.Catendog;
      const isRed = type === COLOR_TYPES.RED;
      const isSanta = type === COLOR_TYPES.SANTA;
      const size = cellSize * scale;
      if (size <= 0) {
        return;
      }
      const x = fieldX + (col + 0.5) * cellSize - size / 2;
      const y = fieldY + (row + 0.5) * cellSize - size / 2;
      const sprite = isSanta
        ? this.santaSprite
        : (isRed ? this.redSprite : this.yellowSprite);
      const image = cellImages[type];
      let fallbackColor = colors.cellYellow;
      if (isRed) {
        fallbackColor = colors.cellRed;
      } else if (isSanta) {
        fallbackColor = colors.cellSanta;
      }

      ctx.globalAlpha = (locked ? 1 : ACTIVE_CELL_ALPHA) * alpha;
      if (sprite) {
        ctx.drawImage(sprite, x, y, size, size);
      } else if (image && image.complete && image.naturalWidth > 0) {
        ctx.drawImage(image, x, y, size, size);
      } else {
        ctx.fillStyle = fallbackColor;
        ctx.fillRect(x, y, size, size);
      }
      ctx.globalAlpha = 1;
    }
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.Status = STATUSES;
  window.Catendog.Game = Game;
})();

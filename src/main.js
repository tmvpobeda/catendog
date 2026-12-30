(function () {
  const { Game, colors } = window.Catendog;
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--page-bg', colors.pageBackground);
  rootStyle.setProperty('--button-bg', colors.buttonBackground);
  rootStyle.setProperty('--button-hover-bg', colors.buttonHoverBackground);
  rootStyle.setProperty('--button-text', colors.buttonText);
  rootStyle.setProperty('--button-border', colors.buttonBorder);
  rootStyle.setProperty('--pause-overlay', colors.pauseOverlay);
  rootStyle.setProperty('--rules-bg', colors.rulesBackground);
  rootStyle.setProperty('--rules-text', colors.rulesText);
  rootStyle.setProperty('--app-bg', colors.background);
  rootStyle.setProperty('--text-muted', colors.textMuted);
  rootStyle.setProperty('--score-color', colors.score);
  rootStyle.setProperty('--figures-color', colors.figures);
  rootStyle.setProperty('--rows-color', colors.clearedRows);
  rootStyle.setProperty('--level-color', colors.level);

  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas);
  game.start();
})();

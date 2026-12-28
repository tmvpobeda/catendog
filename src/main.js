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

  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas);
  game.start();
})();

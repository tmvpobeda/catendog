(function () {
  const { Game, colors } = window.Catendog;
  document.body.style.backgroundColor = colors.pageBackground;
  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas);
  game.start();
})();

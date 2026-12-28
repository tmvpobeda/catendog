(function () {
  const COLOR_TYPES = {
    RED: 'red',
    YELLOW: 'yellow',
  };

  const colorAlgorithms = {
    uniform(count, random) {
      return Array.from({ length: count }, () => (
        random() < 0.5 ? COLOR_TYPES.RED : COLOR_TYPES.YELLOW
      ));
    },
    allRed(count) {
      return Array.from({ length: count }, () => COLOR_TYPES.RED);
    },
    allYellow(count) {
      return Array.from({ length: count }, () => COLOR_TYPES.YELLOW);
    },
    redDominant(count, random) {
      return Array.from({ length: count }, () => (
        random() < 0.75 ? COLOR_TYPES.RED : COLOR_TYPES.YELLOW
      ));
    },
    yellowDominant(count, random) {
      return Array.from({ length: count }, () => (
        random() < 0.75 ? COLOR_TYPES.YELLOW : COLOR_TYPES.RED
      ));
    },
  };

  function createFigure(options = {}) {
    const shapes = window.Catendog.shapes;
    const shapeKeys = Object.keys(shapes);
    const random = options.random || Math.random;
    const shapeKey = options.shapeKey || shapeKeys[Math.floor(random() * shapeKeys.length)];
    const template = shapes[shapeKey];
    if (!template) {
      throw new Error(`Unknown shape: ${shapeKey}`);
    }

    const algorithmName = options.colorAlgorithm || 'uniform';
    const algorithm = colorAlgorithms[algorithmName];
    if (!algorithm) {
      throw new Error(`Unknown color algorithm: ${algorithmName}`);
    }

    const colors = algorithm(template.length, random);
    return {
      shapeKey,
      cells: template.map((cell, index) => ({
        x: cell.x,
        y: cell.y,
        color: colors[index],
      })),
      col: 0,
      row: 0,
    };
  }

  function shuffleFigureColors(figure, random = Math.random) {
    const originalColors = figure.cells.map((cell) => cell.color);
    if (originalColors.every((color) => color === originalColors[0])) {
      return figure;
    }

    let colors = originalColors.slice();
    let attempts = 0;
    do {
      colors = originalColors.slice();
      for (let index = colors.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [colors[index], colors[swapIndex]] = [colors[swapIndex], colors[index]];
      }
      attempts += 1;
    } while (
      colors.every((color, index) => color === originalColors[index]) &&
      attempts < 100
    );

    if (colors.every((color, index) => color === originalColors[index])) {
      const differentIndex = originalColors.findIndex(
        (color) => color !== originalColors[0],
      );
      [colors[0], colors[differentIndex]] = [colors[differentIndex], colors[0]];
    }

    figure.cells.forEach((cell, index) => {
      cell.color = colors[index];
    });
    return figure;
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.COLOR_TYPES = COLOR_TYPES;
  window.Catendog.colorAlgorithms = colorAlgorithms;
  window.Catendog.createFigure = createFigure;
  window.Catendog.shuffleFigureColors = shuffleFigureColors;
})();

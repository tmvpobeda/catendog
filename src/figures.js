(function () {
  const COLOR_TYPES = {
    RED: 'red',
    YELLOW: 'yellow',
    SANTA: 'santa',
  };

  const colorAlgorithms = {
    uniform(count, random) {
      const color = random() < 0.5 ? COLOR_TYPES.RED : COLOR_TYPES.YELLOW;
      return Array(count).fill(color);
    },
    allRed(count) {
      return Array(count).fill(COLOR_TYPES.RED);
    },
    allYellow(count) {
      return Array(count).fill(COLOR_TYPES.YELLOW);
    },
    redDominant(count, random) {
      const color = random() < 0.75 ? COLOR_TYPES.RED : COLOR_TYPES.YELLOW;
      return Array(count).fill(color);
    },
    yellowDominant(count, random) {
      const color = random() < 0.75 ? COLOR_TYPES.YELLOW : COLOR_TYPES.RED;
      return Array(count).fill(color);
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

  function createSantaFigure() {
    return {
      shapeKey: 'santa',
      cells: [{ x: 0, y: 0, color: COLOR_TYPES.SANTA }],
      col: 0,
      row: 0,
    };
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.COLOR_TYPES = COLOR_TYPES;
  window.Catendog.colorAlgorithms = colorAlgorithms;
  window.Catendog.createFigure = createFigure;
  window.Catendog.createSantaFigure = createSantaFigure;
})();

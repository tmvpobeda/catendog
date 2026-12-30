(function () {
  const tickRates = {
    1: 0.2,
    2: 0.28,
    3: 0.38,
    4: 0.53,
    5: 0.72,
    6: 1,
    7: 1.5,
    8: 2.24,
    9: 3.34,
    10: 5,
  };
  const HIGH_LEVEL_START = 6;
  const HIGH_LEVEL_STEP = 4;

  function getTickRate(level) {
    if (tickRates[level] !== undefined) {
      return tickRates[level];
    }
    if (level < 1) {
      return tickRates[1];
    }
    const frequency = 5 ** ((level - HIGH_LEVEL_START) / HIGH_LEVEL_STEP);
    return Number(frequency.toFixed(2));
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.tickRates = tickRates;
  window.Catendog.getTickRate = getTickRate;
})();

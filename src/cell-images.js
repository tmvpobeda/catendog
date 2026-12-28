(function () {
  const dogImage = new Image();
  dogImage.src = 'assets/dog.svg';

  const catImage = new Image();
  catImage.src = 'assets/cat.svg';

  window.Catendog = window.Catendog || {};
  window.Catendog.cellImages = {
    red: dogImage,
    yellow: catImage,
  };
})();

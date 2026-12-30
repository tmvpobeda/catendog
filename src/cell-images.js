(function () {
  const dogImage = new Image();
  dogImage.src = 'assets/dog.svg';

  const catImage = new Image();
  catImage.src = 'assets/cat.svg';

  const santaImage = new Image();
  santaImage.src = 'assets/santa.svg';

  window.Catendog = window.Catendog || {};
  window.Catendog.cellImages = {
    red: dogImage,
    yellow: catImage,
    santa: santaImage,
  };
})();

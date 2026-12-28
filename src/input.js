(function () {
  class Input {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.justPressed = new Set();
      this.pointer = {
        x: 0,
        y: 0,
        down: false,
        justPressed: false,
        justReleased: false,
      };

      this.handleKeyDown = (event) => {
        if (event.repeat) {
          return;
        }
        this.keys.add(event.code);
        this.justPressed.add(event.code);
      };
      this.handleKeyUp = (event) => {
        this.keys.delete(event.code);
      };
      this.handleBlur = () => {
        this.keys.clear();
        this.justPressed.clear();
        this.pointer.down = false;
      };
      this.handlePointerMove = (event) => {
        this.updatePointerPosition(event);
      };
      this.handlePointerDown = (event) => {
        this.updatePointerPosition(event);
        this.pointer.down = true;
        this.pointer.justPressed = true;
      };
      this.handlePointerUp = () => {
        this.pointer.down = false;
        this.pointer.justReleased = true;
      };

      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('blur', this.handleBlur);
      canvas.addEventListener('pointermove', this.handlePointerMove);
      canvas.addEventListener('pointerdown', this.handlePointerDown);
      window.addEventListener('pointerup', this.handlePointerUp);
      canvas.addEventListener('pointercancel', this.handlePointerUp);
    }

    updatePointerPosition(event) {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = event.clientX - rect.left;
      this.pointer.y = event.clientY - rect.top;
    }

    isDown(code) {
      return this.keys.has(code);
    }

    wasPressed(code) {
      return this.justPressed.has(code);
    }

    endFrame() {
      this.justPressed.clear();
      this.pointer.justPressed = false;
      this.pointer.justReleased = false;
    }

    destroy() {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleBlur);
      this.canvas.removeEventListener('pointermove', this.handlePointerMove);
      this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
      window.removeEventListener('pointerup', this.handlePointerUp);
      this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    }
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.Input = Input;
})();

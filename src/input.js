(function () {
  class Input {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.justPressed = new Set();
      this.pointer = {
        x: 0,
        y: 0,
        startX: 0,
        startY: 0,
        deltaX: 0,
        deltaY: 0,
        down: false,
        justPressed: false,
        justReleased: false,
        pointerId: null,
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
        this.pointer.pointerId = null;
      };
      this.handlePointerMove = (event) => {
        if (this.pointer.down && event.pointerId !== this.pointer.pointerId) {
          return;
        }
        this.updatePointerPosition(event);
        if (this.pointer.down) {
          this.pointer.deltaX = this.pointer.x - this.pointer.startX;
          this.pointer.deltaY = this.pointer.y - this.pointer.startY;
        }
      };
      this.handlePointerDown = (event) => {
        if (this.pointer.down) {
          return;
        }
        if (event.pointerType === 'mouse' && event.button !== 0) {
          return;
        }
        this.updatePointerPosition(event);
        this.pointer.down = true;
        this.pointer.justPressed = true;
        this.pointer.pointerId = event.pointerId;
        this.pointer.startX = this.pointer.x;
        this.pointer.startY = this.pointer.y;
        this.pointer.deltaX = 0;
        this.pointer.deltaY = 0;
      };
      this.handlePointerUp = (event) => {
        if (!this.pointer.down) {
          return;
        }
        if (
          event.pointerId !== undefined
          && event.pointerId !== this.pointer.pointerId
        ) {
          return;
        }
        this.updatePointerPosition(event);
        this.pointer.down = false;
        this.pointer.justReleased = true;
        this.pointer.deltaX = this.pointer.x - this.pointer.startX;
        this.pointer.deltaY = this.pointer.y - this.pointer.startY;
      };
      this.handlePointerCancel = (event) => {
        if (!this.pointer.down) {
          return;
        }
        if (
          event.pointerId !== undefined
          && event.pointerId !== this.pointer.pointerId
        ) {
          return;
        }
        this.pointer.down = false;
        this.pointer.pointerId = null;
        this.pointer.justPressed = false;
      };
      this.handleContextMenu = (event) => {
        event.preventDefault();
      };

      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('blur', this.handleBlur);
      canvas.addEventListener('pointermove', this.handlePointerMove);
      canvas.addEventListener('pointerdown', this.handlePointerDown);
      window.addEventListener('pointerup', this.handlePointerUp);
      canvas.addEventListener('pointercancel', this.handlePointerCancel);
      canvas.addEventListener('contextmenu', this.handleContextMenu);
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

    reset() {
      this.keys.clear();
      this.justPressed.clear();
      this.pointer.down = false;
      this.pointer.justPressed = false;
      this.pointer.justReleased = false;
      this.pointer.pointerId = null;
      this.pointer.startX = 0;
      this.pointer.startY = 0;
      this.pointer.deltaX = 0;
      this.pointer.deltaY = 0;
    }

    destroy() {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleBlur);
      this.canvas.removeEventListener('pointermove', this.handlePointerMove);
      this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
      window.removeEventListener('pointerup', this.handlePointerUp);
      this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    }
  }

  window.Catendog = window.Catendog || {};
  window.Catendog.Input = Input;
})();

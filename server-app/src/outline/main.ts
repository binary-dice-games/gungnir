// MIT License © 2026 Binary Dice Games
/** @file The outline window: a border at the area's place (spec/01_core_features/DESIGN.md 4.3). */
import type { Bridge, OutlineState } from '../shared/bridge';

const bridge = (window as unknown as { gungnir: Bridge<never, OutlineState> }).gungnir;
const border = document.getElementById('border')!;

bridge.on((area) => {
  border.hidden = !area;
  if (area) {
    border.style.transform = `translate(${area.x}px, ${area.y}px)`;
    border.style.width = `${area.width}px`;
    border.style.height = `${area.height}px`;
  }
});

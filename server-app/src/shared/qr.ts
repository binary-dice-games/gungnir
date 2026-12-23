// MIT License © 2026 Binary Dice Games
import qrcode from 'qrcode-generator';

/** The quiet zone around a code, in modules, as the standard asks. */
export const QUIET = 4;

/** The dark modules of the QR code of `text`, row by row, without the quiet zone. */
export function qrModules(text: string): boolean[][] {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  return Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => code.isDark(y, x)),
  );
}

/** The code as an SVG path of unit squares, and the side of its view box. */
export function qrPath(text: string): { path: string; side: number } {
  const modules = qrModules(text);
  const path = modules
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + QUIET} ${y + QUIET}h1v1h-1z` : '')))
    .join('');
  return { path, side: modules.length + 2 * QUIET };
}

// MIT License © 2026 Binary Dice Games
/**
 * @file Command line switches the installed app refuses: they would let another program drive it,
 * and so borrow its permission to see the screen and move the mouse. The build's fuses turn off
 * the ones of Node as well.
 */

const FORBIDDEN =
  /^--?(inspect|debug|remote-debugging|remote-allow-origins|js-flags|load-extension|disable-web-security|ignore-certificate-errors|renderer-cmd-prefix|utility-cmd-prefix|gpu-launcher|browser-subprocess-path)/i;

/** The refused switches among a process's arguments. */
export function forbiddenSwitches(argv: readonly string[]): string[] {
  return argv.slice(1).filter((a) => FORBIDDEN.test(a));
}

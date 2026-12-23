// MIT License © 2026 Binary Dice Games
import { spawn } from 'node:child_process';

/** Starts a private X server that picks its own display number, so parallel tests share none. */
export async function startXvfb(size = '1280x800'): Promise<{ name: string; stop: () => void }> {
  const xvfb = spawn(
    'Xvfb',
    ['-displayfd', '3', '-screen', '0', `${size}x24`, '-nolisten', 'tcp'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] },
  );
  const number = await new Promise<string>((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error('Xvfb did not start')), 20_000);
    xvfb.stdio[3]!.on('data', (d: Buffer) => {
      text += d.toString();
      if (text.includes('\n')) {
        clearTimeout(timer);
        resolve(text.trim());
      }
    });
    xvfb.on('error', () => reject(new Error('these tests need Xvfb: install the package xvfb')));
    xvfb.on('exit', () => reject(new Error('Xvfb exited')));
  });
  return { name: `:${number}`, stop: () => xvfb.kill() };
}

/** The folder of this build's protocol, `v1` for `gungnir/1`. */
export const versionDir: string;
/** Builds the site into `out` (emptied first). */
export function buildSite(
  out: string,
  options?: { trackers?: string[]; archive?: string },
): Promise<void>;

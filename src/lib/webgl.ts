let cached: boolean | null = null;

/**
 * True when the browser can actually create a WebGL context (not just when
 * the API exists: it can be blocked by disabled hardware acceleration, a
 * blacklisted GPU, privacy settings...). Result is cached.
 */
export function hasWebGL(): boolean {
  if (cached !== null) return cached;
  if (typeof document === 'undefined') return (cached = false);
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl');
    cached = !!gl;
    // Free the probe context right away (browsers cap live contexts).
    (gl as WebGLRenderingContext | null)
      ?.getExtension('WEBGL_lose_context')
      ?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

interface TauriInternals {
  invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

/** Spolehlivá detekce běhu v desktopovém Tauri v2 obalu (na webu vždy false). */
export function isTauriEnv(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window &&
    typeof (window as unknown as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__
      ?.invoke === 'function'
  );
}

/** Bezpečné otevření externí URL (v Tauri WebView2 přes nativní Rust příkaz, na webu nová záložka). */
export async function openExternalUrl(url: string): Promise<void> {
  const clean = url.trim();
  if (!(clean.startsWith('https://') || clean.startsWith('http://'))) return;
  if (isTauriEnv()) {
    try {
      const internals = (window as unknown as { __TAURI_INTERNALS__: TauriInternals })
        .__TAURI_INTERNALS__;
      await internals.invoke<void>('tds_open_external_url', { url: clean });
      return;
    } catch {
      // Fallback na prohlížeč níže
    }
  }
  if (typeof window !== 'undefined') {
    window.open(clean, '_blank', 'noopener,noreferrer');
  }
}

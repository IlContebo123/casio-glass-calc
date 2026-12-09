import '@testing-library/jest-dom/vitest';

if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  }
}

if (typeof globalThis.ClipboardItem === 'undefined') {
  class MockClipboardItem {
    readonly types: string[];
    private readonly items: Record<string, Blob | string>;

    constructor(items: Record<string, Blob | string>) {
      this.items = items;
      this.types = Object.keys(items);
    }

    async getType(type: string): Promise<Blob> {
      const value = this.items[type];
      if (value instanceof Blob) return value;
      return new Blob([String(value ?? '')], { type });
    }
  }
  (globalThis as unknown as { ClipboardItem: typeof ClipboardItem }).ClipboardItem =
    MockClipboardItem as unknown as typeof ClipboardItem;
}

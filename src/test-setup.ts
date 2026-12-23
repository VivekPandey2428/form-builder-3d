import '@testing-library/jest-dom/vitest';
// jsdom has no canvas. The app must work without one, so report it as unavailable.
HTMLCanvasElement.prototype.getContext = () => null;
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
Element.prototype.scrollIntoView ??= () => {};

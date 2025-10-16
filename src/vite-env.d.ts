/// <reference types="vite/client" />

// Global PDF.js variable for CDN fallback
declare global {
  interface Window {
    pdfjsLib: any;
  }
}

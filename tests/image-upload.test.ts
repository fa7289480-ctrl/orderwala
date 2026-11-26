import { describe, expect, it } from 'bun:test';
import { isValidImageUrlInput, MAX_IMAGE_STRING_LENGTH } from '../src/lib/imageUpload';

describe('Dish Photo & Restaurant Logo Validation', () => {
  it('accepts empty strings, http(s) URLs, and compressed PNG/JPEG/WebP data URIs', () => {
    expect(isValidImageUrlInput('')).toBe(true);
    expect(isValidImageUrlInput('https://cdn.example.com/karahi.webp')).toBe(true);
    expect(isValidImageUrlInput('http://localhost:3000/logo.png')).toBe(true);
    expect(isValidImageUrlInput('data:image/webp;base64,UklGRh4AAABXRUJQVlA4')).toBe(true);
    expect(isValidImageUrlInput('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
    expect(isValidImageUrlInput('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
  });

  it('rejects javascript/SVG payloads and oversized image strings', () => {
    expect(isValidImageUrlInput('javascript:alert(1)')).toBe(false);
    expect(isValidImageUrlInput('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isValidImageUrlInput('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
    const oversized = `data:image/webp;base64,${'A'.repeat(MAX_IMAGE_STRING_LENGTH)}`;
    expect(isValidImageUrlInput(oversized)).toBe(false);
  });
});

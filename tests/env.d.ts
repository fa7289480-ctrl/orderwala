/// <reference types="node" />

declare module 'bun:test' {
  export function describe(name: string, fn: () => void): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function expect<T>(actual: T): {
    toBe(expected: T): void;
    toEqual(expected: unknown): void;
    toBeGreaterThan(expected: number): void;
    toBeGreaterThanOrEqual(expected: number): void;
    toBeLessThanOrEqual(expected: number): void;
    toContain(expected: unknown): void;
    not: {
      toBe(expected: T): void;
      toContain(expected: unknown): void;
      toMatch(pattern: RegExp | string): void;
    };
    toMatch(pattern: RegExp | string): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
  };
}

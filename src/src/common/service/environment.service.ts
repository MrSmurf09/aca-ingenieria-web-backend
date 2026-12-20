// Libraries
import { Injectable } from '@nestjs/common';

@Injectable()
export class EnvironmentService {
  get(key: string): string {
    return process.env[key] ?? '';
  }

  // For values the app cannot work without: fails at startup instead of failing later with an obscure error.
  getRequired(key: string, minLength = 1): string {
    const value = this.get(key);
    if (value.length < minLength) {
      throw new Error(`Environment variable ${key} is required and must have at least ${minLength} characters.`);
    }
    return value;
  }

  // Integer variable with a default; a value outside [min, max] is a configuration error, not silently clamped.
  getInt(key: string, fallback: number, min: number, max: number): number {
    const raw = this.get(key);
    if (raw === '') return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(`Environment variable ${key} must be an integer between ${min} and ${max}.`);
    }
    return value;
  }

  // Ratio between 0 and 1 (e.g. a sampling rate) with a default; anything else is a configuration error.
  getRatio(key: string, fallback: number): number {
    const raw = this.get(key).trim();
    if (raw === '') return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`Environment variable ${key} must be a number between 0 and 1.`);
    }
    return value;
  }

  // Boolean switch with a default; only `true` / `false` (any case) are valid, so a typo never silently turns a security
  // feature on or off.
  getBoolean(key: string, fallback: boolean): boolean {
    const raw = this.get(key).trim().toLowerCase();
    if (raw === '') return fallback;
    if (raw !== 'true' && raw !== 'false') throw new Error(`Environment variable ${key} must be true or false.`);
    return raw === 'true';
  }
}

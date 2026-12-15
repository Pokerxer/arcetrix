import { describe, expect, test } from 'vitest';
import { describePickupError, isAbortError, parsePickupError, PickupApiError } from './errors';

describe('parsePickupError', () => {
  test('keeps code, status and extra fields such as checks', () => {
    const checks = [{ key: 'hours', ok: false, label: 'Pickup hours', detail: 'Not set' }];
    const error = parsePickupError(409, { success: false, code: 'BRANCH_CHECKS_FAILED', message: 'Checks failed', checks });
    expect(error).toBeInstanceOf(PickupApiError);
    expect(error.code).toBe('BRANCH_CHECKS_FAILED');
    expect(error.status).toBe(409);
    expect(error.message).toBe('Checks failed');
    expect(error.checks).toEqual(checks);
    expect(error.details).not.toHaveProperty('success');
  });
  test('keeps reasons, including when nested under data', () => {
    expect(parsePickupError(422, { code: 'X', reasons: ['above_shelf', 3] }).reasons).toEqual(['above_shelf']);
    expect(parsePickupError(422, { code: 'X', data: { reasons: ['margin_below_min'] } }).reasons).toEqual(['margin_below_min']);
  });
  test('falls back when the body is missing or not JSON', () => {
    const error = parsePickupError(403, null);
    expect(error.code).toBe('HTTP_403');
    expect(error.message).toMatch(/Platform admin/);
    expect(parsePickupError(502, 'oops').message).toMatch(/Nothing was changed/);
    expect(error.checks).toBeNull();
  });
});

describe('describePickupError', () => {
  test('human copy for known codes', () => {
    expect(describePickupError(new PickupApiError('x', 'REASON_REQUIRED', 400))).toMatch(/reason is required/);
    expect(describePickupError(new PickupApiError('x', 'BRANCH_CHECKS_FAILED', 409))).toMatch(/every check passes/);
    expect(describePickupError(new PickupApiError('Server says', 'OTHER', 400))).toBe('Server says');
    expect(describePickupError(new TypeError('Failed to fetch'))).toMatch(/Could not reach/);
    expect(describePickupError('nope')).toMatch(/Nothing was changed/);
  });
  test('isAbortError', () => {
    expect(isAbortError(new DOMException('aborted', 'AbortError'))).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });
});

describe('backend error codes', () => {
  test('each code has human copy', () => {
    const fixed = ['PRICING_REQUIRED', 'VENDOR_ACCEPTANCE_REQUIRED', 'ADDRESS_MISSING', 'TENANT_NOT_FOUND', 'BRANCH_NOT_FOUND', 'VARIANT_NOT_FOUND'];
    for (const code of fixed) {
      const text = describePickupError(new PickupApiError('raw server text', code, 400));
      expect(text).not.toBe('raw server text');
      expect(text).not.toMatch(/_/);
    }
  });
  test('validation-style codes keep the server detail', () => {
    expect(describePickupError(new PickupApiError('ratePct is out of range', 'INVALID_PRICING', 400))).toBe('Pricing terms are invalid: ratePct is out of range');
    expect(describePickupError(new PickupApiError('bad', 'INVALID_CONFIG', 400))).toBe('Pickup settings are invalid: bad');
    expect(describePickupError(new PickupApiError('hours must be a list', 'VALIDATION_ERROR', 400))).toBe('Check the form: hours must be a list');
  });
});

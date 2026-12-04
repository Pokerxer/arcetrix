export function accountReturnPath(value: string | null): string {
  return value && /^\/my-account(?:\/pay\/[a-f0-9]{48})?$/.test(value)
    ? value
    : '/my-account';
}

export function signInHref(value: string | null): string {
  return value ? `/login?redirect=${encodeURIComponent(accountReturnPath(value))}` : '/login';
}

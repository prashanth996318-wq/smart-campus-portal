export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PasswordCheckResult {
  minLength: boolean;
  uppercase: boolean;
  lowercase: boolean;
  number: boolean;
  score: number;
  isValid: boolean;
}

export function checkPasswordStrength(password: string): PasswordCheckResult {
  const minLength = password.length >= 8 && password.length <= 72;
  const uppercase = /[A-Z]/.test(password);
  const lowercase = /[a-z]/.test(password);
  const number = /\d/.test(password);
  const score = [minLength, uppercase, lowercase, number].filter(Boolean).length;
  return {
    minLength,
    uppercase,
    lowercase,
    number,
    score,
    isValid: minLength && uppercase && lowercase && number,
  };
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  if (!EMAIL_REGEX.test(trimmed)) return 'Please enter a valid email address.';
  return null;
}

export function extractApiErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (typeof err === 'object' && err !== null) {
    const maybeAxios = err as {
      response?: { data?: { message?: string; errors?: Array<{ field?: string; message?: string }> } };
      message?: string;
    };
    const data = maybeAxios.response?.data;
    if (data?.errors && data.errors.length > 0 && data.errors[0]?.message) {
      return data.errors[0].message;
    }
    if (data?.message) return data.message;
    if (maybeAxios.message?.toLowerCase().includes('timeout')) {
      return 'Server is waking up from sleep. Please click Sign In again in a few seconds.';
    }
    if (maybeAxios.message === 'Network Error') {
      return import.meta.env.PROD
        ? 'Unable to reach the Smart Campus API server. Check VITE_API_URL and backend status.'
        : 'Unable to reach the Smart Campus server. Ensure the backend is running on port 5000.';
    }
    if (maybeAxios.message) return maybeAxios.message;
  }
  return fallback;
}

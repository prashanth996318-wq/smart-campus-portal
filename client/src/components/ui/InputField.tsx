import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  icon?: React.ReactNode;
  isPassword?: boolean;
}

export const InputField = React.forwardRef<HTMLInputElement, InputFieldProps>(
  ({ label, error, icon, isPassword = false, id, className = '', type, ...rest }, ref) => {
    const [showPassword, setShowPassword] = useState(false);
    const inputId = id || rest.name || label.toLowerCase().replace(/\s+/g, '-');
    const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type || 'text';

    return (
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block font-display text-xs font-medium uppercase tracking-[0.12em] text-slate-300"
        >
          {label}
        </label>
        <div className="relative">
          {icon && (
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            type={resolvedType}
            aria-invalid={Boolean(error)}
            className={`cyber-input ${icon ? 'pl-10' : ''} ${isPassword ? 'pr-11' : ''} ${
              error ? 'border-rose-400/70 focus:border-rose-400 focus:shadow-none' : ''
            } ${className}`}
            {...rest}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-cyan-300"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    );
  }
);

InputField.displayName = 'InputField';

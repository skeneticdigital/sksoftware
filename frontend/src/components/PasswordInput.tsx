import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  showLeftIcon?: boolean;
}

export const PasswordInput: React.FC<Props> = ({
  value,
  onChange,
  placeholder = 'Enter password',
  required = false,
  minLength,
  showLeftIcon = false,
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative flex items-center">
      {showLeftIcon && (
        <Lock className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
      )}
      <input
        type={visible ? 'text' : 'password'}
        className={`input ${showLeftIcon ? 'pl-10' : ''} pr-10`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        minLength={minLength}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-600 focus:outline-none"
        title={visible ? 'Hide password' : 'Show password'}
        tabIndex={-1}
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};

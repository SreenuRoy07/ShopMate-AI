import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface BackButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

export const BackButton: React.FC<BackButtonProps> = ({
  onClick,
  label = 'Back',
  className = '',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label === 'Back' ? 'Go back to previous page' : label}
      className={`inline-flex items-center gap-2 px-3.5 py-2 border border-[#DED7CA] bg-[#F1EDE4]/90 text-xs uppercase tracking-[0.15em] font-medium text-[#4A4640] hover:text-[#18181B] hover:border-[#18181B] hover:bg-[#F1EDE4] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18181B] ${className}`}
    >
      <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
      <span>{label}</span>
    </button>
  );
};

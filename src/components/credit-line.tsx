import React from 'react';

export const CREDIT_TEXT = 'Built by Ranjha Farhan';

interface CreditLineProps {
  prefix?: string;
  className?: string;
}

export const CreditLine: React.FC<CreditLineProps> = ({ prefix, className = '' }) => {
  return (
    <footer className={`w-full py-4 px-4 text-center font-sans text-xs text-muted no-print ${className}`}>
      <p className="whitespace-nowrap overflow-x-auto">
        {prefix ? `${prefix} · ${CREDIT_TEXT}` : CREDIT_TEXT}
      </p>
    </footer>
  );
};

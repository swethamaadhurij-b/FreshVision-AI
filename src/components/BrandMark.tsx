export function BrandMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#0E3D22" />
      {/* Subtle inspection reticle corners */}
      <path d="M8 12V9H11" stroke="#86EFAC" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M28 12V9H25" stroke="#86EFAC" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 24V27H11" stroke="#86EFAC" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M28 24V27H25" stroke="#86EFAC" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      {/* Crisp botanical leaf emblem */}
      <path
        d="M11.5 23.5C11.5 16.5 16.5 11.5 24.5 11.5C24.5 19.5 19.5 24.5 12.5 24.5C12.1 24.5 11.8 24.4 11.5 23.5Z"
        fill="#22C55E"
      />
      <path
        d="M12.5 23.5C15.5 20.5 18.5 17.5 21.5 14.5"
        stroke="#0E3D22"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

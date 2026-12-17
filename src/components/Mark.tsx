export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 44 44"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    >
      <path d="M7 23h30c-1.3 9-7.1 13-15 13S8.5 32 7 23ZM5 21c-4-4-4 4 2 6m32-6c4-4 4 4-2 6M16 38h12M14 19c-6-7 7-6 2-13m7 13c-5-7 8-7 3-15m5 15c-2-4 4-5 3-9" />
    </svg>
  );
}

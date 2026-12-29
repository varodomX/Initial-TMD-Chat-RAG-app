"use client";

import { useId } from "react";

/** Kaen Fah: a cloud forecaster with a sunshine halo and a teal scarf. */
export function WeatherMascot({ compact = false }: { compact?: boolean }) {
  const id = useId();

  return (
    <svg
      aria-hidden="true"
      className={compact ? "size-10" : "size-24 sm:size-28"}
      fill="none"
      viewBox="0 0 160 160"
    >
      <defs>
        <linearGradient id={`${id}-cloud`} x1="60" y1="45" x2="100" y2="130" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="0.58" stopColor="#EDF9FF" />
          <stop offset="1" stopColor="#BCE8F5" />
        </linearGradient>
        <linearGradient id={`${id}-sun`} x1="97" y1="22" x2="123" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFEAA6" />
          <stop offset="1" stopColor="#F5B65F" />
        </linearGradient>
        <linearGradient id={`${id}-scarf`} x1="54" y1="111" x2="111" y2="141" gradientUnits="userSpaceOnUse">
          <stop stopColor="#55DCD5" />
          <stop offset="1" stopColor="#2199B6" />
        </linearGradient>
      </defs>

      {!compact && <ellipse cx="79" cy="148" rx="36" ry="5" fill="#68CBE4" opacity="0.13" />}

      {/* The sun peeks above the cloud, making the silhouette recognizable at small sizes. */}
      <g stroke="#F9CF7D" strokeLinecap="round" strokeWidth="4">
        <path d="M109 12v7m25 3-5 6m17 16-8 2M86 21l5 6m47 37 6 4" />
      </g>
      <circle cx="110" cy="47" r="25" fill={`url(#${id}-sun)`} />
      <circle cx="110" cy="47" r="18" stroke="#FFF1C5" strokeWidth="1.5" opacity="0.7" />

      {/* Little boots and an enthusiastic wave. */}
      <path d="m60 126-3 13c-1 5 11 7 15 3l3-14m15 0 3 14c4 4 16 2 15-3l-4-13" fill="#4BBACB" stroke="#96E4EC" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M38 96c-12 3-16 12-13 17 3 4 10 2 13-3m88-21c10-3 14-11 12-18" stroke="#C8F2FC" strokeWidth="8" strokeLinecap="round" />
      <path d="m138 73-4-5m5 5 4-5" stroke="#C8F2FC" strokeWidth="5" strokeLinecap="round" />

      {/* Rounded cloud with a soft blue underside. */}
      <path d="M43 119c-17 0-28-11-28-25 0-12 8-22 20-25-1-15 10-27 24-27 7 0 12 2 17 6 5-12 15-19 27-17 15 2 24 15 23 29 13 3 22 14 22 27 0 18-13 32-31 32H43Z" fill={`url(#${id}-cloud)`} stroke="#A3D9ED" strokeWidth="3" strokeLinejoin="round" />
      <path d="M27 86c2-5 6-8 11-9m7-19c3-5 7-7 12-7" stroke="white" strokeWidth="4" strokeLinecap="round" opacity="0.9" />

      {/* Warm cheeks, glossy eyes, and a small open smile. */}
      <ellipse cx="48" cy="98" rx="9" ry="5" fill="#F7B7B9" opacity="0.75" />
      <ellipse cx="111" cy="98" rx="9" ry="5" fill="#F7B7B9" opacity="0.75" />
      <ellipse cx="60" cy="86" rx="7" ry="9" fill="#17324C" />
      <ellipse cx="99" cy="86" rx="7" ry="9" fill="#17324C" />
      <circle cx="62" cy="83" r="2.5" fill="white" />
      <circle cx="101" cy="83" r="2.5" fill="white" />
      <path d="M70 100c3 9 16 9 20 0" fill="#17324C" stroke="#17324C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M76 105c2-2 6-2 8 0" stroke="#F2A9B2" strokeWidth="3" strokeLinecap="round" />

      {/* A forecaster's scarf replaces the old robot body. */}
      <path d="m94 119 12 1 8 19-16-3-4-17Z" fill={`url(#${id}-scarf)`} stroke="#268FAA" strokeWidth="2" strokeLinejoin="round" />
      <path d="M49 115c16 7 44 7 60 0v11c-18 8-43 8-60 0v-11Z" fill={`url(#${id}-scarf)`} stroke="#268FAA" strokeWidth="2" strokeLinejoin="round" />
      <path d="M55 119c10 3 19 4 27 4" stroke="#ACF5E9" strokeWidth="2.5" strokeLinecap="round" opacity="0.75" />
      {!compact && <g><circle cx="94" cy="123" r="7" fill="#153F56" stroke="#91E4E6" strokeWidth="1.5" /><path d="m95 118-5 6h4l-1 4 5-6h-4l1-4Z" fill="#FFE096" /></g>}
    </svg>
  );
}

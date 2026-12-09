import React from 'react';

export type MathGlyphName =
  | 'frac'
  | 'mixedFrac'
  | 'sqrt'
  | 'cbrt'
  | 'sqr'
  | 'cube'
  | 'pow'
  | 'nthRoot'
  | 'pow10'
  | 'powE'
  | 'logBase'
  | 'sum'
  | 'integral'
  | 'derivative'
  | 'inv'
  | 'exp10'
  | 'sd'
  | 'abdc';

interface MathKeyGlyphProps {
  name: MathGlyphName;
  className?: string;
}

export const MathKeyGlyph: React.FC<MathKeyGlyphProps> = ({ name, className }) => {
  const cls = className ? `math-glyph ${className}` : 'math-glyph';

  switch (name) {
    case 'frac':
      return (
        <svg className={cls} viewBox="0 0 22 20" aria-hidden="true">
          <rect x="6.5" y="1.5" width="9" height="6.2" rx="1" fill="currentColor" fillOpacity="0.92" />
          <line x1="3.5" y1="10" x2="18.5" y2="10" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
          <rect x="6.5" y="12.3" width="9" height="6.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'mixedFrac':
      return (
        <svg className={cls} viewBox="0 0 28 18" aria-hidden="true">
          <rect x="2" y="5.5" width="7.2" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.35" />
          <rect x="14.5" y="1.2" width="8.5" height="5.4" rx="0.9" fill="currentColor" fillOpacity="0.9" />
          <line x1="12" y1="9" x2="25.5" y2="9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="14.5" y="11.4" width="8.5" height="5.4" rx="0.9" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'sqrt':
      return (
        <svg className={cls} viewBox="0 0 26 18" aria-hidden="true">
          <path
            d="M2.5 10.5 L5.2 10.5 L8.2 15.8 L11.5 2.5 L24 2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="13.5" y="5.6" width="8.5" height="8.5" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'cbrt':
      return (
        <svg className={cls} viewBox="0 0 28 18" aria-hidden="true">
          <text x="1.2" y="7.5" fontSize="7.4" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            3
          </text>
          <path
            d="M4.8 10.5 L6.8 10.5 L9.5 15.8 L12.8 2.8 L25.5 2.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="15" y="5.8" width="8.2" height="8.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );

    case 'nthRoot':
      return (
        <svg className={cls} viewBox="0 0 28 18" aria-hidden="true">
          <rect x="1.5" y="2.2" width="5.6" height="5.6" rx="0.9" fill="currentColor" fillOpacity="0.9" />
          <path
            d="M5.2 10.8 L7.2 10.8 L9.8 15.8 L13.1 2.8 L25.5 2.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="15.2" y="5.8" width="8.2" height="8.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );

    case 'sqr':
      return (
        <svg className={cls} viewBox="0 0 22 18" aria-hidden="true">
          <text x="3.5" y="14.5" fontSize="13.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <text x="12.5" y="7.5" fontSize="8.5" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            2
          </text>
        </svg>
      );

    case 'cube':
      return (
        <svg className={cls} viewBox="0 0 22 18" aria-hidden="true">
          <text x="3.5" y="14.5" fontSize="13.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <text x="12.5" y="7.5" fontSize="8.5" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            3
          </text>
        </svg>
      );

    case 'pow':
      return (
        <svg className={cls} viewBox="0 0 24 18" aria-hidden="true">
          <text x="3" y="14.5" fontSize="13.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <rect x="13" y="2.2" width="7.2" height="6.8" rx="1" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'inv':
      return (
        <svg className={cls} viewBox="0 0 26 18" aria-hidden="true">
          <text x="2.5" y="14.5" fontSize="13.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <text x="11" y="7.8" fontSize="8.3" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            −1
          </text>
        </svg>
      );

    case 'pow10':
      return (
        <svg className={cls} viewBox="0 0 27 18" aria-hidden="true">
          <text x="1.5" y="14.5" fontSize="11.5" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            10
          </text>
          <rect x="16.8" y="2.2" width="6.8" height="6.4" rx="0.9" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'powE':
      return (
        <svg className={cls} viewBox="0 0 22 18" aria-hidden="true">
          <text x="3" y="14.5" fontSize="13" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            e
          </text>
          <rect x="11.5" y="2.2" width="6.8" height="6.4" rx="0.9" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'logBase':
      return (
        <svg className={cls} viewBox="0 0 38 18" aria-hidden="true">
          <text x="1" y="12.2" fontSize="10" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            log
          </text>
          <rect x="20.8" y="10" width="5" height="5" rx="0.8" fill="currentColor" fillOpacity="0.9" />
          <rect x="27.8" y="3.8" width="7.2" height="7.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'sum':
      return (
        <svg className={cls} viewBox="0 0 20 18" aria-hidden="true">
          <path
            d="M15.5 4.2 L15.5 2.5 L4.5 2.5 L10.5 9 L4.5 15.5 L15.5 15.5 L15.5 13.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'integral':
      return (
        <svg className={cls} viewBox="0 0 32 18" aria-hidden="true">
          <path
            d="M9.5 3.2 C7.8 2.2 6.8 3.3 6.8 6 L6.8 12.2 C6.8 14.9 5.8 16 4.1 15"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <rect x="11.2" y="5" width="7.6" height="7.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.35" />
          <text x="20.4" y="12.5" fontSize="8.8" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            dx
          </text>
        </svg>
      );

    case 'derivative':
      return (
        <svg className={cls} viewBox="0 0 36 18" aria-hidden="true">
          <text x="1" y="13" fontSize="10.4" fontStyle="italic" fontWeight="600" fontFamily="Georgia, serif" fill="currentColor">
            d
          </text>
          <line x1="8.4" y1="14.2" x2="13.2" y2="3.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <text x="14" y="13" fontSize="10.4" fontStyle="italic" fontWeight="600" fontFamily="Georgia, serif" fill="currentColor">
            dx
          </text>
          <rect x="27.2" y="4.2" width="7" height="7.6" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'exp10':
      return (
        <svg className={cls} viewBox="0 0 38 18" aria-hidden="true">
          <text x="1.5" y="13.5" fontSize="11.2" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            ×10
          </text>
          <text x="26.2" y="7.5" fontSize="8.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
        </svg>
      );

    case 'sd':
      return (
        <svg className={cls} viewBox="0 0 32 18" aria-hidden="true">
          <text x="2" y="13" fontSize="11" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            S
          </text>
          <path
            d="M11 7 L19.5 7 M17 4.7 L19.8 7 L17 9.3 M19.5 11.3 L11 11.3 M13.5 9 L10.7 11.3 L13.5 13.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="21.5" y="13" fontSize="11" fontWeight="700" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            D
          </text>
        </svg>
      );

    case 'abdc':
      return (
        <svg className={cls} viewBox="0 0 48 16" aria-hidden="true">
          <text x="0.5" y="11" fontSize="8.2" fontWeight="600" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            a b/c
          </text>
          <path
            d="M24 6.5 L30 6.5 M28.2 4.8 L30.3 6.5 L28.2 8.2 M30 9.8 L24 9.8 M25.8 8.1 L23.7 9.8 L25.8 11.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="32.2" y="11" fontSize="8.2" fontWeight="600" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            d/c
          </text>
        </svg>
      );
  }
};

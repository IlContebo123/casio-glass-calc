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
  | 'abdc'
  | 'add'
  | 'sub'
  | 'mul'
  | 'div'
  | 'eq'
  | 'dot'
  | 'neg'
  | 'dms';

interface MathKeyGlyphProps {
  name: MathGlyphName;
  className?: string;
}

export const MathKeyGlyph: React.FC<MathKeyGlyphProps> = ({ name, className }) => {
  const cls = className ? `math-glyph ${className}` : 'math-glyph';

  switch (name) {
    case 'add':
      return (
        <svg className={cls} viewBox="0 0 22 22" aria-hidden="true">
          <path
            d="M11 4.2V17.8M4.2 11H17.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'sub':
      return (
        <svg className={cls} viewBox="0 0 22 22" aria-hidden="true">
          <line
            x1="4.2"
            y1="11"
            x2="17.8"
            y2="11"
            stroke="currentColor"
            strokeWidth="2.15"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'mul':
      return (
        <svg className={cls} viewBox="0 0 22 22" aria-hidden="true">
          <path
            d="M5.6 5.6L16.4 16.4M16.4 5.6L5.6 16.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.05"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'div':
      return (
        <svg className={cls} viewBox="0 0 22 22" aria-hidden="true">
          <line
            x1="4"
            y1="11"
            x2="18"
            y2="11"
            stroke="currentColor"
            strokeWidth="2.05"
            strokeLinecap="round"
          />
          <circle cx="11" cy="5.4" r="1.75" fill="currentColor" />
          <circle cx="11" cy="16.6" r="1.75" fill="currentColor" />
        </svg>
      );

    case 'eq':
      return (
        <svg className={cls} viewBox="0 0 22 22" aria-hidden="true">
          <path
            d="M4.2 8.2H17.8M4.2 13.8H17.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.15"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'dot':
      return (
        <svg className={cls} viewBox="0 0 22 22" aria-hidden="true">
          <circle cx="11" cy="11" r="2.75" fill="currentColor" />
        </svg>
      );

    case 'neg':
      return (
        <svg className={cls} viewBox="0 0 28 18" aria-hidden="true">
          <path
            d="M7.2 2.4C4.2 5.4 4.2 12.6 7.2 15.6M20.8 2.4C23.8 5.4 23.8 12.6 20.8 15.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <line
            x1="9.6"
            y1="9"
            x2="18.4"
            y2="9"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'dms':
      return (
        <svg className={cls} viewBox="0 0 32 18" aria-hidden="true">
          <circle
            cx="5.2"
            cy="6.4"
            r="2.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M12.2 4.6C12.2 6.8 11.4 8.6 10.2 9.8M18.8 4.6C18.8 6.8 18 8.6 16.8 9.8M25.4 4.6C25.4 6.8 24.6 8.6 23.4 9.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'frac':
      return (
        <svg className={cls} viewBox="0 0 20 19" aria-hidden="true">
          <rect x="5.4" y="1.1" width="9.2" height="6.1" rx="1" fill="currentColor" fillOpacity="0.94" />
          <line x1="2.2" y1="9.5" x2="17.8" y2="9.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <rect x="5.4" y="11.8" width="9.2" height="6.1" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );

    case 'mixedFrac':
      return (
        <svg className={cls} viewBox="0 0 26 17" aria-hidden="true">
          <rect x="1.2" y="4.9" width="7.4" height="7.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.45" />
          <rect x="14.2" y="1" width="8.6" height="5.3" rx="0.9" fill="currentColor" fillOpacity="0.94" />
          <line x1="11.4" y1="8.5" x2="25" y2="8.5" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
          <rect x="14.2" y="10.7" width="8.6" height="5.3" rx="0.9" fill="none" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      );

    case 'sqrt':
      return (
        <svg className={cls} viewBox="0 0 24 17" aria-hidden="true">
          <path
            d="M1.4 9.8 L4.2 9.8 L7.4 15.2 L10.8 2 L22.8 2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="12.6" y="4.9" width="8.8" height="8.8" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );

    case 'cbrt':
      return (
        <svg className={cls} viewBox="0 0 26 17" aria-hidden="true">
          <text x="0.8" y="7.5" fontSize="8" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            3
          </text>
          <path
            d="M4.2 10 L6.4 10 L9.2 15.2 L12.4 2.2 L24.6 2.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="14.4" y="5" width="8.4" height="8.4" rx="1" fill="none" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      );

    case 'nthRoot':
      return (
        <svg className={cls} viewBox="0 0 26 17" aria-hidden="true">
          <rect x="0.9" y="1.7" width="5.8" height="5.8" rx="0.9" fill="currentColor" fillOpacity="0.94" />
          <path
            d="M4.8 10.2 L6.8 10.2 L9.5 15.2 L12.7 2.2 L24.8 2.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="14.6" y="5" width="8.4" height="8.4" rx="1" fill="none" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      );

    case 'sqr':
      return (
        <svg className={cls} viewBox="0 0 20 17" aria-hidden="true">
          <text x="2.2" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <text x="11.8" y="7.8" fontSize="9.2" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            2
          </text>
        </svg>
      );

    case 'cube':
      return (
        <svg className={cls} viewBox="0 0 20 17" aria-hidden="true">
          <text x="2.2" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <text x="11.8" y="7.8" fontSize="9.2" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            3
          </text>
        </svg>
      );

    case 'pow':
      return (
        <svg className={cls} viewBox="0 0 22 17" aria-hidden="true">
          <text x="1.8" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <rect x="12.2" y="1.6" width="7.6" height="7.2" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );

    case 'inv':
      return (
        <svg className={cls} viewBox="0 0 24 17" aria-hidden="true">
          <text x="1.5" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
          <text x="10.4" y="7.8" fontSize="9.2" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            −1
          </text>
        </svg>
      );

    case 'pow10':
      return (
        <svg className={cls} viewBox="0 0 25 17" aria-hidden="true">
          <text x="0.8" y="14.2" fontSize="12.2" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            10
          </text>
          <rect x="16.4" y="1.6" width="7.2" height="6.8" rx="1" fill="none" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      );

    case 'powE':
      return (
        <svg className={cls} viewBox="0 0 20 17" aria-hidden="true">
          <text x="2" y="14.2" fontSize="14" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            e
          </text>
          <rect x="11" y="1.6" width="7.2" height="6.8" rx="1" fill="none" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      );

    case 'logBase':
      return (
        <svg className={cls} viewBox="0 0 36 17" aria-hidden="true">
          <text x="0.6" y="12.2" fontSize="11.2" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            log
          </text>
          <rect x="19.6" y="9.4" width="5.4" height="5.4" rx="0.9" fill="currentColor" fillOpacity="0.94" />
          <rect x="26.6" y="2.8" width="7.8" height="7.8" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );

    case 'sum':
      return (
        <svg className={cls} viewBox="0 0 18 17" aria-hidden="true">
          <path
            d="M14.8 3.6 L14.8 1.8 L3.2 1.8 L9.6 8.5 L3.2 15.2 L14.8 15.2 L14.8 13.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'integral':
      return (
        <svg className={cls} viewBox="0 0 30 17" aria-hidden="true">
          <path
            d="M8.6 2.6 C6.8 1.6 5.6 2.8 5.6 5.6 L5.6 11.8 C5.6 14.6 4.4 15.8 2.6 14.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <rect x="10.2" y="4.4" width="7.8" height="7.8" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <text x="19.5" y="12.4" fontSize="9.8" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            dx
          </text>
        </svg>
      );

    case 'derivative':
      return (
        <svg className={cls} viewBox="0 0 34 17" aria-hidden="true">
          <text x="0.6" y="12.8" fontSize="11.2" fontStyle="italic" fontWeight="650" fontFamily="Georgia, serif" fill="currentColor">
            d
          </text>
          <line x1="7.8" y1="14" x2="12.6" y2="3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <text x="13.4" y="12.8" fontSize="11.2" fontStyle="italic" fontWeight="650" fontFamily="Georgia, serif" fill="currentColor">
            dx
          </text>
          <rect x="25.8" y="3.6" width="7.4" height="8" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      );

    case 'exp10':
      return (
        <svg className={cls} viewBox="0 0 36 17" aria-hidden="true">
          <text x="0.8" y="13.5" fontSize="12.4" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            ×10
          </text>
          <text x="27.4" y="7.5" fontSize="9.4" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
            x
          </text>
        </svg>
      );

    case 'sd':
      return (
        <svg className={cls} viewBox="0 0 30 17" aria-hidden="true">
          <text x="1" y="13" fontSize="12" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            S
          </text>
          <path
            d="M10.2 6.5 L18.8 6.5 M16.4 4.2 L19.1 6.5 L16.4 8.8 M18.8 11 L10.2 11 M12.6 8.7 L9.9 11 L12.6 13.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="20.8" y="13" fontSize="12" fontWeight="750" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            D
          </text>
        </svg>
      );

    case 'abdc':
      return (
        <svg className={cls} viewBox="0 0 46 15" aria-hidden="true">
          <text x="0.4" y="10.8" fontSize="8.8" fontWeight="650" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            a b/c
          </text>
          <path
            d="M23.2 6.2 L29.2 6.2 M27.4 4.5 L29.5 6.2 L27.4 7.9 M29.2 9.6 L23.2 9.6 M25 7.9 L22.9 9.6 L25 11.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="31.2" y="10.8" fontSize="8.8" fontWeight="650" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            d/c
          </text>
        </svg>
      );
  }
};

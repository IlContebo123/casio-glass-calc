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
  | 'fact'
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
  | 'dms'
  | 'mPlus'
  | 'mMinus'
  | 'engLeft'
  | 'comma'
  | 'alphaEq'
  | 'alphaColon';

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
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="9.6"
            y1="9"
            x2="18.4"
            y2="9"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'dms':
      return (
        <svg className={cls} viewBox="0 0 31.6 18" aria-hidden="true">
          <circle
            cx="5.0"
            cy="8.0"
            r="2.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
          />
          {[13.8, 21.0, 28.2].map((cx) => (
            <path
              key={cx}
              d={`M ${cx} 5.35 A 1.35 1.35 0 1 1 ${cx - 1.15} 7.4 C ${cx - 0.35} 7.7, ${cx - 0.45} 9.4, ${cx - 1.45} 10.9 C ${cx - 1.65} 11.2, ${cx - 1.25} 11.65, ${cx - 0.85} 11.4 C ${cx + 0.7} 10.35, ${cx + 1.35} 8.55, ${cx + 1.35} 6.7 A 1.35 1.35 0 0 0 ${cx} 5.35 Z`}
              fill="currentColor"
            />
          ))}
        </svg>
      );

    case 'frac':
      return (
        <svg className={cls} viewBox="0 0 20 19" aria-hidden="true">
          <rect x="5.4" y="1.1" width="9.2" height="6.1" rx="1" fill="currentColor" fillOpacity="0.92" />
          <line x1="2.2" y1="9.5" x2="17.8" y2="9.5" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
          <rect x="5.4" y="11.8" width="9.2" height="6.1" rx="1" fill="none" stroke="currentColor" strokeWidth="1.35" />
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
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="12.6" y="4.9" width="8.8" height="8.8" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.35" />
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
        <svg className={cls} viewBox="0 0 21 17" aria-hidden="true">
          <text x="2.2" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            x
          </text>
          <text x="11.8" y="7.8" fontSize="9.2" fontWeight="650" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            2
          </text>
        </svg>
      );

    case 'cube':
      return (
        <svg className={cls} viewBox="0 0 21 17" aria-hidden="true">
          <text x="2.2" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            x
          </text>
          <text x="11.8" y="7.8" fontSize="9.2" fontWeight="650" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            3
          </text>
        </svg>
      );

    case 'pow':
      return (
        <svg className={cls} viewBox="0 0 22 17" aria-hidden="true">
          <text x="1.8" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            x
          </text>
          <rect x="12.2" y="1.6" width="7.6" height="7.2" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.35" />
        </svg>
      );

    case 'inv':
      return (
        <svg className={cls} viewBox="0 0 25 17" aria-hidden="true">
          <text x="1.5" y="14.2" fontSize="14.5" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            x
          </text>
          <text x="10.4" y="7.8" fontSize="9.2" fontWeight="650" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            −1
          </text>
        </svg>
      );

    case 'fact':
      return (
        <svg className={cls} viewBox="0 0 17 17" aria-hidden="true">
          <text
            x="1.2"
            y="13.8"
            fontSize="14"
            fontStyle="italic"
            fontFamily="Georgia, 'Times New Roman', serif"
            fill="currentColor"
          >
            x
          </text>
          <line
            x1="13.2"
            y1="3.1"
            x2="13.2"
            y2="9.8"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="13.2" cy="13.1" r="1.05" fill="currentColor" />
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
          <text x="2" y="14.2" fontSize="14" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            e
          </text>
          <rect x="11" y="1.6" width="7.2" height="6.8" rx="1" fill="none" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      );

    case 'logBase':
      return (
        <svg className={cls} viewBox="0 0 37 17" aria-hidden="true">
          <text x="0.6" y="12.2" fontSize="11.2" fontWeight="640" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            log
          </text>
          <rect x="19.6" y="9.4" width="5.4" height="5.4" rx="0.9" fill="currentColor" fillOpacity="0.92" />
          <rect x="26.6" y="2.8" width="7.8" height="7.8" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1.35" />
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
        <svg className={cls} viewBox="0 0 35 18" aria-hidden="true">
          <path
            d="M8.0 2.6 C6.3 1.7 5.2 2.9 5.2 5.7 L5.2 12.3 C5.2 15.1 4.1 16.3 2.4 15.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinecap="round"
          />
          <rect x="10.6" y="5.1" width="7.4" height="7.4" rx="1.05" fill="none" stroke="currentColor" strokeWidth="1.35" />
          <text x="20.4" y="12.5" fontSize="9.8" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            dx
          </text>
        </svg>
      );

    case 'derivative':
      return (
        <svg className={cls} viewBox="0 0 38 17" aria-hidden="true">
          <text x="0.8" y="12.6" fontSize="10.2" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            d
          </text>
          <line x1="7.8" y1="14" x2="12.2" y2="3" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <text x="13.4" y="12.6" fontSize="10.2" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor">
            dx
          </text>
          <rect x="28.2" y="4.0" width="7.2" height="7.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.35" />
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
          <text x="1" y="13" fontSize="12" fontWeight="640" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            S
          </text>
          <path
            d="M10.2 6.5 L18.8 6.5 M16.4 4.2 L19.1 6.5 L16.4 8.8 M18.8 11 L10.2 11 M12.6 8.7 L9.9 11 L12.6 13.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="20.8" y="13" fontSize="12" fontWeight="640" fontFamily="ui-sans-serif, system-ui" fill="currentColor">
            D
          </text>
        </svg>
      );

    case 'abdc':
      return (
        <svg className={cls} viewBox="0 0 48 15" aria-hidden="true">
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

    case 'mPlus':
      return (
        <svg className={cls} viewBox="0 0 24.5 17" aria-hidden="true">
          <text
            x="1.2"
            y="13.2"
            fontSize="11.8"
            fontWeight="580"
            fontFamily="var(--font-ui), ui-sans-serif, system-ui"
            fill="currentColor"
          >
            M
          </text>
          <path
            d="M18.8 5.1V12.5M15.1 8.8H22.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'mMinus':
      return (
        <svg className={cls} viewBox="0 0 24.5 16" aria-hidden="true">
          <text
            x="1.0"
            y="12.6"
            fontSize="11.2"
            fontWeight="640"
            fontFamily="var(--font-ui), ui-sans-serif, system-ui"
            fill="currentColor"
          >
            M
          </text>
          <line
            x1="14.8"
            y1="8.4"
            x2="22.4"
            y2="8.4"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'engLeft':
      return (
        <svg className={cls} viewBox="0 0 20 15" aria-hidden="true">
          <path
            d="M16.8 7.5H3.6M8.2 3.5L3.4 7.5L8.2 11.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'comma':
      return (
        <svg className={cls} viewBox="0 0 11 15" aria-hidden="true">
          <path
            d="M5.8 4.2 A 1.65 1.65 0 1 1 4.4 6.7 C 5.35 7.05, 5.2 9.0, 3.9 10.75 C 3.65 11.1, 4.1 11.6, 4.55 11.3 C 6.45 10.05, 7.45 8.0, 7.45 5.85 A 1.65 1.65 0 0 0 5.8 4.2 Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'alphaEq':
      return (
        <svg className={cls} viewBox="0 0 14 15" aria-hidden="true">
          <path
            d="M2.0 5.4H12.0M2.0 9.8H12.0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'alphaColon':
      return (
        <svg className={cls} viewBox="0 0 8 15" aria-hidden="true">
          <circle cx="4" cy="4.6" r="1.55" fill="currentColor" />
          <circle cx="4" cy="10.4" r="1.55" fill="currentColor" />
        </svg>
      );
  }
};

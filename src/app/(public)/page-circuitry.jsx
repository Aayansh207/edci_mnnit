import styles from "./page-circuitry.module.css";

// A different terminal for each page, wired into the same static board.
function Terminal({ variant }) {
  switch (variant) {
    case "programs":
      return (
        <>
          <rect x="-28" y="-28" width="56" height="56" rx="5" />
          <rect x="-20" y="-20" width="40" height="40" rx="2" opacity=".55" />
          {[0, 90, 180, 270].map((angle) => (
            <path key={angle} transform={`rotate(${angle})`} d="M-16 28v10m8-10v7m8-7v13m8-13v7m8-7v10" />
          ))}
        </>
      );
    case "events":
      return (
        <>
          <circle r="16" />
          <circle r="28" strokeDasharray="33 11" />
          <circle r="40" strokeDasharray="2 6" />
          <circle cx="28" r="3" fill="currentColor" />
          <circle cy="-28" r="3" fill="currentColor" />
        </>
      );
    case "contact":
      return (
        <>
          <path d="M-12-12a17 17 0 0 0 0 24m24-24a17 17 0 0 1 0 24" />
          <path d="M-20-20a28 28 0 0 0 0 40m40-40a28 28 0 0 1 0 40" />
          <path d="M-28-28a40 40 0 0 0 0 56m56-56a40 40 0 0 1 0 56" opacity=".5" />
        </>
      );
    default:
      return (
        <>
          <path d="M0-32 28-16V16L0 32-28 16V-16Z M0-32-28 0 0 32 28 0Z M-28-16 28 16 M28-16-28 16" />
          <circle r="41" strokeDasharray="1 6" opacity=".55" />
        </>
      );
  }
}

function Pad({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="6" opacity=".48" />
      <circle r="2.4" fill="currentColor" className={styles.glow} />
    </g>
  );
}

export default function PageCircuitry({ variant }) {
  return (
    <div className={styles.board} aria-hidden="true">
      <svg viewBox="0 0 480 510" preserveAspectRatio="xMinYMid slice" className={styles.left}>
        <g className={styles.traces}>
          <path d="M0 65H59L98 104H176L292 220H480 M0 89H54L86 121H165L279 235H438" />
          <path d="M87 0V36L129 78H203L284 159H345 M105 0V27L139 61H219L266 108V0" />
          <path d="M0 173H74L93 192V239 M0 189H63L80 206V231 M0 266H73 M0 282H80L119 321H173L216 278H480" />
          <path d="M113 307V357L65 405H0 M0 421H73L137 357H201L246 312H480" />
          <path d="M144 255H177L201 231 M157 266H185L201 250H352" />
          <path d="M0 486H109L220 375H298L369 304H480 M85 510L199 396H296L323 369H461" />
          <path d="M193 510V444L229 408H279 M209 510V453L237 425H300L363 362" />
          <path strokeDasharray="2 6" d="M32 0V510 M0 382H287 M182 0V510" />
          <path d="M26 382H38M32 376V388 M176 76H188M182 70V82 M292 424H304M298 418V430" />
          <circle cx="201" cy="231" r="3" /><circle cx="345" cy="159" r="3" />
          <circle cx="279" cy="408" r="3" /><circle cx="73" cy="266" r="3" />
        </g>
        <g className={styles.blue}>
          <path d="M0 122H51L91 162H162L249 249H480 M0 458H79L193 344H267" />
          <Pad x={91} y={162} />
          <Pad x={193} y={344} />
        </g>
        <g className={styles.cyan}>
          <path d="M0 241H71 M113 211V186L68 141H0 M155 255H190L232 297H480 M0 392H55L102 345V300" />
          <Pad x={232} y={297} />
          <Pad x={55} y={392} />
          <g transform="translate(113 255)">
            <Terminal variant={variant} />
            <Pad x={0} y={0} />
          </g>
        </g>
      </svg>
      <svg viewBox="0 0 480 510" preserveAspectRatio="xMinYMid slice" className={styles.right}>
        <g className={styles.traces}>
          <path d="M0 31H86L148 93H212L307 188H480 M108 0V27L154 73H228L309 154H454" />
          <path d="M0 119H89L127 157H164L244 237H480 M0 136H78L112 170H153L233 250H461" />
          <path d="M0 177H45L93 225H148L198 275H408 M0 195H39L82 238H138L190 290H480" />
          <path d="M0 316H70L106 280H142 M0 331H80L118 293H149L180 324H467" />
          <path d="M0 411H69L142 338H194L232 376H317L375 318H480 M0 430H76L149 357H188" />
          <path d="M54 510V476L157 373H179L223 417H342 M135 510V445L169 411L187 429V510" />
          <path d="M236 510V465L268 433H360 M261 510V472L283 450H330L405 375" />
          <path strokeDasharray="2 6" d="M45 0V510 M0 371H390 M212 0V510" />
          <circle cx="188" cy="357" r="3" /><circle cx="142" cy="280" r="3" />
          <circle cx="342" cy="417" r="3" /><circle cx="212" cy="93" r="3" />
          <path d="M39 371H51M45 365V377 M206 173H218M212 167V179" />
        </g>
        <g className={styles.blue}>
          <path d="M0 72H54L123 141H175L258 224H480 M0 363H75L134 304H143L182 343H480" />
          <Pad x={123} y={141} />
          <Pad x={75} y={363} />
        </g>
        <g className={styles.cyan}>
          <path d="M185 0V32L275 122H392 M0 263H139L181 305H426 M0 506L104 402H180L210 432V510" />
          <Pad x={139} y={263} />
          <Pad x={104} y={402} />
          <circle cx="104" cy="402" r="17" opacity=".62" />
          <circle cx="104" cy="402" r="31" strokeDasharray="2 4" opacity=".65" />
        </g>
        <g className={styles.gold}>
          <path d="M0 208H30L49 227 M0 386H63L103 346" />
          <Pad x={49} y={227} />
        </g>
      </svg>
    </div>
  );
}

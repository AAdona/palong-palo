/* A gradient stop in the colours of the dark theme. The light theme has its own in style.css. */
const Stop = ({ is, color, ...rest }) => <stop {...rest} style={{ stopColor: `var(--${is}, ${color})` }} />;
// The flight lines and individual feather vanes share one coordinate system.
export function Artwork() {
  return (
    <svg className="artwork" aria-hidden="true" viewBox="0 0 570 170" fill="none">
      <defs>
        <linearGradient id="trail">
          <Stop is="trail" color="#baff36" stopOpacity="0" />
          <Stop is="trail" color="#baff36" offset=".72" />
          <Stop is="trail-tip" color="#d4ff74" offset="1" stopOpacity=".25" />
        </linearGradient>
        <linearGradient id="feather" x2=".5" y2="1">
          <stop stopColor="white" />
          <stop offset=".47" stopColor="#e5ede4" />
          <stop offset=".75" stopColor="#a6b7ab" />
          <stop offset="1" stopColor="#526459" />
        </linearGradient>
        <radialGradient id="cap" cx=".3" cy=".22" r=".85">
          <stop stopColor="#fff" />
          <stop offset=".48" stopColor="#e8ece3" />
          <stop offset=".84" stopColor="#9daa9f" />
          <stop offset="1" stopColor="#62756c" />
        </radialGradient>
        <linearGradient id="tape" x2=".08" y2="1">
          <Stop is="tape" color="#80b62b" />
          <Stop is="tape-shine" color="#e6ff83" offset=".35" />
          <Stop is="tape" color="#b6f62a" offset=".66" />
          <Stop is="tape-edge" color="#567121" offset="1" />
        </linearGradient>
        <pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse">
          <circle r="1.25" cx="2" cy="2" style={{ fill: 'var(--dots, #aadd5a)' }} />
        </pattern>
        <radialGradient id="fade">
          <stop stopColor="white" />
          <stop offset="1" />
        </radialGradient>
        <mask id="halftone">
          <ellipse fill="url(#fade)" cx="375" cy="88" rx="191" ry="88" />
        </mask>
      </defs>
      <path fill="url(#dots)" mask="url(#halftone)" opacity=".46" d="M0 0h570v170H0z" />
      <g transform="translate(0 9) rotate(-13 305 90)" fill="url(#trail)">
        {[
          [42, 65, 380, 3],
          [110, 72, 250, 1],
          [15, 90, 400, 5],
          [60, 103, 340, 2],
          [156, 111, 300, 9],
          [161, 125, 324, 2],
          [241, 134, 210, 4],
          [225, 51, 193, 2],
          [312, 40, 187, 4],
          [354, 118, 185, 1],
        ].map(([x, y, w, h]) => (
          <path key={y} d={`M${x} ${y}l${w} -${h} -12 ${h * 1.3}z`} />
        ))}
      </g>
      <g transform="translate(340 122) rotate(-25) scale(.94)">
        <g fill="url(#feather)" stroke="#71837b" strokeWidth=".7">
          {[-1, -0.76, -0.45, -0.15, 0.15, 0.45, 0.76, 1].map((v, i) => (
            <g
              key={v}
              transform={`translate(0 ${v * 17}) rotate(${v * 14}) scale(${1 + 0.055 * Math.abs(v)} 1)`}
            >
              <path d="M2 -1.8 47 -2Q63 -10 92 -11L133 -7Q141 0 133 7L97 10Q74 11 47 2L2 1.8Z" />
              <path d="M45 -2 133 0 45 2" fill="#fcfff8" stroke="none" />
              <path d="M48 2 130 .5" stroke="#677b70" />
              {Array.from({ length: 14 }, (_, j) => (
                <path
                  key={j}
                  transform={`translate(${59 + j * 5} 0)`}
                  d="M0 -1 8 -7M0 1 8 7"
                  opacity=".25"
                  stroke="white"
                />
              ))}
            </g>
          ))}
        </g>
        <path d="M32 -25Q41 0 32 25M42 -28Q51 0 42 28" stroke="#607267" strokeWidth="5" />
        <path d="M31 -25Q40 0 31 25M41 -28Q50 0 41 28" stroke="url(#feather)" strokeWidth="3.5" />
        <path fill="url(#cap)" d="M5 -19H-10A19 19 0 0 0-10 19H5Q12 0 5 -19" />
        <path fill="#12251b" d="M-2 -19H10Q17 0 10 19H-2Q5 0 -2 -19" />
        <path fill="url(#tape)" d="M0 -19H8Q15 0 8 19H0Q7 0 0 -19" />
      </g>
    </svg>
  );
}

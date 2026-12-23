/** Two sets of three printed stripes that cross as skate tracks do, with a puck. Decorative. */
export function HeaderArtwork() {
  return (
    <svg className="artwork" viewBox="440 0 560 400" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <g className="track red">
        <path d="M600-20V150A200 200 0 0 0 800 350H1020" />
        <path d="M634-20V150A166 166 0 0 0 800 316H1020" />
        <path d="M668-20V150A132 132 0 0 0 800 282H1020" />
      </g>
      <g className="track">
        <path className="teal" d="M1020 95H640A170 170 0 0 0 470 265V420" />
        <path className="aqua" d="M1020 129H640A136 136 0 0 0 504 265V420" />
        <path className="teal" d="M1020 163H640A102 102 0 0 0 538 265V420" />
      </g>
      <path className="puck" d="M773 262a82 34 0 0 1 164 0v34a82 34 0 0 1-164 0z" />
      <ellipse className="puck-top" cx="855" cy="262" rx="70" ry="26" />
    </svg>
  );
}

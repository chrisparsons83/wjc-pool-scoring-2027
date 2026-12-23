/** Whether the viewer hasn't asked for less motion. */
export const allowsMotion = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

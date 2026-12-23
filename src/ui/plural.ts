/** The noun that goes with `count`, for one whose plural just takes an "s". */
export const plural = (count: number, noun: string) => (count === 1 ? noun : `${noun}s`);

const Icon = ({ children }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
const of = d => <Icon><path d={d} /></Icon>;

export const Pencil = of('M4 20l1-4.500L16 4.500 19.500 8 8.500 19ZM13.500 7l3.500 3.500');
export const Undo = of('M9 6 4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3');
export const Hint = of('M9 18h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0c-.7.6-1 1.3-1 2.2V18h-5v-1.300c0-.9-.3-1.600-1-2.200Z');
export const Above = of('M4 4h16v16H4ZM4 12h16M12 4v16');
export const Turn = of('M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5');
export const Draw = of('M12 4v16M8 20h8M5 7h14M5 7l-2.500 6.500a2.800 2.800 0 0 0 5 0ZM19 7l-2.500 6.500a2.800 2.800 0 0 0 5 0Z');
export const Quit = of('M6 21V4M6 5h11l-2.500 3.500L17 12H6');
export const Plus = of('M12 5v14M5 12h14');
export const Halt = <Icon><path className="stop" d="M9 5v14M15 5v14" /><path className="go" d="m8 5 11 7-11 7Z" /></Icon>;
export const Speaker = <Icon><path d="M4 9.5v5h3.500L12 19V5L7.500 9.500Z" /><path className="wave" d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /><path className="cross" d="m15.500 9.500 5 5m0-5-5 5" /></Icon>;
export const Note = of('M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 9 18ZM19 16a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 19 16Z');
export const Globe = <Icon><circle cx="12" cy="12" r="8.500" /><path d="M3.500 12h17M12 3.500c3.200 3 3.200 14 0 17M12 3.500c-3.200 3-3.200 14 0 17" /></Icon>;

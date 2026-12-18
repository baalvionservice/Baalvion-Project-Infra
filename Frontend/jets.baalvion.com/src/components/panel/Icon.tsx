// Small outline icons for the dashboard sidebars. Decorative: the text label always carries the meaning.
const P: Record<string, string> = {
  overview: "M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z",
  requests: "M3 11l18-8-6 18-3-7-9-3z M12 14l9-11",
  members: "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19 M10 11a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z M20 19v-1.3a3.3 3.3 0 0 0-2.5-3.2 M15.5 4.8a3.2 3.2 0 0 1 0 6",
  payments: "M3 6.5h18v11H3z M3 10.5h18 M7 15h3",
  legs: "M4 8h14l-3-3 M20 16H6l3 3",
  operators: "M4 20V8l8-4 8 4v12 M9 20v-5h6v5 M8 10.5h.01 M12 10.5h.01 M16 10.5h.01",
  enquiries: "M3 6.5h18v11H3z M3.5 7l8.5 6.5L20.5 7",
  activity: "M12 7v5l3 2 M21 12a9 9 0 1 1-3-6.7 M21 4v4h-4",
  team: "M12 3l7 3v5.5c0 4.2-2.8 7.6-7 9-4.2-1.4-7-4.8-7-9V6z M9 12l2 2 4-4",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20a7.5 7.5 0 0 1 15 0",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5 M12 16.5h.01",
  site: "M14 4h6v6 M20 4l-9 9 M18 14v5H5V6h5",
  logout: "M10 4H5v16h5 M15 8l4 4-4 4 M19 12H9",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 5l-7 7 7 7",
  plane: "M2.5 13.5l8-2L7 4h2.5l6 6.5 4.5-1.3c1-.3 1.8.9 1 1.6l-4.2 3.3-1.3 5.7h-2L11 15l-8.5-1.5z",
  chat: "M4 5h16v11H9l-5 4z",
  file: "M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6M9 16h6",
  plus: "M12 5v14M5 12h14",
};
export type IconName = keyof typeof P;
export default function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {P[name].split(" M").map((d, i) => <path key={i} d={(i ? "M" : "") + d} />)}</svg>);
}

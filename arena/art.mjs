// Consistent strokes and sizes across the arena. Icon names are internal constants.
const paths = {
  arena: 'M3 3v16a2 2 0 0 0 2 2h16M7 14l5-5 3 3 6-7M16 5h5v5',
  duels: 'M3 3l4 .5L19 16l-3 3L3.5 7zM14 21l7-7M18 18l3 3M14.5 8l4.5-4.5L22 3l-.5 4-4 4M4 15l5 5M3 21l3.5-3.5M6 17l3-3',
  ranks: 'M6.5 3h11v6a5.5 5.5 0 0 1-11 0zM6.5 5H2c0 5 2 7 5.5 7M17.5 5H22c0 5-2 7-5.5 7M12 15v4M8 21h8M10 19h4',
  pool: 'M4 10v11h16V10M2 6.7h20V11H2zM12 7v14m0-14C11 4 9 2 7 2a2.4 2.4 0 0 0 0 4.8H12Zm0 0c1-3 3-5 5-5a2.4 2.4 0 0 1 0 4.8H12Z',
  community: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m10-14a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M17 4a3.5 3.5 0 0 1 0 7m4 10v-2a4 4 0 0 0-3-4',
  me: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 6.5 0 0 1 16 0',
  more: 'M4 12h.1M12 12h.1M20 12h.1',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  go: 'M12 4v16m-7-7 7 7 7-7',
  up: 'M5 19 19 5M6 5h13v13',
  fall: 'M5 5l14 14M6 19h13V6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9.3 9a2.8 2.8 0 1 1 4.4 2.2Q12 12.2 12 14m0 3v.1',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  flash: 'M14 2 4 14h7l-1 8 10-12h-7l1-8Z',
  pass: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4ZM15 5v3m0 3v2m0 3v3',
  quests: 'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zm-1 11 3 3 5-6',
  insights: 'M3 20V10h4v10zm7 0V4h4v16zm7 0v-7h4v7z',
  invite: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2c0-5.5 12-5.5 12 0v2m1-12h7m-3.5-3.5v7',
  token: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6l1.8 4.2L18 12l-4.2 1.8L12 18l-1.8-4.2L6 12l4.2-1.8Z',
  activity: 'M2 12h5l3-8 4 16 3-8h5',
  spark: 'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.6 1.6M18.4 18.4 20 20M4 20l1.6-1.6M18.4 5.6 20 4',
  moon: 'M21 14a9 9 0 0 1-11-11 9.1 9.1 0 1 0 11 11Z',
  bell: 'M5.5 10a6.5 6.5 0 1 1 13 0c0 5 2 5 2 7h-17c0-2 2-2 2-7ZM10 20q2 2 4 0',
  close: 'M6 6l12 12M6 18 18 6',
  check: 'M4 12l5 5L20 6',
  practice: 'M6 3h12M9 3v7l-6 9q-1 2 2 2h14q3 0 2-2l-6-9V3M7 14h10'
};
export function icon(key) {
  return `<svg class="icon i-${key}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
}

const marks = {
  SOL: '<path fill="#42efbd" d="M6 5H30L26 10H2Z"/><path fill="#7a9bf8" d="M2 13.5H26L30 18.5H6Z"/><path fill="#be5dff" d="M6 22H30L26 27H2Z"/>',
  BTC: '<path fill="currentColor" transform="rotate(14 16 16)" fill-rule="evenodd" d="M10 6.5h2.8V3H15v3.5h2V3h2.2v3.8C23 7 25 8.9 25 11.7q0 3-2.9 4.1 3.9 1 3.7 4.6-.2 5-6.6 5.4V29H17v-3.1h-2V29h-2.2v-3.1H7.5v-3H10V9.5H7.5v-3Zm4.1 2.9v5h2.2q4.2 0 4.2-2.6 0-2.4-4.3-2.4Zm0 8v5.5h2.7q4.4 0 4.4-2.8 0-2.7-4.6-2.7Z"/>',
  ETH: '<path fill="#fff" d="M16 1 7 16l9 5.3L25 16ZM7 18l9 13 9-13-9 5.3Z"/><path fill="#bacaff" d="M16 1v20.3L25 16ZM16 23.3V31l9-13Z"/><path fill="#4355ae" opacity=".46" d="m7 16 9-4 9 4-9 5.3Z"/>'
};
export const coin=s=>`<span class="coin ${s}" aria-hidden="true"><svg viewBox="0 0 32 32">${marks[s]}</svg></span>`;

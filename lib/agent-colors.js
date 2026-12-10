/**
 * agent-colors: every sub-agent has a colour of its own, taken from a pastel rainbow by its number.
 *
 * ```js
 * agentColor(3);                        // '#d6c97a' (agent-3)
 * colorAgents('see agent-3 now', '');   // 'see \x1b[38;2;...magent-3\x1b[0m now'
 * ```
 *
 *   number  n     the agent number (agent-N), 1 and up
 *   string  text  text that may mention agent-N
 *   string  sgr   the colour in force where text starts, put back after each name ('')
 *
 *   returns  agentColor: '#rrggbb'; colorAgents: text with every whole-word agent-N in its colour
 */
import { fgSgr } from './ansi.js';
import { sgrAfter } from './tui/rewrap.js';

/* the rainbow in eight steps: red, orange, yellow, green, teal, blue, violet, pink; about 55% saturation, 66% light */
const HUES = [0, 28, 52, 125, 170, 205, 260, 310];

/** '#rrggbb' of an HSL colour (h degrees, s and l 0..1) */
function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `#${[f(0), f(8), f(4)].map(x => x.toString(16).padStart(2, '0')).join('')}`;
}

export const agentColor = n => hsl(HUES[(Math.max(1, Math.floor(+n) || 1) - 1) % HUES.length], 0.55, 0.66);

/** the text colour that reads on an agent's colour used as a background */
export const AGENT_INK = '#000000';

/* a name starts after a non-word character, or right after an escape sequence (markdown paints the word's line first) */
export const AGENT_NAME = /(?<=^|[^\w-]|\x1b\[[\d;]*m)agent-(\d+)(?!\w)/g;

export function colorAgents(text, sgr = '') {
  if(!text.includes('agent-')) return text;

  return text.replace(AGENT_NAME, (m, n, at) => `${fgSgr(agentColor(n))}${m}\x1b[0m${sgrAfter(text.slice(0, at), sgr)}`);
}

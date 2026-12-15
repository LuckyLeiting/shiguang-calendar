import { html } from 'lit';

export function eventIcon(item) {
  if (!item.isFestival || item.title !== '冬至') return item.emoji;
  return html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="1.12em" height="1.12em" style="vertical-align:-.16em" aria-hidden="true">
    <path d="M15 9C11 6 18 5 15 2M25 9C21 6 28 5 25 2" stroke="#b77457" stroke-opacity=".5" stroke-width="3.6" stroke-linecap="round" fill="none"/>
    <path d="M15 9C11 6 18 5 15 2M25 9C21 6 28 5 25 2" stroke="#fff7df" stroke-width="2.2" stroke-linecap="round" fill="none"/>
    <rect x="12" y="33" width="16" height="5" rx="2" fill="#a32633"/>
    <path d="M1 19Q4 36 20 36T39 19Z" fill="#c32c36"/>
    <path d="M2 20Q6 34 20 34Q31 34 36 21Z" fill="#fa5141"/>
    <ellipse cx="20" cy="19" rx="18" ry="7.5" fill="#ffba65" stroke="#ae3230" stroke-width="2"/>
    <g fill="#fffdf3" stroke="#dfa071" stroke-width="1.2">
      <circle cx="12" cy="16" r="6.2"/><circle cx="28" cy="16" r="6.2"/><circle cx="20" cy="20" r="6.6"/>
    </g>
    <path d="M2 19C3 29 37 29 38 19" fill="none" stroke="#ffdf93" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M9 28L12 30" stroke="#ffab8c" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

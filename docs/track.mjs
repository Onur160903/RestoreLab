// SVG coordinates preserve the aspect ratio of the ZIP's checkpoint positions.
// Incomplete backups borrow the reference geometry only for the dashed guide.
export function drawTrack(plan, reference) {
  const absent = !plan.roads.length;
  const roads = absent ? reference.roads : plan.roads;
  const vertices = Object.fromEntries(plan.points.map(p => [p.id, p]));
  const maxX = Math.max(...plan.points.map(p => p.x));
  const maxY = Math.max(...plan.points.map(p => p.y));
  const scale = Math.min(256 / maxX, 191 / maxY);
  const x = p => 220 + (p.x - maxX / 2) * scale;
  const y = p => 138 - (p.y - maxY / 2) * scale;
  const route = roads.map(({from, to, surface}) => {
    const start = vertices[from], end = vertices[to];
    const path = `M${x(start)} ${y(start)}L${x(end)} ${y(end)}`;
    const mx = (x(start) + x(end)) / 2, my = (y(start) + y(end)) / 2;
    return absent
      ? `<path class="gap" d="${path}"/><g transform="translate(${mx} ${my})">
          <circle r="13" class="cut"/><path class="cross" d="M-5-5 5 5M5-5-5 5"/></g>`
      : `<path class="road" d="${path}"/><path class="${surface}" d="${path}"/>`;
  }).join('');
  const points = plan.points.map(p => {
    const offset = p.id === 'A' ? -1 : 1;
    const edge = offset < 0 ? 'end' : 'start';
    return `<g transform="translate(${x(p)} ${y(p)})">
      <circle r="13" class="node"/><circle r="5" class="pin"/>
      <path d="M${offset * 15} 0 h${offset * 15}" class="leader"/>
      <text x="${offset * 35}" y="-3" text-anchor="${edge}" class="point">${p.id}</text>
      <text x="${offset * 35}" y="17" text-anchor="${edge}">${p.x} | ${p.y} m</text>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 440 270" aria-hidden="true">
    <g class="scale-bar"><path d="M14 37v6h${50 * scale}v-6"/><text x="14" y="31">50 m</text></g>
    ${route}${points}
  </svg>`;
}

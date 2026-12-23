import { useTranslation } from 'react-i18next';
import { deviceOf, type Site } from '../../core/model';
import { profileOf } from '../../core/profiles';
import { ICON_PATHS } from '../Icon';
import { zoneColor } from '../ZoneTag';
import { INTERNET, layoutFigure, PORT_CHARACTER, type Box } from './figure-layout';

/** Space for the diagram on the first page in CSS pixels. */
const PAPER = { width: 1010, height: 380 };

/** The network diagram as a plain drawing. It stays sharp in the PDF at any size. */
export function NetworkFigure({ site }: { site: Site }) {
  const { t } = useTranslation();
  const { boxes, cables, area } = layoutFigure(site, PAPER);
  // Small networks are not blown up, large ones are made to fit.
  const maxWidth = Math.round(area.width * 1.15);
  return (
    <svg
      className="figure"
      role="img"
      aria-label={t('document.diagramLabel')}
      viewBox={`${area.x} ${area.y} ${area.width} ${area.height}`}
      style={{ maxWidth }}
    >
      {cables.map(({ type, path }, index) => (
        <path key={index} className={`figure-cable figure-${type}`} d={path} />
      ))}
      {cables.flatMap(({ labels }, index) =>
        labels.map(({ text, x, y, align }) => {
          const width = text.length * PORT_CHARACTER + 8;
          const left = { start: x - 4, middle: x - width / 2, end: x - width + 4 }[align];
          return (
            <g key={`${index} ${text} ${x} ${y}`}>
              <rect className="figure-label" x={left} y={y - 9} width={width} height={18} />
              <text className="figure-port" x={x} y={y + 4} textAnchor={align}>
                {text}
              </text>
            </g>
          );
        }),
      )}
      {boxes.map((box) =>
        box.id === INTERNET ? (
          <g key={box.id} className="figure-internet">
            <rect x={box.x} y={box.y} width={box.width} height={box.height} rx={box.height / 2} />
            <text x={box.x + box.width / 2} y={box.y + box.height / 2 + 5} textAnchor="middle">
              {t('diagram.internet')}
            </text>
          </g>
        ) : (
          <DeviceBox key={box.id} site={site} box={box} />
        ),
      )}
    </svg>
  );
}

function DeviceBox({ site, box }: { site: Site; box: Box }) {
  return (
    <g transform={`translate(${box.x} ${box.y})`}>
      <rect className="figure-box" width={box.width} height={box.height} rx={10} />
      <rect className="figure-icon-ground" x={12} y={12} width={32} height={32} rx={8} />
      <path
        className="figure-icon"
        transform="translate(18 18) scale(0.8333)"
        d={ICON_PATHS[profileOf(deviceOf(site, box.id)).kind]}
      />
      <text className="figure-name" x={54} y={26}>
        {box.title}
      </text>
      {box.lines.map((line, index) => (
        <text key={index} className={index === 0 ? 'figure-model' : 'figure-port'} x={54} y={43 + index * 16}>
          {line}
        </text>
      ))}
      {box.chips.map(({ zoneId, text, x, y, width }) => (
        <g key={zoneId} className={`figure-chip ${zoneColor(site, zoneId)}`}>
          <rect x={x} y={y} width={width} height={20} rx={10} />
          <text x={x + width / 2} y={y + 14} textAnchor="middle">
            {text}
          </text>
        </g>
      ))}
    </g>
  );
}

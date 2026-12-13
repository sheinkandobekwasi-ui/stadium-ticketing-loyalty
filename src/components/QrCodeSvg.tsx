import React, { useMemo } from 'react';
import { generateQrMatrix } from '../utils/qrCodeGenerator';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
  title?: string;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 128,
  className = '',
  title = 'Scannable Ticket QR Code',
}) => {
  const { matrix, pathData, totalModules } = useMemo(() => {
    const m = generateQrMatrix(value);
    const quietZone = 4;
    const total = m.length + quietZone * 2;
    let d = '';
    for (let r = 0; r < m.length; r++) {
      for (let c = 0; c < m.length; c++) {
        if (m[r][c]) {
          d += `M${c + quietZone},${r + quietZone}h1v1h-1z`;
        }
      }
    }
    return { matrix: m, pathData: d, totalModules: total };
  }, [value]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${totalModules} ${totalModules}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title}
      data-qr-modules={matrix.length}
      className={`bg-white rounded-xl ${className}`}
    >
      <title>{title}</title>
      <rect width={totalModules} height={totalModules} fill="#FFFFFF" />
      <path d={pathData} fill="#0F172A" />
    </svg>
  );
};

/**
 * Draw a scannable QR code directly onto a 2D Canvas context (used for PNG ticket export).
 */
export function drawQrCodeToCanvas(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  sizePx: number
): void {
  const matrix = generateQrMatrix(value);
  const quietZone = 4;
  const totalModules = matrix.length + quietZone * 2;
  const modulePx = sizePx / totalModules;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, sizePx, sizePx);

  ctx.fillStyle = '#0F172A';
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(
          x + (c + quietZone) * modulePx,
          y + (r + quietZone) * modulePx,
          Math.ceil(modulePx),
          Math.ceil(modulePx)
        );
      }
    }
  }
}

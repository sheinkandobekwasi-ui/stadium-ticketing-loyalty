import { drawQrCodeToCanvas } from '../components/QrCodeSvg';
import type {
  ClubRecord,
  MatchRecord,
  SeatRecord,
  SupporterUser,
  TicketRecord,
} from '../types/ticketing';
import { formatDateTime, formatGHS } from './formatters';
import { buildTicketQrPayload } from './qrCodeGenerator';

function loadImageSafe(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export interface TicketPassContextData {
  ticket: TicketRecord;
  match?: MatchRecord;
  seat?: SeatRecord;
  supportedClub?: ClubRecord;
  homeClub?: ClubRecord;
  awayClub?: ClubRecord;
  buyer?: SupporterUser;
}

/**
 * Render an issued fan ticket pass (including club crests and scannable QR code)
 * onto an offscreen canvas and trigger a local PNG download.
 */
export async function downloadTicketPassPng(
  data: TicketPassContextData
): Promise<void> {
  const { ticket, match, seat, supportedClub, homeClub, awayClub, buyer } = data;

  const width = 1040;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas for ticket export.');
  }

  // Outer card background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  // Top dark stadium header
  ctx.save();
  drawRoundedRect(ctx, 20, 20, width - 40, 148, 28);
  ctx.clip();
  const grad = ctx.createLinearGradient(20, 20, width - 20, 168);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(1, '#064E3B');
  ctx.fillStyle = grad;
  ctx.fillRect(20, 20, width - 40, 148);
  ctx.restore();

  // Load club crests
  const [homeImg, awayImg] = await Promise.all([
    loadImageSafe(homeClub?.crestAsset || supportedClub?.crestAsset),
    loadImageSafe(awayClub?.crestAsset),
  ]);

  if (homeImg) {
    drawRoundedRect(ctx, 48, 48, 64, 64, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(homeImg, 54, 54, 52, 52);
  }
  if (awayImg) {
    drawRoundedRect(ctx, 124, 48, 64, 64, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(awayImg, 130, 54, 52, 52);
  }

  const textStartX = homeImg ? (awayImg ? 208 : 132) : 48;
  ctx.fillStyle = '#6EE7B7';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('OFFICIAL IDENTITY-BOUND STADIUM PASS • GHANA', textStartX, 62);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px sans-serif';
  const fixtureTitle =
    homeClub && awayClub
      ? `${homeClub.clubName} vs ${awayClub.clubName}`
      : supportedClub?.clubName || 'Stadium Matchday Fixture';
  ctx.fillText(fixtureTitle, textStartX, 96);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '15px sans-serif';
  const venueLine = match
    ? `${match.venue}  •  ${formatDateTime(match.matchDate)}  •  ${formatGHS(match.basePriceGHS)}`
    : `Match ${ticket.matchId}`;
  ctx.fillText(venueLine, textStartX, 126);

  // Ticket status pill top right
  const statusLabel = ticket.status.toUpperCase();
  ctx.fillStyle =
    ticket.status === 'flagged'
      ? '#DC2626'
      : ticket.status === 'used'
        ? '#059669'
        : '#0EA5E9';
  drawRoundedRect(ctx, width - 170, 50, 122, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(statusLabel, width - 109, 72);
  ctx.textAlign = 'left';

  // Perforated vertical divider before QR zone
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(695, 190);
  ctx.lineTo(695, height - 45);
  ctx.stroke();
  ctx.restore();

  // Left body details
  const drawField = (label: string, val: string, x: number, y: number, mono = false) => {
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = '#0F172A';
    ctx.font = mono ? 'bold 16px monospace' : 'bold 17px sans-serif';
    ctx.fillText(val, x, y + 22);
  };

  drawField('Occupant Name', ticket.occupantName, 48, 210);
  drawField(
    ticket.occupantType === 'dependent' ? 'Dependent / Minor ID' : 'Ghana Card ID',
    ticket.occupantGhanaCard,
    370,
    210,
    true
  );

  drawField(
    'Occupant Type',
    ticket.occupantType === 'dependent' ? 'Dependent Minor (<15)' : 'Verified Adult',
    48,
    285
  );
  drawField('Contact Phone', ticket.occupantPhone, 370, 285);

  drawField(
    'Buyer / Guardian',
    buyer?.fullName || ticket.occupantName,
    48,
    360
  );
  drawField(
    'Designated Fandom Stand',
    `${seat?.standName || supportedClub?.designatedStand || 'Assigned Stand'} (${supportedClub?.shortCode || ticket.supportedClubId})`,
    370,
    360
  );

  // Highlighted Seat & Ticket ID bar
  drawRoundedRect(ctx, 48, 424, 610, 86, 16);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.strokeStyle = '#A7F3D0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawField('Seat Assignment', ticket.seatId, 70, 454, true);
  drawField('Ticket ID', ticket.ticketId, 280, 454, true);
  drawField('Transaction', ticket.transactionId, 470, 454, true);

  // Right QR Panel
  const qrPayload = buildTicketQrPayload(ticket);
  drawQrCodeToCanvas(ctx, qrPayload, 740, 200, 240);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(ticket.ticketId, 860, 466);

  ctx.fillStyle = '#64748B';
  ctx.font = '12px sans-serif';
  ctx.fillText('Scan at stadium turnstile gate', 860, 490);
  ctx.fillText(ticket.qrSignature, 860, 510);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `stadium-ticket-${ticket.ticketId}.png`;
  link.click();
}

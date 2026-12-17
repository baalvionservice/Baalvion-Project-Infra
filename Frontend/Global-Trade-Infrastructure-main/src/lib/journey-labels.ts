/** Plain words for the journey screens. Kept apart from the components so they can be tested. */
import type { StepState } from '@/services/journey-service';

export const STATE_LABEL: Record<StepState, string> = {
  done: 'Done',
  in_progress: 'In progress',
  waiting: 'Waiting',
  blocked: 'Needs attention',
  not_started: 'Not started',
  not_applicable: 'Not needed',
};

const WORDS: Record<string, string> = {
  freight_forwarder: 'Freight forwarder',
  customs_broker: 'Customs broker',
  trade_agent: 'Trade agent',
};

export function roleLabel(role: string | null | undefined): string {
  if (!role) return 'Not set';
  return WORDS[role] ?? role.charAt(0).toUpperCase() + role.slice(1).replace(/_/g, ' ');
}

export function statusLabel(status: string | null | undefined): string {
  if (!status) return '';
  const s = status.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Where a party goes to do the work of a step. Only offered when it is that party's turn. */
export const STEP_ACTION: Record<string, { label: string; href: string }> = {
  documents: { label: 'Add documents', href: '#order-documents' },
  transport_booking: { label: 'Book transport', href: '#order-transport' },
  customs: { label: 'Open customs', href: '/customs' },
  in_transit: { label: 'Track the shipment', href: '/shipments' },
  delivery_payment: { label: 'See payments', href: '/payments' },
};

export function routeLabel(origin: string | null | undefined, destination: string | null | undefined): string {
  if (origin && destination) return `${origin} to ${destination}`;
  return origin || destination || 'Route not set';
}

export const DOCUMENT_LABEL: Record<string, string> = {
  commercial_invoice: 'Commercial invoice',
  proforma_invoice: 'Proforma invoice',
  packing_list: 'Packing list',
  bill_of_lading: 'Bill of lading',
  booking_confirmation: 'Booking confirmation',
  delivery_order: 'Delivery order',
  certificate_of_origin: 'Certificate of origin',
  letter_of_credit: 'Letter of credit',
  insurance_certificate: 'Insurance certificate',
  customs_declaration: 'Customs declaration',
  inspection_report: 'Inspection report',
  quality_certificate: 'Quality certificate',
  phytosanitary_certificate: 'Plant health (phytosanitary) certificate',
};

/** Document types that show the quality of the goods. They are asked for as proof, not as a required step. */
export const QUALITY_DOCUMENT_TYPES = ['inspection_report', 'quality_certificate', 'phytosanitary_certificate'];

export function documentLabel(type: string | null | undefined): string {
  if (!type) return 'Document';
  return DOCUMENT_LABEL[type] ?? statusLabel(type);
}

/** What a document's status means for the person looking at it. */
export function documentStatusText(status: string, mine: boolean, hasFile: boolean): string {
  switch (status) {
    case 'draft': return hasFile ? 'Being checked' : mine ? 'No file yet. Upload it.' : 'No file yet';
    case 'scanning': return 'Being checked for viruses';
    case 'available': return mine ? 'Sent. Waiting for the other side to review it.' : 'Ready for your review';
    case 'verified': return 'Accepted';
    case 'rejected': return 'Sent back';
    case 'quarantined': return 'Failed the virus check and was blocked';
    case 'expired': return 'Expired';
    default: return statusLabel(status);
  }
}

export function fileSizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const TRANSPORT_SERVICE_LABEL: Record<string, string> = {
  truck_pickup: 'A truck to collect the goods',
  container_booking: 'A container',
  truck_and_container: 'A truck and a container',
};

export const CONTAINER_LABEL: Record<string, string> = {
  '20GP': '20 ft standard',
  '40GP': '40 ft standard',
  '40HC': '40 ft high cube',
  '20RF': '20 ft refrigerated',
  '40RF': '40 ft refrigerated',
};

export const TRUCK_LABEL: Record<string, string> = {
  open_body: 'Open body',
  closed_body: 'Closed body',
  flatbed: 'Flatbed',
  refrigerated: 'Refrigerated',
  tipper: 'Tipper',
  trailer: 'Trailer',
};

export const CUSTOMS_SIDE_LABEL: Record<string, string> = {
  export: 'Export clearance',
  import: 'Import clearance',
  both: 'Export and import clearance',
};

export function transportSummary(r: { service: string; containerType: string | null; containerCount: number | null; truckType: string | null; customsSide?: string | null; customsCountry?: string | null }): string {
  if (r.service === 'customs_clearance') return `${CUSTOMS_SIDE_LABEL[r.customsSide || ''] || 'Customs clearance'}${r.customsCountry ? ` in ${r.customsCountry}` : ''}`;
  const parts: string[] = [];
  if (r.service !== 'container_booking') parts.push(`Truck${r.truckType ? `, ${(TRUCK_LABEL[r.truckType] || r.truckType).toLowerCase()}` : ''}`);
  if (r.service !== 'truck_pickup' && r.containerType) parts.push(`${r.containerCount ?? 1} × ${CONTAINER_LABEL[r.containerType] || r.containerType}`);
  return parts.join(' + ');
}

export function moneyText(price: string | null, currency: string | null): string {
  if (!price) return 'No price';
  const n = Number(price);
  return `${currency ?? ''} ${Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : price}`.trim();
}

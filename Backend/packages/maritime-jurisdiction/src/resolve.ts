import {
  CONVENTIONS,
  conventionsFor,
  ratificationStatus,
  RATIFICATIONS_VERIFIED_ON,
} from './conventions';
import { COUNTRY_NAMES } from './countries';
import type {
  ApplicableInstrument,
  CandidateForum,
  LimitationPeriod,
  ResolveInput,
  ResolveResult,
} from './types';

const DISCLAIMER =
  'Automated triage of the instruments and forums that may govern this incident. ' +
  'It is not legal advice, it does not create a lawyer-client relationship, and the ' +
  'limitation periods shown are treaty defaults that national law frequently modifies. ' +
  'A qualified maritime lawyer must confirm every point before anything is relied on.';

const up = (c?: string) => (c ? c.toUpperCase() : undefined);

function addMonths(iso: string, months: number): string | undefined {
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00Z' : ''));
  if (Number.isNaN(d.getTime())) return undefined;
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // Rolling 31 Aug forward by six months must not silently become 3 March.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/**
 * Athens applies on any of three independent connecting factors (Article 2),
 * not on the flag alone — which is the mistake that loses a passenger claim
 * against a Panamanian-flagged ship departing Barcelona.
 */
function athensApplies(input: ResolveInput): { applies: boolean; why: string } {
  const flag = up(input.vessel.flagCountry);
  const dep = up(input.incident.departureCountry);
  const dest = up(input.incident.destinationCountry);
  const contract = up(input.incident.contractForum);

  const hits: string[] = [];
  if (flag && ratificationStatus('ATHENS_2002', flag) === 'party') {
    hits.push(`the ship flies the flag of a State Party (${flag})`);
  }
  if (dep && ratificationStatus('ATHENS_2002', dep) === 'party') {
    hits.push(`the voyage departed a State Party (${dep})`);
  }
  if (dest && ratificationStatus('ATHENS_2002', dest) === 'party') {
    hits.push(`the destination is in a State Party (${dest})`);
  }
  if (contract && ratificationStatus('ATHENS_2002', contract) === 'party') {
    hits.push(`the contract of carriage was made in a State Party (${contract})`);
  }
  return hits.length
    ? { applies: true, why: `Article 2 is satisfied because ${hits.join('; ')}` }
    : { applies: false, why: 'no Article 2 connecting factor to a State Party was established' };
}

/**
 * The Jones Act reaches a foreign seafarer only through the Lauritzen v.
 * Larsen contacts. This counts them rather than deciding — the weighing is a
 * judgment a court makes, and pretending otherwise would be the whole point of
 * the tool going wrong.
 */
function jonesActContacts(input: ResolveInput): { contacts: string[]; against: string[] } {
  const contacts: string[] = [];
  const against: string[] = [];
  const flag = up(input.vessel.flagCountry);
  const nat = up(input.incident.claimantNationality);
  const dom = up(input.incident.operatorDomicile);
  const loc = up(input.incident.locationCountry);

  if (flag === 'US') contacts.push('the vessel flies the United States flag');
  else if (flag) against.push(`the vessel flies the flag of ${flag}, not the United States`);

  if (nat === 'US') contacts.push('the claimant is a United States national or resident');
  if (dom === 'US') contacts.push('the shipowner or operator has its base of operations in the United States');
  if (loc === 'US') contacts.push('the incident occurred in United States waters');
  if (up(input.incident.contractForum) === 'US') contacts.push('the employment contract points to the United States');

  return { contacts, against };
}

export function resolve(input: ResolveInput, evaluatedOn = new Date()): ResolveResult {
  const flag = up(input.vessel.flagCountry);
  const { type, claimantRole } = input.incident;

  const instruments: ApplicableInstrument[] = [];
  const forums: CandidateForum[] = [];
  const limitations: LimitationPeriod[] = [];
  const unresolved: string[] = [];
  const cautions: string[] = [];

  if (!flag) {
    unresolved.push(
      'Flag state is unknown. It determines which conventions bind the ship and which law governs ' +
      'shipboard matters, so almost every conclusion below is provisional without it.',
    );
  }
  if (!input.incident.incidentDate) {
    unresolved.push('Incident date is unknown, so no limitation deadline could be calculated.');
  }

  // ---- instruments -------------------------------------------------------
  for (const convention of conventionsFor(type)) {
    const status = ratificationStatus(convention.id, flag);

    if (convention.id === 'ATHENS_2002') {
      const { applies, why } = athensApplies(input);
      if (!applies) {
        cautions.push(
          `The Athens Convention was not applied: ${why}. If the carriage touched the EU, ` +
          'Regulation 392/2009 may still apply it regardless of flag — check that separately.',
        );
        continue;
      }
      instruments.push({
        id: convention.id,
        name: convention.name,
        article: 'Article 2',
        basis: why,
        flagStateStatus: status,
        inForce: convention.inForce,
        notes: convention.notes,
      });
      continue;
    }

    if (convention.id === 'JONES_ACT') {
      if (claimantRole !== 'seafarer') continue;
      const { contacts, against } = jonesActContacts(input);
      if (contacts.length === 0) {
        cautions.push(
          'No United States contact was recorded, so the Jones Act was not applied. If any US ' +
          'connection exists — employer, vessel operations, recruitment, place of contract — it ' +
          'should be tested, because the remedy is materially better than most alternatives.',
        );
        continue;
      }
      instruments.push({
        id: convention.id,
        name: convention.name,
        article: '46 U.S.C. § 30104',
        basis:
          `United States contacts recorded: ${contacts.join('; ')}.` +
          (against.length ? ` Against: ${against.join('; ')}.` : '') +
          ' Whether these suffice is decided by weighing the Lauritzen v. Larsen factors.',
        flagStateStatus: 'unknown',
        inForce: true,
        notes: convention.notes,
      });
      continue;
    }

    if (convention.id === 'ROTTERDAM') {
      cautions.push(
        'The Rotterdam Rules cover this claim type but are not in force, so they were excluded.',
      );
      continue;
    }

    if (status === 'not_party') {
      cautions.push(
        `${convention.shortName ?? convention.name} was excluded because the flag state (${flag}) ` +
        'is not a party. A different connecting factor may still bring it in.',
      );
      continue;
    }

    instruments.push({
      id: convention.id,
      name: convention.name,
      basis:
        status === 'party'
          ? `The flag state (${flag}) is a party and the instrument covers ${type.replace(/_/g, ' ')}.`
          : `Covers ${type.replace(/_/g, ' ')}. The flag state's ratification could not be confirmed ` +
            'from the bundled dataset and must be checked.',
      flagStateStatus: status,
      inForce: convention.inForce,
      notes: convention.notes,
    });
  }

  // Cargo claims: Hague-Visby and Hamburg are alternatives, never cumulative.
  const cargoRegimes = instruments.filter((i) => i.id === 'HAGUE_VISBY' || i.id === 'HAMBURG');
  if (cargoRegimes.length > 1) {
    cautions.push(
      'Both Hague-Visby and the Hamburg Rules appear available. They are alternative regimes with ' +
      'different time bars (one year against two), and which applies turns on the bill of lading ' +
      'and the contracting states — not on the flag. Resolve this before relying on either deadline.',
    );
  }

  // ---- forums ------------------------------------------------------------
  const seen = new Set<string>();
  const pushForum = (f: CandidateForum) => {
    const key = `${f.country}:${f.basis}`;
    if (!f.country || seen.has(key)) return;
    seen.add(key);
    forums.push(f);
  };

  if (flag) {
    pushForum({
      country: flag,
      basis: 'flag_state',
      strength: 'strong',
      reason:
        'The law of the flag governs the internal order of the ship and the seafarer employment ' +
        'relationship, and the flag state\'s courts are almost always competent.',
    });
  }
  if (input.incident.contractForum) {
    pushForum({
      country: up(input.incident.contractForum)!,
      basis: 'contract_forum',
      strength: 'strong',
      reason:
        'A jurisdiction clause in the bill of lading or employment contract names this forum. Such ' +
        'clauses usually hold, though some states refuse to enforce them against seafarers and ' +
        'consumers, and Athens Article 17 restricts them for passengers.',
    });
  }
  if (input.incident.operatorDomicile) {
    pushForum({
      country: up(input.incident.operatorDomicile)!,
      basis: 'operator_domicile',
      strength: 'strong',
      reason:
        'A defendant can generally be sued where it is domiciled, and this is often the forum with ' +
        'assets worth enforcing against.',
    });
  }
  if (input.incident.locationCountry) {
    const isPort = input.incident.locationType === 'port' ||
      input.incident.locationType === 'internal_waters';
    pushForum({
      country: up(input.incident.locationCountry)!,
      basis: isPort ? 'port_state' : 'coastal_state',
      strength: isPort ? 'strong' : 'moderate',
      reason: isPort
        ? 'The incident occurred in this state\'s port or internal waters, and it is where the ship ' +
          'can most readily be arrested to obtain security.'
        : 'The incident occurred in this state\'s waters, which supports its competence.',
    });
  }
  if (input.incident.claimantNationality) {
    pushForum({
      country: up(input.incident.claimantNationality)!,
      basis: 'claimant_domicile',
      strength: 'weak',
      reason:
        'Some states open their courts to their own nationals or residents. Rarely decisive on its ' +
        'own, but it can matter where every other forum is impractical.',
    });
  }

  if (input.incident.locationType === 'high_seas') {
    cautions.push(
      'The incident occurred on the high seas, where no coastal state has territorial competence. ' +
      'The flag state, the operator\'s domicile and any contractual forum carry the weight, and ' +
      'arresting the ship at its next port of call is often the practical route to security.',
    );
  }

  const strength = { strong: 0, moderate: 1, weak: 2 } as const;
  forums.sort((a, b) => strength[a.strength] - strength[b.strength]);

  // ---- limitation periods ------------------------------------------------
  const today = evaluatedOn.toISOString().slice(0, 10);
  for (const instrument of instruments) {
    const convention = CONVENTIONS[instrument.id];
    if (!convention?.limitation) continue;
    const { article, months, runsFrom, note } = convention.limitation;
    const period: LimitationPeriod = {
      instrumentId: convention.id,
      instrumentName: convention.shortName ?? convention.name,
      article,
      months,
      runsFrom,
      note,
    };
    if (input.incident.incidentDate) {
      const expires = addMonths(input.incident.incidentDate, months);
      if (expires) {
        period.expiresOn = expires;
        period.expired = expires < today;
      }
    }
    limitations.push(period);
  }
  limitations.sort((a, b) => a.months - b.months);

  const live = limitations.filter((l) => l.expiresOn);
  const earliestDeadline = live.length
    ? live.reduce((a, b) => (a.expiresOn! <= b.expiresOn! ? a : b))
    : limitations[0];

  if (earliestDeadline?.expired) {
    cautions.push(
      `The shortest applicable time bar (${earliestDeadline.instrumentName}, ` +
      `${earliestDeadline.article}) appears to have expired on ${earliestDeadline.expiresOn}. ` +
      'That is not the end of it — suspension, extension by agreement, and a later accrual date are ' +
      'all possible — but it is urgent.',
    );
  }

  if (instruments.some((i) => i.flagStateStatus === 'unknown')) {
    cautions.push(
      `Ratification could not be confirmed for at least one instrument. The bundled dataset was ` +
      `verified on ${RATIFICATIONS_VERIFIED_ON} and is deliberately partial; check the IMO ` +
      'status-of-conventions list for the flag state before relying on this.',
    );
  }

  if (['collision', 'cargo_loss', 'cargo_damage', 'passenger_injury', 'passenger_death'].includes(type)) {
    cautions.push(
      'Check whether the shipowner can limit liability under LLMC. It caps the total fund by ' +
      'tonnage and frequently decides what the claim is actually worth, regardless of the merits.',
    );
  }

  return {
    flagState: flag,
    flagStateName: flag ? COUNTRY_NAMES[flag] : undefined,
    instruments,
    forums,
    limitations,
    earliestDeadline,
    unresolved,
    cautions,
    disclaimer: DISCLAIMER,
  };
}

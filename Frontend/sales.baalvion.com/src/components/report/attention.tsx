'use client';

import Link from 'next/link';
import { Notice } from '@/components/ui';
import type { Attention } from '@/lib/types';
import { useWorkspace } from '@/lib/workspace';

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** Only what is waiting for a person is listed; nothing waiting shows nothing. */
export function NeedsYou({ attention }: { attention: Attention }) {
  const { path } = useWorkspace();
  const items = [
    attention.toCheck > 0 && {
      href: `${path}/knowledge`,
      text: `${attention.toCheck} ${attention.toCheck === 1 ? 'document prepared at sign-up needs' : 'documents prepared at sign-up need'} your reading`,
    },
    attention.urgent > 0 && { href: `${path}/messages`, text: `${attention.urgent} urgent ${attention.urgent === 1 ? 'message is' : 'messages are'} waiting` },
    attention.messages > attention.urgent && { href: `${path}/messages`, text: `${attention.messages - attention.urgent} other ${attention.messages - attention.urgent === 1 ? 'message is' : 'messages are'} waiting` },
    attention.needNewTime > 0 && {
      href: `${path}/appointments`,
      text: `${people(attention.needNewTime)} still ${attention.needNewTime === 1 ? 'needs' : 'need'} a new time${attention.toRingYourself ? `, ${attention.toRingYourself} for you to ring` : ''}`,
    },
  ].filter((x) => x !== false);

  if (!items.length) return null;
  return (
    <Notice tone="warn">
      <p className="font-semibold">Waiting for you</p>
      <ul>{items.map((i) => <li key={i.text}><Link href={i.href} className="underline underline-offset-4">{i.text}</Link></li>)}</ul>
    </Notice>
  );
}

'use client';
import { api } from '@/lib/client';
import { Form } from '@/components/ui';

export function EnterpriseForm() {
  return (
    <Form submit="Request a call" done="Thank you. We read every request and reply by email." fields={[
      { name: 'name', label: 'Your name', required: true, autoComplete: 'name' },
      { name: 'email', label: 'Work email', type: 'email', required: true, autoComplete: 'email' },
      { name: 'company', label: 'Company', required: true, autoComplete: 'organization' },
      { name: 'site', label: 'Website or app link', required: true },
      { name: 'volume', label: 'Videos you want to promote each month', type: 'select', options: ['1 to 5', '6 to 20', '21 to 100', 'More than 100'] },
      { name: 'budget', label: 'Monthly budget', type: 'select', options: ['Under ₹50,000', '₹50,000 to ₹2,00,000', '₹2,00,000 to ₹10,00,000', 'Above ₹10,00,000'] },
      { name: 'platforms', label: 'Platforms', type: 'multi', options: ['YouTube', 'Instagram', 'Facebook', 'TikTok'] },
      { name: 'message', label: 'What do you want to achieve?', type: 'textarea', required: true, hint: 'At least 10 characters.' },
    ]} onSubmit={(v) => api('/public/enquiries', {
      name: v.name, email: v.email, company: v.company, topic: 'enterprise', website: v.website,
      message: [`Website: ${v.site}`, `Videos a month: ${v.volume}`, `Budget a month: ${v.budget}`, `Platforms: ${(v.platforms ?? []).join(', ') || 'not chosen'}`, '', v.message].join('\n'),
    })}>
      <label className="hp" aria-hidden="true">Leave this empty<input id="website" name="website" tabIndex={-1} autoComplete="off" /></label>
    </Form>
  );
}

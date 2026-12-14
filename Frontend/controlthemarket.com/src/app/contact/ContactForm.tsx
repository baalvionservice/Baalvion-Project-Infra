'use client';
import { api } from '@/lib/client';
import { Form } from '@/components/ui';

export function ContactForm() {
  return (
    <Form submit="Send message" done="Thank you. Your message has been received." fields={[
      { name: 'name', label: 'Your name', required: true, autoComplete: 'name' },
      { name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' },
      { name: 'company', label: 'Company (optional)', autoComplete: 'organization' },
      { name: 'topic', label: 'I am writing about', type: 'select', options: [['brand', 'Running a campaign'], ['creator', 'Being a creator'], ['support', 'Help with my account'], ['privacy', 'My data or privacy']] },
      { name: 'message', label: 'Message', type: 'textarea', required: true, hint: 'At least 10 characters.' },
    ]} onSubmit={(v) => api('/public/enquiries', v)}>
      <label className="hp" aria-hidden="true">Leave this empty<input id="website" name="website" tabIndex={-1} autoComplete="off" /></label>
    </Form>
  );
}

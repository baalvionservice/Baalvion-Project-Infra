'use client';

/**
 * @file src/app/contact/page.tsx
 * @description Contact page. Exporters, customs brokers and developers reach the
 * team here; ?topic=api pre-selects the API early-access subject used by /developers.
 */
import { useEffect, useState } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ArrowRight, Users, Code2, Shield, CheckCircle2, AlertTriangle, Loader2, Mail } from 'lucide-react';
import Link from 'next/link';
import { contactService, type ContactInquiryInput } from '@/services/contact-service';

const SUBJECTS: { value: ContactInquiryInput['subject']; label: string }[] = [
  { value: 'onboarding', label: 'Getting started or onboarding' },
  { value: 'technical', label: 'API early access' },
  { value: 'governance', label: 'Security, privacy or compliance' },
  { value: 'other', label: 'Something else' },
];

/** ?topic= values other pages link with, mapped to a subject. */
const TOPICS: Record<string, ContactInquiryInput['subject']> = {
  api: 'technical',
  onboarding: 'onboarding',
  security: 'governance',
};

const REASONS = [
  { icon: Users, title: 'Exporters and customs brokers', body: 'Questions about getting started, bringing your team or clients on board, or whether Baalvion Trade fits how you work.' },
  { icon: Code2, title: 'Developers and platforms', body: 'Early access to the API for HS codes, sanctions screening and duty estimates. Tell us your use case and expected volume.' },
  { icon: Shield, title: 'Security and privacy', body: 'How we protect your data, our policies, or a security issue you want to report.' },
];

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export default function ContactPage() {
  const [values, setValues] = useState({ name: '', email: '', institution: '', subject: '' as ContactInquiryInput['subject'] | '', message: '' });
  const [status, setStatus] = useState<'idle' | 'submitting' | 'sent' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  // Pre-select the subject when another page links here with ?topic=. Read after load, not with
  // useSearchParams, which would stop the server rendering this page.
  useEffect(() => {
    const topic = new URLSearchParams(window.location.search).get('topic');
    if (topic && TOPICS[topic]) setValues((v) => ({ ...v, subject: TOPICS[topic] }));
  }, []);

  const setValue = (key: keyof typeof values, val: string) => setValues((v) => ({ ...v, [key]: val }));

  const canSubmit = values.name.trim().length > 0 && isEmail(values.email) && values.subject && values.message.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || status === 'submitting') return;
    setStatus('submitting');
    setError(null);
    try {
      await contactService.submitInquiry({
        name: values.name,
        email: values.email,
        institution: values.institution || undefined,
        subject: values.subject as ContactInquiryInput['subject'],
        message: values.message,
      });
      setStatus('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your inquiry could not be sent');
      setStatus('error');
    }
  };

  return (
    <div className="bg-muted/50">
        <div className="container py-20 md:py-28 max-w-6xl">
            <div className="grid md:grid-cols-2 gap-16 items-start">
                <div className="space-y-6">
                    <p className="text-sm font-semibold uppercase tracking-wider text-primary">Contact</p>
                    <h1 className="text-3xl md:text-4xl font-medium tracking-tight">Talk to the Baalvion Trade team</h1>
                    <p className="text-lg text-muted-foreground">
                        Send us a message and a person on the team will reply by email, usually within one business day (Monday to Friday, Indian Standard Time). You do not need to contact us to start: you can create a free account yourself.
                    </p>
                    <Separator className="my-6"/>
                    <div className="space-y-6 pt-4">
                        {REASONS.map((r) => (
                          <div key={r.title} className="flex items-start gap-4">
                              <r.icon className="w-6 h-6 text-primary mt-1" aria-hidden />
                              <div>
                                  <h2 className="font-semibold text-foreground">{r.title}</h2>
                                  <p className="text-muted-foreground text-sm">{r.body}</p>
                              </div>
                          </div>
                        ))}
                        <div className="flex items-start gap-4">
                            <Mail className="w-6 h-6 text-primary mt-1" aria-hidden />
                            <div>
                                <h2 className="font-semibold text-foreground">Email</h2>
                                <p className="text-muted-foreground text-sm">Prefer email? Write to us directly.</p>
                                <Link href="mailto:contact@baalvion.com" className="text-sm text-primary hover:underline">contact@baalvion.com</Link>
                            </div>
                        </div>
                    </div>
                </div>

                <Card className="bg-card">
                    <CardHeader>
                        <CardTitle>Send a message</CardTitle>
                        <CardDescription>Company is optional. Everything else is required.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {status === 'sent' ? (
                          <div className="flex flex-col items-center text-center gap-4 py-10">
                            <div className="h-14 w-14 rounded-full bg-emerald-500/10 border-2 border-emerald-500/30 flex items-center justify-center">
                              <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                            </div>
                            <h3 className="text-lg font-semibold text-foreground">Message sent</h3>
                            <p className="text-sm text-muted-foreground max-w-xs">Thanks. We have your message and will reply to the email address you gave, usually within one business day.</p>
                          </div>
                        ) : (
                          <form className="space-y-6" onSubmit={handleSubmit}>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                  <div className="space-y-2">
                                      <Label htmlFor="name">Your name</Label>
                                      <Input id="name" placeholder="Priya Sharma" value={values.name} onChange={(e) => setValue('name', e.target.value)} />
                                  </div>
                                  <div className="space-y-2">
                                      <Label htmlFor="email">Email</Label>
                                      <Input id="email" type="email" placeholder="you@company.com" value={values.email} onChange={(e) => setValue('email', e.target.value)} />
                                  </div>
                              </div>
                              <div className="space-y-2">
                                  <Label htmlFor="institution">Company (optional)</Label>
                                  <Input id="institution" placeholder="e.g. Sharma Textiles Pvt Ltd" value={values.institution} onChange={(e) => setValue('institution', e.target.value)} />
                              </div>
                              <div className="space-y-2">
                                  <Label htmlFor="subject">What is it about?</Label>
                                  <Select value={values.subject} onValueChange={(v) => { if (v) setValue('subject', v); }}>
                                      <SelectTrigger id="subject">
                                          <SelectValue placeholder="Choose a topic" />
                                      </SelectTrigger>
                                      <SelectContent>
                                          {SUBJECTS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                                      </SelectContent>
                                  </Select>
                              </div>
                              <div className="space-y-2">
                                  <Label htmlFor="message">Message</Label>
                                  <Textarea id="message" placeholder="Tell us what you export or build, and what you would like help with." rows={5} value={values.message} onChange={(e) => setValue('message', e.target.value)} />
                              </div>
                              {status === 'error' && (
                                <div className="flex items-center gap-2 p-3 rounded-md border border-destructive/30 bg-destructive/5 text-destructive text-sm">
                                  <AlertTriangle className="h-4 w-4 shrink-0" />
                                  <p>{error}</p>
                                </div>
                              )}
                              <Button type="submit" className="w-full" disabled={!canSubmit || status === 'submitting'}>
                                  {status === 'submitting' ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending…</> : <>Send message <ArrowRight className="ml-2 w-4 h-4"/></>}
                              </Button>
                          </form>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    </div>
  );
}

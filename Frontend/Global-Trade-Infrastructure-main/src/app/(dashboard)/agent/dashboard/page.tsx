'use client';

/** The trade agent's starting page: their task list, counted and ready to open. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { getTasks } from '@/services/task-service';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AgentDashboardPage() {
  const { data: tasks = [], isLoading } = useQuery({ queryKey: ['agent-tasks'], queryFn: () => getTasks() });

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 aria-label="Loading" className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const open = tasks.filter((t) => t.status === 'open');
  const active = tasks.filter((t) => t.status === 'in_progress');
  const done = tasks.filter((t) => t.status === 'completed');
  const waiting = [...active, ...open].slice(0, 10);

  return (
    <main className="w-full space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Your work</h1>
        <Button asChild><Link href="/agent/tasks/new">New task</Link></Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ['Open', open.length],
          ['In progress', active.length],
          ['Completed', done.length],
        ].map(([label, count]) => (
          <Card key={label}>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader>
            <CardContent className="text-3xl font-bold">{count}</CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">To do next</CardTitle></CardHeader>
        <CardContent>
          {waiting.length === 0 ? (
            <p className="text-sm text-muted-foreground">You have no open tasks.</p>
          ) : (
            <ul className="divide-y">
              {waiting.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                  <Link href={`/agent/tasks/${t.id}`} className="min-w-0 truncate font-medium hover:underline">{t.title}</Link>
                  <Badge variant="outline">{t.status.replace('_', ' ')}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

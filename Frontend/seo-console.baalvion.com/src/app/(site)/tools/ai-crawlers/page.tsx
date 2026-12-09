import { CrawlerTool } from './tool';
import { meta } from '@/lib/site';

export const metadata = meta('/tools/ai-crawlers', 'Which AI crawlers visit your website', 'Read your server log in your browser and see visits from ChatGPT, Claude, Perplexity, Google and Bing crawlers. Nothing is uploaded.');

export default function Page() {
  return (
    <div className="space-y-6">
      <header className="max-w-2xl"><h1 className="text-[32px]">Which AI crawlers visit your website?</h1><p className="mt-2 text-muted">Choose an access log and see which search and AI crawlers came, what they asked for and what failed.</p></header>
      <CrawlerTool />
    </div>
  );
}

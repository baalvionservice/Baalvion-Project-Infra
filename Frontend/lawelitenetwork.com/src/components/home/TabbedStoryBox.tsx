"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Flame, Star, BookOpen, Clock } from 'lucide-react';
import { StoryCard } from '@/components/knowledge/news/StoryCard';
import { articleUrl } from '@/lib/article-url';

export function TabbedStoryBox({
  popular,
  exclusives,
  legal,
  latest,
}: {
  popular: any[];
  exclusives: any[];
  legal: any[];
  latest: any[];
}) {
  const [selectedTab, setSelectedTab] = useState<string>();

  // A tab with nothing behind it is not offered: "Most Read" needs measured views.
  const tabs = [
    { id: 'popular', label: 'MOST READ', icon: Flame, items: popular },
    { id: 'exclusives', label: 'EDITOR’S PICKS', icon: Star, items: exclusives },
    { id: 'legal', label: 'LAW SCHOOL LIFE', icon: BookOpen, items: legal },
    { id: 'latest', label: 'LATEST STORIES', icon: Clock, items: latest },
  ].filter((t) => t.items.length > 0);

  const activeTab = tabs.find((t) => t.id === selectedTab) ?? tabs[0];
  if (!activeTab) return null;

  return (
    <div className="bg-white border-2 border-slate-900 rounded-sm shadow-md my-8">
      {/* Tabs Header */}
      <div className="flex border-b-2 border-slate-900 overflow-x-auto no-scrollbar bg-slate-100">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab.id === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSelectedTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 text.5 text-[12px] font-black uppercase tracking-wider whitespace-nowrap transition-colors border-r border-slate-300 last:border-r-0 ${
                isActive
                  ? 'bg-[#E13131] text-white shadow-inner'
                  : 'text-slate-700 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {activeTab.items.slice(0, 4).map((article) => (
            <StoryCard key={article.slug || article.id} article={article} />
          ))}
        </div>
      </div>
    </div>
  );
}

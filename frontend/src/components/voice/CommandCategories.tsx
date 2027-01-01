import { useState } from 'react';
import {
  Activity,
  AppWindow,
  ArrowUpRight,
  CornerDownLeft,
  FolderOpen,
  Laptop,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { VOICE_COMMAND_CATEGORIES } from '../../data/mockData';
import type { VoiceCommandCategory, VoiceCommandCategoryId } from '../../types';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';

const CATEGORY_ICONS: Record<VoiceCommandCategoryId, typeof Laptop> = {
  laptop: Laptop,
  mobile: Smartphone,
  apps: AppWindow,
  files: FolderOpen,
  system: Activity,
  general: Sparkles,
};

interface CommandCategoriesProps {
  onRunCommand: (command: string, categoryId: VoiceCommandCategoryId) => void;
  onInsertCommand: (command: string) => void;
}

export function CommandCategories({ onRunCommand, onInsertCommand }: CommandCategoriesProps) {
  const [selectedId, setSelectedId] = useState<VoiceCommandCategoryId>('laptop');

  const selectedCategory: VoiceCommandCategory =
    VOICE_COMMAND_CATEGORIES.find((c) => c.id === selectedId) ?? VOICE_COMMAND_CATEGORIES[0];

  return (
    <Card glass padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-50">Command Categories</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Pick a category to run or insert simulated prompts
          </p>
        </div>
        <Badge variant="neutral">{selectedCategory.scope}</Badge>
      </div>

      {/* Compact Category Tabs */}
      <div
        role="group"
        aria-label="Command categories"
        className="flex flex-wrap gap-2"
      >
        {VOICE_COMMAND_CATEGORIES.map((category) => {
          const Icon = CATEGORY_ICONS[category.id];
          const active = selectedId === category.id;
          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedId(category.id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-emerald-300/55 bg-emerald-500/15 text-white'
                  : 'border-[var(--border-subtle)] bg-[#06120f]/80 text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-white'
              }`}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{category.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Category Prompts */}
      <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-3.5 md:grid-cols-2">
        {selectedCategory.examples.map((example) => (
          <div
            key={example}
            className="flex items-stretch overflow-hidden rounded-xl border border-[var(--border-default)] bg-[#061310]/88 transition-colors hover:border-emerald-300/45"
          >
            <button
              type="button"
              onClick={() => onRunCommand(example, selectedCategory.id)}
              className="flex min-h-10 flex-1 items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-[#0d221c] hover:text-white"
              aria-label={`Run simulated command: ${example}`}
            >
              <span className="min-w-0">{example}</span>
              <ArrowUpRight
                className="size-3.5 shrink-0 text-[var(--accent-secondary)]"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={() => onInsertCommand(example)}
              title="Insert into command input"
              aria-label={`Insert into input: ${example}`}
              className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center border-l border-[var(--border-subtle)] bg-[#040c0a]/80 text-[var(--text-muted)] transition-colors hover:bg-[#102620] hover:text-white"
            >
              <CornerDownLeft className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

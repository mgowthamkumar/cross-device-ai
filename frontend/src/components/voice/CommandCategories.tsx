import { useState } from 'react';
import {
  Activity,
  AppWindow,
  ArrowUpRight,
  CornerDownLeft,
  FolderOpen,
  Laptop,
  LayoutGrid,
  List,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { VOICE_COMMAND_CATEGORIES } from '../../data/mockData';
import type { VoiceCommandCategory, VoiceCommandCategoryId } from '../../types';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';

const CATEGORY_META: Record<
  VoiceCommandCategoryId,
  {
    Icon: typeof Laptop;
    iconBg: string;
    badgeVariant: 'blue' | 'purple' | 'success' | 'neutral';
  }
> = {
  laptop: {
    Icon: Laptop,
    iconBg: 'border-blue-400/35 bg-blue-500/12 text-blue-300',
    badgeVariant: 'blue',
  },
  mobile: {
    Icon: Smartphone,
    iconBg: 'border-purple-400/35 bg-purple-500/12 text-purple-300',
    badgeVariant: 'purple',
  },
  apps: {
    Icon: AppWindow,
    iconBg: 'border-cyan-400/35 bg-sky-500/12 text-sky-300',
    badgeVariant: 'blue',
  },
  files: {
    Icon: FolderOpen,
    iconBg: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
    badgeVariant: 'success',
  },
  system: {
    Icon: Activity,
    iconBg: 'border-indigo-400/35 bg-indigo-500/12 text-indigo-300',
    badgeVariant: 'purple',
  },
  general: {
    Icon: Sparkles,
    iconBg: 'border-emerald-300/35 bg-emerald-500/10 text-emerald-200',
    badgeVariant: 'neutral',
  },
};

interface CommandCategoriesProps {
  onRunCommand: (command: string, categoryId: VoiceCommandCategoryId) => void;
  onInsertCommand: (command: string) => void;
}

export function CommandCategories({ onRunCommand, onInsertCommand }: CommandCategoriesProps) {
  const [selectedId, setSelectedId] = useState<VoiceCommandCategoryId>('laptop');
  const [viewAll, setViewAll] = useState(false);

  const selectedCategory: VoiceCommandCategory =
    VOICE_COMMAND_CATEGORIES.find((c) => c.id === selectedId) ?? VOICE_COMMAND_CATEGORIES[0];

  const categoriesToDisplay = viewAll ? VOICE_COMMAND_CATEGORIES : [selectedCategory];

  return (
    <Card glass padding="md" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-50">Supported Command Categories</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Select a category to run or insert simulated cross-device commands
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="neutral">{VOICE_COMMAND_CATEGORIES.length} categories</Badge>
          <button
            type="button"
            onClick={() => setViewAll((prev) => !prev)}
            aria-pressed={viewAll}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[#071512]/90 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-emerald-300/45 hover:bg-[#0e221c] hover:text-white"
          >
            {viewAll ? (
              <>
                <LayoutGrid className="size-3.5" aria-hidden="true" />
                <span>Focused view</span>
              </>
            ) : (
              <>
                <List className="size-3.5" aria-hidden="true" />
                <span>Show all</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Category Selector Grid */}
      <div
        role="group"
        aria-label="Command categories"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {VOICE_COMMAND_CATEGORIES.map((category) => {
          const { Icon, iconBg, badgeVariant } = CATEGORY_META[category.id];
          const active = !viewAll && selectedId === category.id;
          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setSelectedId(category.id);
                if (viewAll) setViewAll(false);
              }}
              className={`group flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 text-left transition-all duration-150 ${
                active
                  ? 'border-emerald-300/55 bg-[#0c1f1a]/95 shadow-sm shadow-emerald-950/50'
                  : 'border-[var(--border-subtle)] bg-[#050e0c]/80 hover:border-[var(--border-strong)] hover:bg-[#091815]/90'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${iconBg}`}
                  aria-hidden="true"
                >
                  <Icon className="size-4.5" />
                </div>
                <Badge variant={badgeVariant}>{category.scope}</Badge>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-50 group-hover:text-white">
                  {category.label}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {category.description}
                </p>
              </div>

              <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                <span>{category.examples.length} examples</span>
                <span
                  className={`transition-colors ${
                    active ? 'text-emerald-300' : 'text-[var(--text-muted)] group-hover:text-slate-200'
                  }`}
                >
                  {active ? 'Selected' : 'View'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Example Commands List */}
      <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
        {categoriesToDisplay.map((category) => {
          const { Icon, iconBg } = CATEGORY_META[category.id];
          return (
            <div key={category.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex size-6 items-center justify-center rounded-lg border ${iconBg}`}
                    aria-hidden="true"
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <h3 className="text-sm font-semibold text-slate-100">{category.label}</h3>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Click a prompt to simulate immediately, or insert to edit
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {category.examples.map((example) => (
                  <div
                    key={example}
                    className="flex items-stretch overflow-hidden rounded-xl border border-[var(--border-default)] bg-[#061310]/88 transition-colors hover:border-emerald-300/45"
                  >
                    <button
                      type="button"
                      onClick={() => onRunCommand(example, category.id)}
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
            </div>
          );
        })}
      </div>
    </Card>
  );
}

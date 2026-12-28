import { useEffect, useMemo, useState } from 'react';
import type { TaskPriority } from '@tessera/core';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { useLocalDayKey } from '../hooks/useLocalDayKey';
import {
  groupTodosByDate,
  type TodoDateGroup,
} from '../services/todoDateGroups';
import { TodosQuickAdd } from './TodosQuickAdd';
import { TodoRow } from './TodoRow';
import { TodosHeader } from './TodosHeader';
import { useTodosData } from '../hooks/useTodosData';
import { type TodosViewProps } from './todosViewTypes';

const TODO_PAGE = 50;

/**
 * Atlas: one Todos screen, grouped by date (see services/todoDateGroups.ts).
 * Today starts expanded; every other day or month starts collapsed.
 */
export function TodosView({
  items,
  tethers = [],
  overdueItems,
  workspaces = [],
  activeWorkspaceId,
  defaultWorkspaceId,
  activeFocus,
  autoCarryForward,
  expandedPlanning = false,
  onToggleExpandedPlanning,
  onRollOverOverdue,
  defaultReminderMin,
  onCreateInline,
  quickAddDraftRef,
  onCreateTodo,
  onUpdateItem,
  onSelectItem,
  onStartFocus,
  onShowToast,
}: TodosViewProps) {
  const todayIso = useLocalDayKey();
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>(
    'all'
  );
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  // Only groups the user toggled are stored; the default is "Today open".
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  // Groups toggled in a filtered list; they last until the filter changes.
  const [filterToggled, setFilterToggled] = useState<Record<string, boolean>>(
    {}
  );
  useEffect(() => setFilterToggled({}), [search, priorityFilter]);
  // Render in pages: thousands of rows at once cost seconds (measured at 5k tasks).
  const [limits, setLimits] = useState<Record<string, number>>({});

  // Every live todo, narrowed by the search box.
  const { counts, scopedItems, blockedByMap, nextInChainMap } = useTodosData({
    items,
    tethers,
    todayIso,
    search,
    expandedPlanning,
  });

  const groups = useMemo(() => {
    const visible =
      priorityFilter === 'all'
        ? scopedItems
        : scopedItems.filter(
            it => (it.priority || 'medium') === priorityFilter
          );
    return groupTodosByDate(visible, todayIso);
  }, [priorityFilter, scopedItems, todayIso]);

  const filtering = search.trim().length > 0 || priorityFilter !== 'all';
  const isOpen = (group: TodoDateGroup) => {
    // While filtering, open every group that has a match.
    if (filtering) return filterToggled[group.key] ?? group.items.length > 0;
    return toggled[group.key] ?? group.kind === 'today';
  };
  const showSearchInput = searchOpen || search.trim().length > 0;
  const nothingFound = filtering && groups.every(g => g.items.length === 0);

  return (
    <div className="scroll-view">
      <div className="view-shell todos-shell">
        <TodosHeader
          todayIso={todayIso}
          counts={counts}
          expandedPlanning={expandedPlanning}
          onToggleExpandedPlanning={onToggleExpandedPlanning}
          showSearchInput={showSearchInput}
          search={search}
          setSearch={setSearch}
          setSearchOpen={setSearchOpen}
          onCreateTodo={onCreateTodo}
          priorityFilter={priorityFilter}
          setPriorityFilter={setPriorityFilter}
          scopedItems={scopedItems}
        />

        <TodosQuickAdd
          todayIso={todayIso}
          activeWorkspaceId={activeWorkspaceId}
          defaultWorkspaceId={defaultWorkspaceId}
          workspaces={workspaces}
          defaultReminderMin={defaultReminderMin}
          onShowToast={onShowToast}
          onCreateInline={onCreateInline}
          quickAddDraftRef={quickAddDraftRef}
        />

        {!autoCarryForward && overdueItems.length > 0 && (
          <div
            className="todos-carryover-callout"
            role="region"
            aria-label="Overdue tasks"
          >
            <div className="todos-carryover-info">
              <RotateCcw size={15} color="var(--spark)" />
              <span>
                <strong>{overdueItems.length}</strong> unfinished{' '}
                {overdueItems.length === 1 ? 'task' : 'tasks'} from earlier days
              </span>
            </div>
            <button
              type="button"
              className="pill-btn todos-carryover-btn"
              onClick={onRollOverOverdue}
            >
              Carry forward to Today
            </button>
          </div>
        )}

        {nothingFound ? (
          <div className="todos-empty-card">
            <p>No todos match this filter.</p>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                setSearch('');
                setPriorityFilter('all');
              }}
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="todos-folder-grid todos-date-groups">
            {groups.map(group => {
              if (filtering && group.items.length === 0) return null;
              const open = isOpen(group);
              const limit = limits[group.key] ?? TODO_PAGE;
              const badge =
                group.kind === 'month'
                  ? `${group.items.length}`
                  : group.openCount < group.items.length
                    ? `${group.openCount}/${group.items.length}`
                    : `${group.items.length}`;
              return (
                <section
                  key={group.key}
                  className="todos-folder-card"
                  aria-label={group.label}
                  data-group-kind={group.kind}
                >
                  <button
                    type="button"
                    className="todos-folder-head"
                    aria-expanded={open}
                    onClick={() =>
                      (filtering ? setFilterToggled : setToggled)(t => ({
                        ...t,
                        [group.key]: !open,
                      }))
                    }
                  >
                    <span className="todos-folder-head-left">
                      {open ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                      <span>{group.label}</span>
                    </span>
                    <span
                      className="key-badge"
                      title={
                        group.kind === 'month'
                          ? 'Todos this month'
                          : 'Open / total'
                      }
                    >
                      {badge}
                    </span>
                  </button>

                  {open && group.items.length === 0 && (
                    <p className="todos-group-empty">
                      Nothing for today yet. Add one above.
                    </p>
                  )}

                  {open && group.items.length > 0 && (
                    <div className="todos-list">
                      {group.items.slice(0, limit).map(item => (
                        <TodoRow
                          key={item.id}
                          item={item}
                          scope={group.kind === 'today' ? 'today' : 'open'}
                          activeFocus={activeFocus}
                          expandedPlanning={expandedPlanning}
                          blockedByMap={blockedByMap}
                          nextInChainMap={nextInChainMap}
                          onUpdateItem={onUpdateItem}
                          onSelectItem={onSelectItem}
                          onStartFocus={onStartFocus}
                          onShowToast={onShowToast}
                        />
                      ))}
                      {group.items.length > limit && (
                        <button
                          type="button"
                          className="pill-btn todos-show-more"
                          onClick={() =>
                            setLimits(l => ({
                              ...l,
                              [group.key]: limit + TODO_PAGE * 2,
                            }))
                          }
                        >
                          Show{' '}
                          {Math.min(TODO_PAGE * 2, group.items.length - limit)}{' '}
                          more ({group.items.length - limit} hidden)
                        </button>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

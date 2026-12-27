'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Loader2, Search } from 'lucide-react';
import { Field, Input } from './ui/field';
import { queryKeys } from '@/hooks/queries';
import { searchUsers, type UserRole, type UserSearchResult } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface UserSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (user: UserSearchResult) => void;
  error?: string;
  label?: string;
  hint?: string;
  id?: string;
  role?: UserRole;
}

function useDebounced(value: string, delayMs: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function UserSearchInput({
  value,
  onChange,
  onSelect,
  error,
  label = 'Customer email',
  hint = 'Start typing to search verified customers',
  id = 'customerEmail',
  role = 'USER',
}: UserSearchInputProps) {
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const query = useDebounced(value.trim(), 250);

  const { data: users = [], isFetching } = useQuery({
    queryKey: queryKeys.userSearch(query, role),
    queryFn: () => searchUsers(query, role),
    enabled: query.length >= 2,
    staleTime: 60_000,
  });

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const select = (user: UserSearchResult) => {
    onChange(user.email);
    onSelect?.(user);
    setOpen(false);
    setHighlighted(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!open || users.length === 0) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlighted((index) => Math.min(users.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlighted((index) => Math.max(-1, index - 1));
    } else if (event.key === 'Enter' && highlighted >= 0) {
      event.preventDefault();
      select(users[highlighted]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  const showList = open && query.length >= 2 && query === value.trim();

  return (
    <div ref={wrapperRef} className="relative">
      <Field label={label} htmlFor={id} error={error} hint={hint}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
          <Input
            id={id}
            type="email"
            autoComplete="off"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-invalid={Boolean(error)}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setOpen(true);
              setHighlighted(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="customer@example.com"
            className="pl-9"
          />
          {isFetching ? <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-mute" /> : null}
        </div>
      </Field>

      {showList && (users.length > 0 || !isFetching) ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full animate-scale-in overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-float"
        >
          {users.length === 0 ? (
            <li className="px-4 py-3 text-sm text-mute">No matching accounts</li>
          ) : (
            users.map((user, index) => (
              <li key={user.id} role="option" aria-selected={highlighted === index}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(user)}
                  onMouseEnter={() => setHighlighted(index)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm',
                    highlighted === index ? 'bg-mint/5' : 'hover:bg-surface-2',
                  )}
                >
                  <span className="truncate">{user.email}</span>
                  {user.emailVerified ? <BadgeCheck className="h-4 w-4 shrink-0 text-mint" aria-label="Verified" /> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

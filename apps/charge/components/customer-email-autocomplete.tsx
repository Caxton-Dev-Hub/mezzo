'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle, Loader2 } from 'lucide-react';
import { searchUsers, type UserSearchResult } from '@/lib/api-client';

interface CustomerEmailAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export function CustomerEmailAutocomplete({
  value,
  onChange,
  error,
}: CustomerEmailAutocompleteProps) {
  const [inputValue, setInputValue] = useState(value);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Debounce the search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(inputValue);
    }, 300);

    return () => clearTimeout(timer);
  }, [inputValue]);

  // Fetch users based on debounced query
  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users-search', debouncedQuery],
    queryFn: () => searchUsers(debouncedQuery, 'USER'),
    enabled: debouncedQuery.length >= 2,
  });

  // Handle click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync internal input state with external value prop
  useEffect(() => {
    setInputValue(value);
  }, [value]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setInputValue(newValue);
    onChange(newValue);
    setIsOpen(true);
    setHighlightedIndex(-1);
  };

  const handleSelectUser = (user: UserSearchResult) => {
    setInputValue(user.email);
    onChange(user.email);
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' && users.length > 0) {
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < users.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && users[highlightedIndex]) {
          handleSelectUser(users[highlightedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        setHighlightedIndex(-1);
        break;
    }
  };

  const showDropdown = isOpen && debouncedQuery.length >= 2 && (isLoading || users.length > 0);
  const showEmpty = isOpen && debouncedQuery.length >= 2 && !isLoading && users.length === 0;

  const highlightMatch = (email: string, query: string) => {
    const index = email.toLowerCase().indexOf(query.toLowerCase());
    if (index === -1) return email;

    return (
      <>
        {email.slice(0, index)}
        <span className="font-semibold text-mint">{email.slice(index, index + query.length)}</span>
        {email.slice(index + query.length)}
      </>
    );
  };

  return (
    <div ref={wrapperRef} className="relative">
      <label htmlFor="customerEmail" className="block text-sm font-medium mb-2">
        Customer Email
      </label>
      <input
        id="customerEmail"
        type="email"
        value={inputValue}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (debouncedQuery.length >= 2) {
            setIsOpen(true);
          }
        }}
        placeholder="customer@example.com"
        className={`w-full px-4 py-3 bg-ink border ${
          error ? 'border-danger' : 'border-line'
        } rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent`}
      />

      {error && (
        <p className="mt-2 text-sm text-danger">{error}</p>
      )}

      <p className="mt-2 text-xs text-mute">
        Customer must be verified before checkout
      </p>

      {/* Dropdown */}
      {(showDropdown || showEmpty) && (
        <div className="absolute z-10 w-full mt-1 bg-surface border border-line rounded-lg shadow-card max-h-60 overflow-y-auto">
          {isLoading && (
            <div className="px-4 py-3 flex items-center gap-2 text-sm text-mute">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching...
            </div>
          )}

          {!isLoading && users.length > 0 && (
            <ul>
              {users.map((user, index) => (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectUser(user)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors ${
                      highlightedIndex === index
                        ? 'bg-ink'
                        : 'hover:bg-ink'
                    }`}
                  >
                    <span className="text-sm">
                      {highlightMatch(user.email, debouncedQuery)}
                    </span>
                    {user.emailVerified && (
                      <CheckCircle className="h-4 w-4 text-mint flex-shrink-0" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {showEmpty && (
            <div className="px-4 py-3 text-sm text-mute">
              No users found
            </div>
          )}
        </div>
      )}
    </div>
  );
}

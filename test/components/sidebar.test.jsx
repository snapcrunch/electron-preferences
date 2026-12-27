// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Sidebar from '../../src/app/components/sidebar/index.jsx';

const baseSections = [
  { id: 'about', label: 'About', icon: 'single-01' },
  { id: 'notes', label: 'Notes', icon: 'folder-15' },
  {
    id: 'secret',
    label: 'Secret',
    icon: 'lock',
    hideFunction: (prefs) => !prefs.showSecret,
  },
];

describe('Sidebar', () => {
  it('gives React a key for each section', () => {
    // First in this file, because React warns only once
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <Sidebar
        sections={baseSections}
        activeSection="about"
        preferences={{}}
        onSelectSection={vi.fn()}
      />
    );

    const warnings = errorSpy.mock.calls.filter((call) =>
      call.join(' ').includes('unique "key" prop')
    );
    expect(warnings).toEqual([]);
    errorSpy.mockRestore();
  });

  it('renders visible section tabs with ARIA attributes and marks the active section', () => {
    render(
      <Sidebar
        sections={baseSections}
        activeSection="about"
        preferences={{ showSecret: false }}
        onSelectSection={vi.fn()}
      />
    );

    const aboutTab = screen.getByRole('tab', { name: 'About' });
    const notesTab = screen.getByRole('tab', { name: 'Notes' });

    expect(aboutTab).toHaveAttribute('aria-selected', 'true');
    expect(aboutTab).toHaveAttribute('tabindex', '0');
    expect(aboutTab).toHaveClass('active');

    expect(notesTab).toHaveAttribute('aria-selected', 'false');
    expect(notesTab).toHaveAttribute('tabindex', '-1');
    expect(notesTab).not.toHaveClass('active');

    expect(
      screen.queryByRole('tab', { name: 'Secret' })
    ).not.toBeInTheDocument();
  });

  it('calls onSelectSection when a section tab is clicked', () => {
    const onSelectSection = vi.fn();

    render(
      <Sidebar
        sections={baseSections}
        activeSection="about"
        preferences={{ showSecret: true }}
        onSelectSection={onSelectSection}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Secret' }));
    expect(onSelectSection).toHaveBeenCalledWith('secret');
  });

  it.fails('navigates between tabs using arrow keys (GH #196)', () => {
    const onSelectSection = vi.fn();
    const errors = [];
    const onWindowError = (event) => {
      event.preventDefault();
      errors.push(event.error);
    };

    window.addEventListener('error', onWindowError);
    try {
      render(
        <Sidebar
          sections={baseSections.slice(0, 2)}
          activeSection="about"
          preferences={{}}
          onSelectSection={onSelectSection}
        />
      );

      const tablist = screen.getByRole('tablist');
      fireEvent.keyDown(tablist, { key: 'ArrowDown', keyCode: 40 });

      expect(errors).toEqual([]);
      expect(onSelectSection).toHaveBeenCalledWith('notes');
    } finally {
      window.removeEventListener('error', onWindowError);
    }
  });
});

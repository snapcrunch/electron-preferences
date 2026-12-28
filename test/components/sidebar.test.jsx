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

  it('navigates between tabs using arrow keys and moves focus (GH #196)', () => {
    const onSelectSection = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const errors = [];
    const onWindowError = (event) => {
      event.preventDefault();
      errors.push(event.error);
    };

    window.addEventListener('error', onWindowError);
    try {
      const { rerender } = render(
        <Sidebar
          sections={baseSections.slice(0, 2)}
          activeSection="about"
          preferences={{}}
          onSelectSection={onSelectSection}
        />
      );

      const tablist = screen.getByRole('tablist');
      const downNotCanceled = fireEvent.keyDown(tablist, {
        key: 'ArrowDown',
        keyCode: 40,
      });

      expect(downNotCanceled).toBe(false);
      expect(errors).toEqual([]);
      expect(onSelectSection).toHaveBeenCalledWith('notes');
      expect(screen.getByRole('tab', { name: 'Notes' })).toHaveFocus();

      // Wrapping forward from last tab selects and focuses first tab
      rerender(
        <Sidebar
          sections={baseSections.slice(0, 2)}
          activeSection="notes"
          preferences={{}}
          onSelectSection={onSelectSection}
        />
      );
      fireEvent.keyDown(tablist, { key: 'ArrowRight' });
      expect(onSelectSection).toHaveBeenLastCalledWith('about');
      expect(screen.getByRole('tab', { name: 'About' })).toHaveFocus();

      // Wrapping backward from first tab selects and focuses last tab
      rerender(
        <Sidebar
          sections={baseSections.slice(0, 2)}
          activeSection="about"
          preferences={{}}
          onSelectSection={onSelectSection}
        />
      );
      fireEvent.keyDown(tablist, { key: 'ArrowUp' });
      expect(onSelectSection).toHaveBeenLastCalledWith('notes');
      expect(screen.getByRole('tab', { name: 'Notes' })).toHaveFocus();

      // Non-arrow keys are not intercepted
      onSelectSection.mockClear();
      const enterNotCanceled = fireEvent.keyDown(tablist, { key: 'Enter' });
      expect(enterNotCanceled).toBe(true);
      expect(onSelectSection).not.toHaveBeenCalled();

      // Repeated arrow keys call preventDefault without switching tabs
      const repeatNotCanceled = fireEvent.keyDown(tablist, {
        key: 'ArrowDown',
        repeat: true,
      });
      expect(repeatNotCanceled).toBe(false);
      expect(onSelectSection).not.toHaveBeenCalled();

      // Modified arrow keys are ignored
      const altNotCanceled = fireEvent.keyDown(tablist, {
        key: 'ArrowDown',
        altKey: true,
      });
      expect(altNotCanceled).toBe(true);
      expect(onSelectSection).not.toHaveBeenCalled();

      // Legacy keyCode-only events still navigate and move focus
      const legacyNotCanceled = fireEvent.keyDown(tablist, { keyCode: 40 });
      expect(legacyNotCanceled).toBe(false);
      expect(onSelectSection).toHaveBeenLastCalledWith('notes');
      expect(screen.getByRole('tab', { name: 'Notes' })).toHaveFocus();

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('error', onWindowError);
      errorSpy.mockRestore();
    }
  });

  it('skips hidden sections via hideFunction and hiddenMap during arrow-key navigation (GH #196)', () => {
    const onSelectSection = vi.fn();
    const sectionsWithHidden = [
      { id: 'first', label: 'First', icon: 'single-01' },
      {
        id: 'hidden-fn',
        label: 'Hidden Fn',
        icon: 'lock',
        hideFunction: (prefs) => !prefs.showFn,
      },
      {
        id: 'hidden-map',
        label: 'Hidden Map',
        icon: 'lock',
        _hideFunctionId: 'section:2',
      },
      { id: 'last', label: 'Last', icon: 'folder-15' },
    ];

    const { rerender } = render(
      <Sidebar
        sections={sectionsWithHidden}
        activeSection="first"
        preferences={{ showFn: false }}
        hiddenMap={{ 'section:2': true }}
        onSelectSection={onSelectSection}
      />
    );

    const tablist = screen.getByRole('tablist');
    fireEvent.keyDown(tablist, { key: 'ArrowDown' });
    expect(onSelectSection).toHaveBeenLastCalledWith('last');
    expect(screen.getByRole('tab', { name: 'Last' })).toHaveFocus();

    rerender(
      <Sidebar
        sections={sectionsWithHidden}
        activeSection="last"
        preferences={{ showFn: false }}
        hiddenMap={{ 'section:2': true }}
        onSelectSection={onSelectSection}
      />
    );
    fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
    expect(onSelectSection).toHaveBeenLastCalledWith('first');
    expect(screen.getByRole('tab', { name: 'First' })).toHaveFocus();

    // Active section itself is hidden: roving tabIndex falls back to first visible tab
    rerender(
      <Sidebar
        sections={sectionsWithHidden}
        activeSection="hidden-fn"
        preferences={{ showFn: false }}
        hiddenMap={{ 'section:2': true }}
        onSelectSection={onSelectSection}
      />
    );
    expect(screen.getByRole('tab', { name: 'First' })).toHaveAttribute(
      'tabindex',
      '0'
    );
    expect(screen.getByRole('tab', { name: 'Last' })).toHaveAttribute(
      'tabindex',
      '-1'
    );

    // ArrowDown selects first visible, ArrowUp selects last visible
    fireEvent.keyDown(tablist, { key: 'ArrowDown' });
    expect(onSelectSection).toHaveBeenLastCalledWith('first');

    fireEvent.keyDown(tablist, { key: 'ArrowUp' });
    expect(onSelectSection).toHaveBeenLastCalledWith('last');

    // Single visible section does not spuriously invoke onSelectSection
    onSelectSection.mockClear();
    rerender(
      <Sidebar
        sections={[{ id: 'only', label: 'Only', icon: 'single-01' }]}
        activeSection="only"
        preferences={{}}
        onSelectSection={onSelectSection}
      />
    );
    fireEvent.keyDown(tablist, { key: 'ArrowDown' });
    expect(onSelectSection).not.toHaveBeenCalled();

    // Zero visible sections is a safe no-op
    rerender(
      <Sidebar
        sections={[
          {
            id: 'none',
            label: 'None',
            icon: 'lock',
            hideFunction: () => true,
          },
        ]}
        activeSection="none"
        preferences={{}}
        onSelectSection={onSelectSection}
      />
    );
    fireEvent.keyDown(tablist, { key: 'ArrowDown' });
    expect(onSelectSection).not.toHaveBeenCalled();
  });

  it('evaluates inline section hideFunction once per render and handles undefined sections safely', () => {
    const hideFunction = vi.fn(() => false);
    const { rerender } = render(
      <Sidebar
        sections={[
          { id: 'about', label: 'About', icon: 'single-01', hideFunction },
        ]}
        activeSection="about"
        preferences={{}}
        onSelectSection={vi.fn()}
      />
    );

    expect(screen.getByRole('tab', { name: 'About' })).toBeInTheDocument();
    expect(hideFunction).toHaveBeenCalledTimes(1);

    rerender(
      <Sidebar
        sections={undefined}
        activeSection="about"
        preferences={{}}
        onSelectSection={vi.fn()}
      />
    );

    const tablist = screen.getByRole('tablist');
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(() => {
      fireEvent.keyDown(tablist, { key: 'ArrowDown' });
    }).not.toThrow();
  });
});
